# Intence 生产部署与升级手册

> 适用：把 Intence 常驻到一台服务器上，交给反向代理对外提供后台。
> 原则：**本地一个进程管多个项目；生产一个项目一个实例**（一套代码，每个站点各装一份）。两种形态的差异只体现在 `projects.local.json`，代码完全同一份。
> 入口、登录与数据字段见 `README.md` 与 `CONTRACT.md`。

---

## 1. 目录布局

以站点根目录 `/var/www/<site>/` 为例：

```text
/var/www/<site>/
├── html/                     # 站点静态产物（构建发布脚本会清空重建，勿放自有文件）
├── server/                   # 需要服务端渲染时的产物（可选）
├── data/                     # 运行时数据（唯一数据源）：store.json / users.json / 草稿 / 审计
└── Intence/                  # 后台安装目录（本站专属）
    ├── current -> releases/<ver>
    ├── releases/
    │   └── <ver>/            # 只读代码，随版本升级新增目录
    └── shared/               # 跨版本保留：.env、projects.local.json、backup/、更新通道文件
```

要点：

- `projects.local.json` 里的 `dataDir` 写相对路径（如 `../data`，相对 `Intence/` 根解析），整体搬迁目录不会失效；只登记本站一个项目。
- `current` 符号链接指向当前版本目录，systemd 的 `WorkingDirectory` 指向 `Intence/current`。
- `.env` 与 `projects.local.json` 放 `shared/`，用 systemd `EnvironmentFile=` 指向它；**升级版本不覆盖 `shared/`**。
- 代码目录不放 `.env`、不放 `projects.local.json`，切版本不会丢配置。
- 配置文件权限建议 `root:www-data 640` 且确保后台进程用户可读。

---

## 2. systemd 模板单元

`/etc/systemd/system/intence@.service`：

```ini
[Unit]
Description=Intence content manager (%i)
After=network.target

[Service]
Type=simple
User=intence
Group=nogroup
WorkingDirectory=/var/www/%i/Intence/current
EnvironmentFile=/var/www/%i/Intence/shared/.env
Environment=NODE_ENV=production
RuntimeDirectory=intence-%i
RuntimeDirectoryMode=0775
UMask=0007
ExecStart=/usr/local/bin/node server.mjs
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

```bash
systemctl daemon-reload
systemctl enable --now intence@<站点目录名>
```

- 实例名 `%i` 区分大小写，必须与 `/var/www/<站点目录名>` 一字不差。
- `RuntimeDirectory=` 由 systemd 自动建/删 `/run/intence-%i`；`/run` 是 tmpfs，重启自动清理残留 socket。
- 需要与 web 服务器共享可写目录时，把进程用户加入对应组（如 `usermod -aG www-data intence`，Debian 系 web 用户可能是 `www-data` 或 `nobody`，组名以主机为准）；组名写错会导致 socket 权限或写目录失败。

---

## 3. 通讯方式：Unix socket（默认）或本机端口

**优先用 Unix socket**。`server.mjs` 读取环境变量：

- `SOCKET=/run/intence-<实例>/backend.sock`：监听 UDS（二选一，默认写它）。
- `PORT=43210` + `HOST=127.0.0.1`：没有 `SOCKET` 时回退到 TCP，只绑本机。
- `BASE_PATH=/cms`：挂子路径时设；默认 `/admin/`。显式空字符串表示根路径（仅本地开发）。

OpenLiteSpeed 反代示例：

```
extprocessor intence-<实例> {
  type              proxy
  address           uds://run/intence-<实例>/backend.sock
  maxConns          100
  pcKeepAliveTimeout 60
  initTimeout       60
  retryTimeout      0
  respBuffer        0
}
```

三个常见坑：

1. `uds://` 后不要三斜杠：写 `uds://run/app/x.sock`。
2. **socket 权限**：web worker 若不是同组用户，会连不上并报 503 而非权限错误。用 `UMask=0007` + 共享组解决；正常 socket 权限应为 `srwxrwx---`（属主后台用户、属组 web 组）。
3. 换 socket 地址时反代规则不用改：规则里是 extprocessor 名，改 extprocessor 的 `address` 即可。

验证：

```bash
curl --unix-socket /run/intence-<实例>/backend.sock http://localhost/api/session
ss -xl | grep intence
```

反向代理只把 `<BASE_PATH>(/.*)?` 转发到后台，其它路径照常给前台静态产物；**不要**在反代层把用户入口 301 到 `/admin/`，入口路径由 `BASE_PATH` 决定。

---

## 4. 运行用户与目录权限

Node 没有标准服务用户；原则是**跟 web 服务器对齐 + 统一机制**：

```bash
useradd --system --no-create-home --shell /usr/sbin/nologin intence
# 需要前后台都可写的目录：data/、uploads/ 等（组名按主机的 web 用户组调整）
chgrp -R <web-group> /var/www/<site>/data /var/www/<site>/html/uploads
chmod -R 2775 /var/www/<site>/data /var/www/<site>/html/uploads
usermod -aG <web-group> intence
```

| 环境 | web 用户 | Intence 用户 |
|---|---|---|
| OLS (Debian/Ubuntu) | `nobody`（组通常 `nogroup`） | `intence`（加入 web 组） |
| nginx (Debian) | `www-data` | `intence`（加入 `www-data`） |
| nginx (RHEL) | `nginx` | 同上 |

不要用：长期 `root`、`nobody` 当写入用户、`DynamicUser=yes`（随机 UID，无法与 web 共享可写目录）。

---

## 5. 版本目录、升级与回滚

代码按版本放 `Intence/releases/<ver>`（权限建议 `2755 root:nogroup`），`current` 指向当前版本：

```bash
# 切换版本（原子替换符号链接）
ln -sfn "/var/www/<site>/Intence/releases/<ver>" "/var/www/<site>/Intence/current.tmp"
mv -Tf "/var/www/<site>/Intence/current.tmp" "/var/www/<site>/Intence/current"
systemctl restart intence@<站点目录名>
# 健康检查失败就切回上一版本再 restart
```

- 备份：升级前把 `data/store.json` 复制到 `shared/backup/`，保留最近 5 份。
- 回滚：`ln -sfn` 切回上一版本目录 + `systemctl restart`，秒级完成；旧版本目录先别删。
- 不要用 `git pull` 就地更新代码目录：版本目录只放部署产物，不混 `.git` 与配置。
- 取码方式：私有仓库用只读 Deploy key 或按用途放开权限的 `GITHUB_TOKEN`（后台「发布到前台」需要写权限）；公开仓库可直接下载 tag 包。
- 私有仓库不能用匿名 `releases/latest/download/...` 链接（会 404），取包时要带令牌。

### 后台「一键升级」通道

后台进程以普通用户运行，写不了 `releases/`、切不了 `current`、也重启不了自己的 systemd 单元，所以升级不在进程里做：**后台只投递请求，root 侧执行**。

```
后台点升级 → 写 shared/update-request.json（属主后台用户，可写）
  → systemd .path 单元监听到文件被改写（PathModified）
  → 对应 .service（oneshot，root）跑 shared/apply-update-request.sh
  → 校验请求（id 字符白名单、语义化版本、必须比当前新）→ shared/self-update.sh --yes vX
  → 结果写 shared/update-status.json（root 写、后台只读）→ 前端轮询显示进度
```

每站安装一次（root，可重复执行，升级不覆盖 `shared/`）：

```bash
bash /var/www/<site>/Intence/current/scripts/install-update-channel.sh <站点目录名> [运行用户默认 intence]
```

要点：

- 请求文件必须**一直存在**（靠改写触发，不靠出现触发），归零会丢事件，不要删。
- 后台只做「只升不降」；降级手工切版本。
- 升级中服务重启几秒，前端按「重启中」轮询，不是错误。
- 执行端的版本校验、令牌、健康检查与回滚都在 root 侧；后台进程不需要 sudo。

### 环境变量与 `.env` 加载

- `shared/.env` 由 systemd `EnvironmentFile` 注入，优先级最高。
- 未在 `shared/.env` 定义的变量，启动时会向上查找最近的 `.env` 补上（最多 4 层，跳过 `PORT` / `HOST` / `SOCKET` / `BASE_PATH` / `NODE_*` 与 `PUBLIC_*`）；已在 shell/服务环境里的同名变量优先，不被文件覆盖。
- 若把 `GITHUB_TOKEN` 放在站点根 `.env`，注意后台进程用户要读得到（权限或加组，否则静默跳过）。
- 升级前必读：`store.json` schema 变更必须向后兼容，新代码能读旧数据。

---

## 6. 运行时数据单写者

- `store.json` 采用「整份加载进内存 → 标脏 → 800ms 合并写回」策略，**只能有一个写者**。
- 前台站点需要写运行时数据（评论、点赞、跳转点击、404 等）时，不要自己改文件；统一经后台的 store 写接口转发（共享密钥从环境变量读），后台按白名单重放并落盘，写后前台按文件 mtime 重载。
- 访问日志与 404 明细属于运行时数据，只留在站点主机/存储里，不进内容仓库。

---

## 7. 上线安全基线

- 非本机访问必须显式开启登录：`AUTH_REQUIRED=1` + 足够长的 `SESSION_SECRET`（会话签名、TOTP 密钥与 SMTP 密码加密都依赖它；更换后相关密文失效）。
- 首个管理员先到先得，建成后入口关闭；公网暴露窗口短时可用 `SETUP_KEY` 加固。
- 只绑 `127.0.0.1` 或 Unix socket；不要把后台端口直接暴露公网。
- 备份放 `shared/backup/`；密钥统一从环境变量读，不写进内容数据文件和仓库。
