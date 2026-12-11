# Intence 轻量 Astro 内容管理

一个本地运行的网页后台：浏览器打开，填表改内容，点保存直接写回项目数据文件。

不自带数据库，不做多级 CMS 结构，不部署到公网 CDN。它就是一个轻量的内容管理界面，给 Astro 站点用——**一个工具可以同时管理多个项目**。站点本身已有数据库时，通过接口适配接入，不给工具加数据库。

## 功能

- **清单驱动**：后台菜单由清单（`manifest.json`）定义，加一项改一个 JSON，不用改代码。
- **多项目管理**：顶栏下拉切换当前项目，切到哪个就读写哪个项目的数据。项目注册表里加一项即可接入新项目。
- **浏览器直接编辑**：表格增删改、搜索、批量导入，保存即写回项目数据文件，刷新后仍在。
- **Markdown 源码 + 预览**：长正文不所见即所得，避免表格、竖线和链接被改坏；支持图片上传、导入 MD。
- **清单驱动的多 Tab**：分类一个入口管类目（树）与标签（平铺）；内容类型一个入口管优惠活动、联盟等。
- **中英界面**：默认中文，界面文案走 i18n，可随时切换。
- **登录**：线上第一个访问后台的人填用户名 + 邮箱 + 密码即成管理员，之后用户名密码 + 可选 TOTP 两步验证；可邀请码自助注册。老 `ADMIN_TOKEN` 仅作应急兼容；本机不配则免登录。

当前已接通的数据类型：

| 类型 | 能做什么 |
|---|---|
| 站点信息 | 站名 / 作者 / 网址 / 标语 / Logo 等 |
| 文章、页面 | Markdown 源码+预览、草稿与发布、图片上传、导入 MD；模板页（首页 / 简介 / FAQ 这类版式在 Astro 模板里的页面）并入同一列表，按字段编辑文案 |
| 内容类型 | 多 Tab：优惠活动（CSV）、联盟产品（青松单 TS 数组 / HouseScenery 多 JSON 文件，保留未编辑字段）、联盟链接（JSON/CSV 合并导入） |
| 分类 | 一个菜单两个 Tab：类目树、标签；文章编辑器点选同步 |
| 工具 | 工具目录表格编辑、分类树、全量保存 |
| 评论 | 按状态筛选、通过、标垃圾、站长回复、删除 |
| 外观 | 页头导航树、页脚栏目与社交按钮、区块管理器 |
| 跳转规则 | 增删改，显示命中次数 |
| 404 记录 | 查看、删除、批量清理过期记录 |

## 快速开始

### 本地运行

需要 Node.js 20+。无需安装依赖——纯 Node 原生模块。

```bash
git clone https://github.com/taopie1006/intence.git
cd intence
node server.mjs
```

浏览器打开 <http://127.0.0.1:43210>。默认无密码，只绑本机 `127.0.0.1`。

自定义端口 / 地址：

```bash
node server.mjs --port 8080 --host 127.0.0.1
```

配置写在同目录 `.env` 里（复制 `.env.example` 改），启动时自动加载；已经在 shell 里 export 的同名变量优先，不会被文件覆盖。

### 用独立模板建站（第 6 步过渡形态）

```bash
# 在主仓执行；把模板复制到 my-site，并把后台组装到 my-site/_intence/
npm run intence -- init my-site --name "我的站点"

cd my-site
npm install
node start.mjs          # 向导：生成 .env / projects.local.json，然后起后台
npm run build           # 构建 Astro 前台
```

模板仓库默认取主仓同级的 `intence-template`；不存在时从 `https://github.com/taopie1006/intence-template.git` clone。
也可显式传 `--template <路径>`。后台落在 `_intence/`（MANAGED，不手改），项目数据仍在站点根 `data/` 与 `src/data/`。
后台源码在本仓，改了重新跑 init 覆盖 `_intence/`；模板页面与清单在模板仓库维护。

### 接入你的项目

Intence 独立运行，不塞进任何站点项目里。它读写的是**你指定的数据目录**里的 `store.json`。

1. 复制 `projects.local.json.example` 为 `projects.local.json`（这个文件不进仓库）。
2. 按你的项目改 `dataDir`——指向该项目 `store.json` 所在目录。可以是绝对路径，也可以是相对 Intence 根目录的路径。
3. 重启服务，顶栏下拉会出现你的项目，切过去就能编辑它的数据。

注册表结构：

```json
{
  "defaultProject": "my-site",
  "projects": [
    {
      "id": "my-site",
      "name": "我的站点",
      "dataDir": "D:/path/to/my-site/data",
      "enabled": true
    }
  ]
}
```

- `id`：项目唯一标识，用于 API 的 `?project=` 参数。
- `dataDir`：该项目的 `store.json` 所在目录。
- `manifest`（可选）：指向项目自己的清单文件；不填则用 Intence 自带的。
- `enabled`：设为 `false` 则菜单里不显示。

想加第二个项目，在 `projects` 数组里再加一项即可，不用改代码。

### 启用登录（面向真实用户的首次上线）

本机开发可不设任何东西（免登录模式，仅限本机）。**任何非本机访问都必须显式开登录**：

```bash
AUTH_REQUIRED=1 SESSION_SECRET=一段足够长的随机串 node server.mjs
```

打开后台 → 登录页自动进入「创建第一个管理员」→ 填**用户名 + 邮箱 + 强密码（至少 10 位，含字母和数字）**即可。
**先到先得**：第一个打开后台的人就是管理员，无需记密钥、无需碰命令行（给非开发人员用最省事）；
第一个账号建成后入口立刻关闭，再加人走「系统 → 用户」。`SESSION_SECRET` 用于会话签名、两步验证密钥和 SMTP 密码加密，
务必保存好，换了会让所有会话失效、TOTP 密文解不开、SMTP 密码也解不开。

若担心后台暴露公网被抢注，可加一条 `SETUP_KEY` 环境变量加固——建第一个管理员时就得填它（登录页会自动多出一个密钥输入框）：

```bash
AUTH_REQUIRED=1 SESSION_SECRET=一段足够长的随机串 SETUP_KEY=你自定的密钥 node server.mjs
```

日常使用：

- 登录页输入用户名密码；开了两步验证后再输验证器里 6 位动态码（也可用一次性恢复码）。
- 侧栏「账号安全」给自己绑定 / 关闭 TOTP、重置恢复码；改密码、关 2FA 都要验当前密码。
- 管理员在「系统 → 用户」建号并分配 `admin` / `editor`，或生成一次性邀请码让别人自助注册（可限邮箱、角色、有效期）。
  永远至少保留一位启用的 admin；editor 只能管内容，不能建号或发邀请码。
- 忘记验证器：用绑定时保存的恢复码登录；恢复码也丢了，只能由另一位 admin 进「系统 → 用户」帮你重置。
- **邮箱必填**：建号 / 邀请注册都要填邮箱；邮箱也可直接当登录标识（忽略大小写，重复拒绝）。

### 邮件设置（SMTP）

「系统 → 邮件设置」像 WordPress 的 SMTP 插件那样配发信：主机、端口、加密方式（STARTTLS / SSL / 不加密）、
用户名、密码 / 应用专用密码、发件邮箱与显示名。保存后点「发送测试邮件」验证；密码用 `SESSION_SECRET` 加密存
`<dataDir>/smtp.json`，界面只显示掩码。开启发信后，管理员在「系统 → 用户 → 邀请码」可勾「同时发邮件」把邀请码直接寄给对方
（需先在邮件设置里配好 SMTP）。用标准库 `net/tls` 实现，无需 npm 装依赖。

**兼容老部署**：仍可设 `ADMIN_TOKEN` 走单 token 应急通道（请求头 `x-admin-token`，只存本机浏览器），
或只设 `ADMIN_PASSWORD` 用旧式密码登录；新安装不建议再用这两种方式建号。也可用 `.env` 文件配置（见 `.env.example`）。

### 挂在子路径下

若反代把 `/managercenter/*` 原样转发给 Intence（不剥前缀），设 `BASE_PATH=/managercenter` 即可。前端资源和请求都用相对路径，所以根路径和子路径两种挂法共用同一份代码，不需要改前端。

## 部署

Intence 只负责**写回数据**，不负责站点构建和发布。写好数据后，由你的站点自己 push / 构建 / 部署。

若要把 Intence 本身放到服务器常驻，**一个站点一份安装**（一套代码，每站各装一份，不共用一个实例）：

1. 代码按版本放到站点自己的目录：`/var/www/<站点>/Intence/releases/<版本>`，用 `current` 符号链接指向当前版本。目录结构、升级与回滚见 `docs/DEPLOY-PER-SITE.md`。
2. 配置放 `Intence/shared/.env`（不进仓库）：`ADMIN_TOKEN`（或 `ADMIN_PASSWORD`）、`SOCKET` 或 `PORT`、`BASE_PATH`、`SITE_NAME` / `SITE_TAGLINE` / `SITE_LOGO`。
3. `projects.local.json` 也放 `shared/`，**只登记本站一个项目**，`dataDir` 用相对路径（如 `../data`）指向站点真实数据目录。
4. systemd 用模板单元，一个模板管 N 个站：

```ini
[Unit]
Description=Intence content manager (%i)
After=network.target

[Service]
Type=simple
User=intence
WorkingDirectory=/var/www/%i/Intence/current
EnvironmentFile=/var/www/%i/Intence/shared/.env
RuntimeDirectory=intence-%i
RuntimeDirectoryMode=0775
UMask=0007
ExecStart=/usr/local/bin/node server.mjs
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
systemctl enable --now intence@<站点目录名>
```

5. 反代：OLS 用 extprocessor 指向 `uds://run/intence-<实例>/backend.sock`（也支持 `127.0.0.1:PORT`），把 `/managercenter(/.*)?` 转发过去。服务只绑本机地址或 socket，不要把端口开到公网。

> 本地开发是一个进程管多个项目；线上是一项目一实例。两者的差异**只应存在于 `projects.local.json`**（生产只留一条），代码必须同一份。

> 数据文件（含访客邮箱等信息）只在服务器本地，不进 git 仓库。`git pull` 只更新工具代码，不会覆盖数据。

## 技术说明

- Node.js 原生 `http` 服务，无框架、无运行时依赖、无数据库。
- 前端是普通 HTML / CSS / JS，无构建步骤。
- 数据层在 `lib/`：每个项目一个实例，动态数据延迟合并写盘（临时文件 + 原子 rename），进程退出时刷盘；站点源码里的数据字面量按原样替换，不动模板和注释。
- 长正文用 Markdown；动态数据用 JSON，站点源码里的数据用 TS/JSON 字面量。数据源可切换：本地文件 / 站点自有接口。
- 服务默认只绑 `127.0.0.1`。
- 仓库分支：`main`。

## 目录结构

```text
server.mjs                  HTTP 服务：静态文件 + 登录 + /api/*
lib/store.mjs               动态数据层工厂，每项目独立实例
lib/articles.mjs / pages.mjs  Markdown 内容（文章 / 页面）
lib/systempages.mjs         模板页文案字段（data/systemPages.json + 字段 schema）
lib/taxonomy.mjs            类目树 + 标签
lib/appearance.mjs          站点信息 / 页头 / 页脚 / 区块
lib/deals.mjs / tools.mjs   CSV 优惠活动 / 工具目录
lib/tsdata.mjs              TS 数据字面量读写
public/
  index.html                页面骨架
  app.js                    清单渲染 + 各类型编辑器
  style.css                 样式
  manifest.json             默认清单（菜单在这里定义）
projects.json               项目注册表（示例，进仓库）
projects.local.json.example 本机配置模板
start.sh                    启动脚本（读 .env）
```

## 开发文档

内部开发记录、架构决策、待办清单见 `DEVELOPMENT.md`。

## 许可

AGPL-3.0-or-later（GNU Affero General Public License v3 或更高版本），见 [LICENSE](LICENSE)。

- 可免费使用、复制、修改，包括用于你自己的网站。
- 若分发修改版或将其作为在线服务提供给他人，须向使用者提供对应源码，并同样采用 AGPL-3.0 或更高版本。
- 不提供任何担保。

选 AGPL 是为了「公开可用、但不被闭源独占」：个人自用与改着玩没有任何限制，只有把改过的版本闭源分发或做成服务卖钱时才要求公开源码。WordPress 用的是 GPLv2-or-later，AGPL 在此基础上多堵住了「改成在线服务规避开源义务」这一条。
