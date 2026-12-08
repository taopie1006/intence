# Intence 生产部署形态与后续迭代方案

> 本文是 2026-12-04 讨论结论的落地稿，供下一个对话直接照着实现。
> 目标站点：先做 qingsong，之后复用同一套给 housescenery。
> 约束：本地开发形态不变（一进程多项目），生产形态改为一项目一实例。

---

## 0. 现状（2026-12-04 迁移完成；下面是迁移前的记录，供回滚参考）

| 项 | 迁移前 | 现在 |
|---|---|---|
| 代码位置 | `/var/www/Intence` | `/var/www/qingsongb2c/Intence/releases/0.4.1`，`current` 指向它 |
| 服务 | `intence.service`（未写 `User=`，实际 root） | `intence@qingsongb2c`（`User=intence` / `Group=nogroup`），旧服务 stop+disable |
| 通讯 | `127.0.0.1:43210` | UDS `/run/intence-qingsongb2c/backend.sock` |
| 配置 | `/var/www/Intence/.env` + `projects.local.json` | `/var/www/qingsongb2c/Intence/shared/.env` + `shared/projects.local.json`（版本目录里用符号链接） |
| 反代 | `extprocessor intence-node` = `127.0.0.1:43210` | `extprocessor intence-qingsongb2c` = `uds://run/intence-qingsongb2c/backend.sock` |
| 备份 | `vhconf.conf.bak-20261204-125403` | 追加 `vhconf.conf.bak-20261204-141119`；旧 `/var/www/Intence` 与旧 `server.bak-*` 保留 |
| 数据 | `/var/www/qingsongb2c/data/store.json`（379 links / 344 comments）、`data/articles/*.json` 草稿、`html/wp-content/uploads/` | 同左，目录已改为 `nogroup` 组 + setgid + 组可写 |
| 前台 | Astro 在 `127.0.0.1:4321`，`/api/comments`、`/goto/*`、旧 `/api/admin/*` | 同左，但 store 写操作全部经 Intence 桥接（见第 6 节） |

**关键事实**：站点发布脚本 `qingsong-astro/scripts/deploy.sh` 只对 `$BASE/html/` 和 `$BASE/server/` 做 `rsync -a --delete`，**不碰 $BASE 根目录**。所以后台目录放在 `$BASE/Intence` 安全，唯一铁律：**绝不能放进 `html/`**（每次发布会被清空）。

---

## 1. 实例模型

- **本地**：一个进程，`projects.local.json` 登记多个项目，UI 切换。不存在端口冲突问题。
- **生产**：一个项目一个实例（WP 模式：一套代码，每站各装一份）。隔离故障、隔离配置、隔离账号。
- **两条形态的差异只允许存在于 `projects.local.json`**（生产只留 1 条 project）。代码必须完全同一份，禁止线上分支。

---

## 2. 目录布局（目标）

```
/var/www/qingsongb2c/
├── html/                     # 站点静态产物（发布脚本 --delete，勿放任何自有文件）
├── server/                   # Astro server 产物（同上）
├── data/                     # store.json + articles/  ← 唯一数据源
└── Intence/                  # 后台安装目录（本站专属）
    ├── .env                  # 本站 token、SOCKET/PORT、BASE_PATH
    ├── projects.local.json   # 只登记本站，路径用相对 ../data
    ├── current -> releases/0.4.0
    ├── releases/
    │   ├── 0.4.0/            # 只读代码
    │   └── 0.3.0/
    └── shared/               # 跨版本保留：.env、projects.local.json、backup/
```

要点：

- `dataDir` 写 `../data`（相对 Intence 根），不用绝对路径 → 目录整体搬走不会失效。
- `current` 符号链接指向版本目录；systemd `WorkingDirectory` 指向 `Intence/current`。
- `.env` 与 `projects.local.json` 放在 `shared/`，用 `EnvironmentFile=/var/www/qingsongb2c/Intence/shared/.env` 指向，**升级版本时不覆盖配置**。
- 首个版本可以先不做 releases/current（直接 `Intence/` 放代码），但一旦开始升级就必须切到这个结构，否则回滚只能靠备份。

---

## 3. systemd 模板 unit

`/etc/systemd/system/intence@.service`：

```ini
[Unit]
Description=Intence content manager (%i)
After=network.target

[Service]
Type=simple
User=intence
Group=intence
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
systemctl enable --now intence@qingsongb2c
```

注意 `%i` 区分大小写，实例名必须与目录名（`/var/www/` 下一级）一字不差。

---

## 4. 通讯方式：Unix socket（默认），端口作兜底

**结论：不用端口。** OLS 官方支持，且 LiteSpeed 自己就是这么代理 Node 的。

```
extprocessor intence-qingsongb2c {
  type              proxy
  address           uds://run/intence-qingsongb2c/backend.sock
  maxConns          100
  pcKeepAliveTimeout 60
  initTimeout       60
  retryTimeout      0
  respBuffer        0
}
```

**换 socket 时反代规则不用改**：规则里写的是 extprocessor 名（`http://intence-node/...`），把 extprocessor 的 `address` 换成 `uds://` 即可。建议顺手把名字改成每站一个（`intence-qingsongb2c`），避免多站共用一个名字。

三个必踩的坑：

1. **`uds://` 后不要三斜杠**：写 `uds://run/app/x.sock`，不是 `uds:///run/app/x.sock`。
2. **socket 权限**：OLS worker 跑在 `nobody`，Node 进程建出的 socket 若为 `0755` 属主 `intence`，OLS **连不上且报 503 而非权限错误**。用 `UMask=0007` + 共享组解决。Debian 上没有名为 `nobody` 的组（用户 `nobody` 的组是 `nogroup`，gid 65534），所以 unit 里写 `Group=nogroup`；703 权限实测为 `srwxrwx--- intence:nogroup`。
3. **`/run` 是 tmpfs，重启清空**；不清理时残留 socket 会让 `listen` 报 EADDRINUSE。用 `RuntimeDirectory=` 由 systemd 自动建/删。

**代码改动**（`server.mjs` 末尾监听处）：

```js
const SOCK = process.env.SOCKET;
const PORT = Number(process.env.PORT || 43210);
const HOST = process.env.HOST || '127.0.0.1';

if (SOCK) {
  try { fs.unlinkSync(SOCK); } catch {}          // 清理残留
  server.listen(SOCK, () => console.log(`listen uds ${SOCK}`));
} else {
  server.listen(PORT, HOST, () => console.log(`listen ${HOST}:${PORT}`));
}
```

`SOCKET` 与 `PORT` 二选一，**默认写 SOCKET**；换 Docker/换机器时改回 PORT，无需改代码。

验证：

```bash
curl --unix-socket /run/intence-qingsongb2c/backend.sock http://localhost/api/session
ss -xl | grep intence
```

---

## 5. 运行用户

Node 没有“标准服务用户”（Docker 镜像里的 `node` 只是镜像内约定，主机上通常不存在）。原则是**跟 web 服务器对齐 + 统一机制**：

```bash
useradd --system --no-create-home --shell /usr/sbin/nologin intence
# 需要双方写的目录：data/、html/wp-content/uploads/
chgrp -R nobody /var/www/qingsongb2c/data /var/www/qingsongb2c/html/wp-content/uploads
chmod -R 2775 /var/www/qingsongb2c/data /var/www/qingsongb2c/html/wp-content/uploads
usermod -aG nobody intence      # 或反过来把 web 用户加进 intence 组
```

对应环境矩阵：

| 环境 | web 用户 | Intence 用户 |
|---|---|---|
| OLS (Debian/Ubuntu) | `nobody` | `intence`（加入 `nobody` 组） |
| nginx (Debian) | `www-data` | `intence`（加入 `www-data` 组） |
| nginx (RHEL) | `nginx` | 同上 |
| 无反向代理 | — | 需解决 80/443 绑定 + TLS，不推荐 |

不要用：`root`（现在就是）、`nobody` 长期当写入用户（无隔离）、`DynamicUser=yes`（随机 UID，无法与 web 共享可写目录）。

---

## 6. 已修：store.json 双写（2026-12-04）

`lib/store.mjs` 的策略是「整份加载进内存 → 标脏 → 800ms 后整份覆盖写回」。原先有**两个写者**：Astro（前台 `/api/comments`、`/api/likes`、`/goto/*`、中间件的 404/301 计数）与 Intence（后台改链接/评论/跳转），各自持有内存快照，后写覆盖先写，游客评论可能被后台旧快照冲掉。

已按方案①落地 **Intence 唯一写者**：

- **写侧**：Astro `src/lib/store.ts` 不再写 `store.json`，所有变更排队打到 Intence 的 `POST /api/store/ops`（`x-store-secret` 常量时间比对，用共享密钥）。Intence 按白名单逐条重放写操作并立即落盘。队列同时落 `data/store-ops.json` journal，后台重启/不可用时 5 秒重试，投递成功后清空；**不丢写**。
- **读侧**：Astro 的 `get()` 改为 mtime 感知，Intence 整份写盘后下一次读取自动重载，不再持有永不刷新的进程内快照（原先确认过有这个缓存）。
- **审计**：旧 `/api/admin/*` 即使被调用，写操作也走同一桥接，不会再出现第二个磁盘写者。

验证（本地临时副本，未写真实数据）：Astro 提交评论 + Intence 同时保存链接 → 两份数据都在 `store.json`；后台审核后前台接口读到审核结果（读缓存已刷新）。线上部署后观察到队列在 Intence 重启期间保留、重启完成自动清空。

配置：Intence `.env` 加 `STORE_SECRET`；Astro `.env` 加同值的 `INTENCE_STORE_SECRET` 与 `INTENCE_STORE_URL`（子路径挂载时要带 `/managercenter` 前缀）。

---

## 7. 登录与用户体系（v0.4.2 已实现）

**三种方式，不做更多：**

| 方式 | 定位 | 长期 |
|---|---|---|
| 用户名 + 密码（`users.json`，`node:crypto` scrypt，cookie session） | 日常主方式 | 是 |
| 管理 Token（`ADMIN_TOKEN`） | bootstrap / 忘密码 / 脚本调用 | 是，不可删 |
| 邀请链接（一次性、带过期） | 给编辑开通 | 可选 |

不做：OAuth、邮箱验证码、短信（外部依赖不值）。可排期：Passkey（WebAuthn，无外部依赖）、TOTP。

**bootstrap 链**：

1. `users.json` 不存在 → 保持现在的 token 登录页（现状兼容，无迁移成本）
2. token 通过后**强制**创建第一个管理员（用户名/密码），写 `users.json`
3. 之后 UI 默认用户名密码；token 入口折叠保留，每次使用记审计

**admin 不固定为第一个账号**：role 可改、可新增 admin、可降级。硬约束：**任何时刻至少保留一个启用状态的 admin**，删除/降级最后一个要拒绝（避免 WP 早期 user id 1 删不掉的坑）。

**两个必做细节**：

- **session 带 `v`（tokenVersion）**：停用用户 / 改密 / 降级时 `v++`，服务端每次校验。否则签名 cookie 15 天有效，「已禁用」是假动作。
- **密码登录限流**：按 IP + 用户名在内存计数（不写进 `store.json`）。token 熵高不用限。

账号每站独立，不做跨站 SSO。

UI：单表单（用户名+密码），底部小字「使用管理 Token 登录」展开现有那套单输入框，不要放两个 tab。

---

## 8. 线上如何升级（私有仓库）

### 私有库的两条取码路径

**A. Deploy key（推荐）**：仓库 Settings → Deploy keys 添加只读公钥，仅对这一个 repo 有效，不与个人账号绑定。

```bash
ssh-keygen -t ed25519 -f /root/.ssh/intence_deploy -N ''
cat /root/.ssh/intence_deploy.pub      # 贴到 Deploy keys（不勾 write）
```

**B. Fine-grained PAT**：仅限该 repo，放 `shared/.env` 的 `GITHUB_TOKEN`。权限按用途区分——**只取代码**给 `Contents: Read` 就够；**要在后台点「发布到前台」**必须给 `Contents: Read and write`（发布是走 API 建 commit，只读会 403）。

```bash
curl -H "Authorization: Bearer $TOKEN" -L \
  https://api.github.com/repos/<owner>/<repo>/tarball/v0.4.0 -o /tmp/v0.4.0.tgz
```

注意：私有库**不能**用匿名 `releases/latest/download` 链接（会 404）。

### 后台「一键升级」通道（v0.6.3 起）

后台进程以 `intence` 运行，写不了 `releases/`、切不了 `current` 软链、也 restart 不了自己的 systemd 单元，
所以升级不在进程里做：**后台只投递请求，root 侧执行**。

```
后台点「立即升级」→ 写 shared/update-request.json（属主 intence，可写）
  → intence-update-request@<站点>.path 监听到文件被改写（PathModified）
  → intence-update@<站点>.service（oneshot，root）跑 shared/apply-update-request.sh
  → 校验请求（id 白名单字符、语义化版本、必须比当前新）→ shared/self-update.sh --yes vX
  → 结果写 shared/update-status.json（root 写、后台只读）→ 弹窗前轮询显示进度
```

每个站点装一次（root，可重复执行；升级版本不覆盖 `shared/`）：

```bash
bash /var/www/<站点>/Intence/current/scripts/install-update-channel.sh <站点目录名> [运行用户默认 intence]
```

它做四件事：把 `apply-update-request.sh` 放进 `shared/`（属 root）、预建 `update-request.json`
（属 intence、664，内容是空 id 的占位）、预建 `update-status.json`（属 root、644）、
装并 enable `intence-update@.service` 与 `intence-update-request@.path`。

要点与坑：

- 实例名用 **`/var/www` 下的目录名（小写）**，跟后台服务单元 `intence@<站名>` 的大小写无关；
  `houseScenery` 目录是 `housescenery`，服务单元却是 `intence@HouseScenery`，两者互不影响。
- 请求文件必须**一直存在**（靠改写触发 PathModified，不是靠出现触发）；归零会丢失事件，所以不要删。
- 后台只做「只升不降」：降级仍要手工 `self-update.sh --yes vX`。
- 升级过程服务会重启几秒，前端把这当成「重启中」继续轮询，不是错误。
- 安全边界不变：后台不需要 sudo、不能改自己的代码；执行端的版本校验、令牌、健康检查与回滚都在 root 侧。

### 升级脚本（`Intence/bin/upgrade.sh`，目标形态）

```bash
#!/usr/bin/env bash
# 用法: ./upgrade.sh 0.4.0
set -euo pipefail
VER="$1"; SITE="qingsongb2c"
BASE="/var/www/$SITE/Intence"
[ -d "$BASE/releases/$VER" ] || { echo "版本 $VER 不存在"; exit 1; }

# 1. 数据快照（store.json 是唯一真数据）
cp -a "/var/www/$SITE/data/store.json" "$BASE/shared/backup/store-$(date +%Y%m%d-%H%M%S).json"
ls -1t "$BASE/shared/backup"/store-*.json | tail -n +6 | xargs -r rm --

# 2. 切版本 + 重启
ln -sfn "$BASE/releases/$VER" "$BASE/current.tmp" && mv -Tf "$BASE/current.tmp" "$BASE/current"
systemctl restart "intence@$SITE"

# 3. 健康检查（失败即回滚）
sleep 2
if ! curl -fs --unix-socket "/run/intence-$SITE/backend.sock" \
     http://localhost/api/session >/dev/null; then
  echo "健康检查失败，回滚"; ln -sfn "$BASE/releases/$PREV" "$BASE/current"
  systemctl restart "intence@$SITE"; exit 1
fi
```

`ln -sfn` + `mv -Tf` 是为了原子替换（直接 `ln -sfn` 对已存在的符号链接在某些情况会创建到目录内部）。

### 为什么用 releases + current，而不是 `git pull`

| 方式 | 回滚 | 风险 |
|---|---|---|
| `git pull` 就地更新 | `git checkout <prev tag>`，可能被本地改动卡住 | 代码目录里混 `.git`，`.env` 若误提交就脏 |
| releases + current 符号链接 | `ln -sfn` 一秒钟切回 | 磁盘多存几份代码（每份 < 5MB，无所谓） |
| 本地 rsync 推送（现 qingsong 的做法） | 无版本概念，只能靠备份 | 必须本地机器在线才能升级 |

推荐 releases 形态。`git pull` 版本可作过渡：在 `Intence/releases/0.4.0` 里 `git clone --branch v0.4.0 --depth 1`，既能增量又能 tag 定位。

### 多站升级（未来）

```bash
for s in qingsongb2c HouseScenery; do ./upgrade.sh "$s" 0.4.0 || break; done
```

一站失败即停，避免全部站同时挂。每站的 `VERSION` 文件 + `GET /api/version` 用于核对哪几个站落后。

### 升级前必读

- `store.json` schema 变更必须**向后兼容**：新代码要能读旧数据（现有 `lib/store.mjs` 已有 fallback，保持这个习惯）。
- 升级脚本先备份 `store.json`，保留最近 5 份。
- 后台代码目录**不要**放 `.env`（配在 `shared/`），这样切版本不会丢 token。
- `shared/.env` 由 systemd `EnvironmentFile` 注入，优先级最高。站点根目录（如 `/var/www/qingsongb2c/.env`）里的同名变量**不会覆盖**它；只有在 `shared/.env` 里没定义时，服务启动才会向上找最近的 `.env` 补上（最多 4 层，跳过 `PORT` / `HOST` / `SOCKET` / `BASE_PATH` / `NODE_*` 与 `PUBLIC_*`）。
  所以 `GITHUB_TOKEN` 可以只写在站点 `.env` 一处；但要注意进程用户得读得到——`intence` 读不到 `root:www-data 640` 的文件时会静默跳过，需 `chmod 640` + 把 `intence` 加进 `www-data` 组，或改成 644。

---

## 9. 执行顺序

1. ~~修 store.json 双写~~ **已完成（2026-12-04，见第 6 节）**
2. ~~目录迁移到 `/var/www/qingsongb2c/Intence` + `shared/` + releases/current~~ **已完成**
3. ~~`intence@.service` 模板化 + 专用用户 + setgid/umask + UDS~~ **已完成**：`User=intence` / `Group=nogroup`（主机组名是 `nogroup`，不是 `nobody`），`UMask=0007`，socket 权限 `srwxrwx--- intence:nogroup`
4. ~~OLS 每站一个 extprocessor 指向自己的 socket~~ **已完成**：`intence-qingsongb2c` + `uds://run/...`，public 200，无 503
5. ~~用户体系（token 保留 → 引导首个 admin → 用户名密码 → tokenVersion → 限流）~~ **已完成（v0.4.2，见第 7 节）**；线上 `users.json` 尚未创建，等持 token 登录后由管理员自己 bootstrap
6. housescenery 复用同一套（另开对话）

## 10. 验收清单（qingsong）

- [x] `systemctl is-active intence@qingsongb2c` = active，且 `ps -eo user,pid,args | grep server.mjs` 显示 `intence` 而非 root
- [x] `ss -xl | grep intence` 有 socket（`/run/intence-qingsongb2c/backend.sock`）
- [x] `curl --unix-socket .../api/session` 返回 200
- [x] `https://www.qingsongb2c.com/managercenter/` 200 且是新登录页；app.js 200
- [x] token 正确→登录成功（返回 `bootstrapRequired: true`）；错误→401（v0.4.2 上线后复验）
- [ ] 读到真实数据：links=379、comments=344（需带 token 的接口，本轮只读健康探针未取数）
- [x] 写测试：改一条链接 → 前台/接口可读到（2026-12-04 14:26 经用户同意后执行；临时改 `115pan` 标题，Intence 与 Astro 两侧均读到测试值，恢复后 379 条 links 的 MD5 与测试前备份完全一致，无残留）
- [x] 前台回归：首页 200、`/api/comments` 200；`/goto/<不存在的slug>` 404（符合预期）
- [x] 无 502 / 无权限错误日志（`journalctl -u intence@qingsongb2c -u qingsong`）
- [ ] `users.json` bootstrap：持 token 登录后在页面创建首个管理员（**留给用户操作**，当前 `users.json` 不存在，token 登录可用）
- [x] 回滚演练：切回上一版本 + 重启，页面仍可用（2026-12-04 14:40 执行：current→0.4.1 重启，session 显示 version 0.4.1、页面/接口/app.js 全 200、goto 404 正常、零错误、users.json MD5 不变；再切回 0.4.2 复验全部 200、零错误）

## 11. 已知未验证 / 风险

- OLS `uds://` 未在本机实测（文档确认支持，但需一次真实握手验证；失败则回退 `127.0.0.1:PORT`）。
- 主机上无 Astro 源码，文章/站点信息/分类等**依赖源码的功能在主机不可用**；后台「文章」菜单读的是 `data/articles/*.json` 草稿，与前台文章不是一回事。
- ~~前台 Astro 对 store 的读缓存行为未确认~~ 已确认并改为 mtime 刷新（第 6 节）。
- `intence.service` 当前以 root 运行，迁移时必须一并改掉。
