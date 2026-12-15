# Intence 轻量 Astro 内容管理

Intence 是一个本地运行的网页后台：浏览器打开，填表改内容，保存后写回项目里的数据文件。

它只负责内容编辑。不带数据库，不做多级 CMS 结构，也不接管站点构建与发布——数据写回之后，由站点自己 push 与部署。一个实例可以同时管理多个项目，也可以只服务一个站点。

## 设计取向

- **数据留在项目里**：内容以 JSON、Markdown、TS 数据字面量的形式存在站点仓库或数据目录，不迁移到独立数据库。
- **无运行时依赖**：Node 原生 `http` 服务，前端是普通 HTML / CSS / JS，没有构建步骤。
- **清单驱动**：菜单、字段、数据来源都由清单描述，增减面板改一个 JSON 即可，不必改代码。
- **只写数据**：不参与构建、不发布、不持有站点源码的副本。

## 功能

- **多项目管理**：顶栏下拉切换当前项目，切到哪个就读写哪个项目的数据；注册表加一项即接入新项目。
- **表格编辑**：增删改、搜索、批量导入，保存即写回数据文件，刷新后仍在。
- **Markdown 源码 + 预览**：长正文不以所见即所得方式编辑，避免表格、竖线和链接被改坏；支持图片上传与 MD 导入。
- **多 Tab 面板**：分类一个入口管类目树与标签，内容类型一个入口管自定义类型的定义与记录。
- **中英界面**：默认中文，界面文案走 i18n，可随时切换。
- **登录与权限**：用户名密码登录，可选 TOTP 两步验证与一次性恢复码；管理员 / 编辑两种角色，可生成邀请码让人自助注册。
- **数据源可切换**：默认读写本地文件，也可接站点自有接口。

## 面板一览

后台菜单由清单定义。下面是基线清单里默认启用的面板，站点清单可以在此基础上增减。

| 分组 | 面板 | 数据来源 |
|---|---|---|
| 当前项目 | 站点信息 | `src/data/site.json` |
| 当前项目 | 用户 | `dataDir/users.json` |
| 内容 | 页面 | `src/data/pages.json` + 页面 md |
| 内容 | 文章 | 发布的 md，提交到 `src/content/articles/` |
| 内容 | 媒体库 | 上传目录 |
| 内容 | 分类 | `src/data/taxonomy.json`（类目树 + 标签） |
| 内容 | 评论 | `dataDir/store.json` |
| 内容 | 内容类型 | `dataDir/content-types.json`，自定义类型的定义与记录 |
| 外观 | 样式 | `src/data/site.json` 的 theme |
| 外观 | 页头 | `src/data/site.json` 的导航 |
| 外观 | 页脚 | `src/data/site.json` 的栏目与社交按钮 |
| 外观 | 区块 | `src/data/promos.json` |
| 系统 | 后台设置 | `dataDir/admin-ui.json`，语言 / 登录页 / 后台样式 |
| 系统 | 邮件设置 | `dataDir/smtp.json`，密码加密存储 |
| 系统 | 跳转规则 | `dataDir/store.json` |
| 系统 | 404 记录 | `dataDir/store.json` |
| 系统 | 代码统计 | `src/data/code.json` |

内容类型支持 `text`、`textarea`、`number`、`checkbox`、`date`、`url`、`list`、`select`、`image` 九种字段，可从 CSV / TS / JSON 导入初始记录。类型可绑定站点已有数据文件：单 JSON、多文件目录（可按分组写回）、`store.json` 的 links 映射，或 TS 数据字面量（只替换 `export const X = [...]` 数组，类型定义与注释原样保留）；也可给类型启用树形视图，直接在记录页编辑「唯一标识 / 名称 / 子节点」或「分组 → 子项」结构，随记录一起保存。

## 快速开始

### 本地运行

需要 Node.js 20+。无需安装依赖，纯 Node 原生模块。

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

配置可写在同目录 `.env`（复制 `.env.example` 改），启动时自动加载；已经在 shell 里 export 的同名变量优先，不会被文件覆盖。

### 用模板新建站点

`intence-template` 是一个最小的 Astro 站点模板，页面、主题令牌和清单都在那边维护；后台从本仓组装。

```bash
# 在主仓执行：把模板复制到 my-site，并把后台组装到 my-site/_intence/
npm run intence -- init my-site --name "我的站点"

cd my-site
npm install
node start.mjs          # 向导：生成 .env / projects.local.json，然后起后台
npm run build           # 构建 Astro 前台
```

模板默认取与本仓同级的 `intence-template`；不存在时从 `https://github.com/taopie1006/intence-template.git` 克隆。也可用 `--template <路径>` 指定。
后台落在 `_intence/`，由 init 生成、不手工修改；站点数据仍在站点根的 `data/` 与 `src/data/`。升级后台时重跑 init 覆盖 `_intence/`，站点内容不受影响。

### 接入已有项目

Intence 独立运行，不塞进站点项目目录。它读写的是注册表里指定项目的 `dataDir`，动态数据默认落在该目录的 `store.json` 与同名 JSON 文件。

1. 复制 `projects.local.json.example` 为 `projects.local.json`（这个文件不进仓库）。
2. 改 `dataDir`，指向该项目的 `data/` 目录；可以是绝对路径，也可以是相对 Intence 根目录的路径。
3. 需要编辑文章、站点信息这类源码数据时，再填对应的目录与文件路径；没配的文件不会出现在菜单里。
4. 重启服务，顶栏下拉出现该项目，切过去即可编辑。

注册表结构：

```json
{
  "defaultProject": "my-site",
  "projects": [
    {
      "id": "my-site",
      "name": "我的站点",
      "dataDir": "../my-site/data",
      "enabled": true
    }
  ]
}
```

- `id`：项目唯一标识，用于 API 的 `?project=` 参数。
- `dataDir`：动态数据目录。
- `manifest`（可选）：指向项目自己的清单；不填则用 Intence 自带的。
- `enabled`：设为 `false` 则菜单里不显示。

加第二个项目，在 `projects` 数组里再加一项即可。

### 启用登录

本机开发可以不配任何变量，进入免登录模式，且只绑 `127.0.0.1`。**任何非本机访问都必须显式开登录**：

```bash
AUTH_REQUIRED=1 SESSION_SECRET=一段足够长的随机串 node server.mjs
```

打开后台进入「创建第一个管理员」，填写**用户名 + 邮箱 + 强密码（至少 10 位，含字母和数字）**。第一个账号建成后该入口立刻关闭，后续加人走「系统 → 用户」。

- `SESSION_SECRET` 用于会话签名、两步验证密钥与 SMTP 密码加密。请妥善保存：更换后所有会话失效，已加密的 TOTP 密钥与 SMTP 密码也无法解开。
- 若后台会短暂暴露在公网，可加一条 `SETUP_KEY`，创建首个管理员时需一并填写：

```bash
AUTH_REQUIRED=1 SESSION_SECRET=一段足够长的随机串 SETUP_KEY=自定密钥 node server.mjs
```

日常使用：

- 登录页输入用户名密码；开启两步验证后再输入验证器 6 位动态码，也可用一次性恢复码。
- 侧栏「账号安全」用于绑定 / 关闭 TOTP、重置恢复码；改密码与关闭 2FA 都要先验证当前密码。
- 管理员在「系统 → 用户」建号并分配 `admin` / `editor`，或生成一次性邀请码（可限邮箱、角色、有效期）让别人自助注册。至少保留一位启用的 admin；editor 只能管内容，不能建号或发邀请码。
- 邮箱必填，也可直接作为登录标识（忽略大小写，重复会被拒绝）。
- 恢复码丢失时，由另一位 admin 在「系统 → 用户」重置。

### 邮件设置

「系统 → 邮件设置」用于配置发信：主机、端口、加密方式（STARTTLS / SSL / 不加密）、用户名、密码或应用专用密码、发件邮箱与显示名。保存后可发送测试邮件验证；密码用 `SESSION_SECRET` 加密后存入 `<dataDir>/smtp.json`，界面只显示掩码。配置好之后，发邀请码时可勾选「同时发邮件」。该功能基于标准库 `net/tls` 实现，不需要额外依赖。

**兼容旧部署**：仍支持 `ADMIN_TOKEN` 单 token 应急通道（请求头 `x-admin-token`，只存本机浏览器），或只用 `ADMIN_PASSWORD` 走旧式密码登录；新建部署不建议再用这两种方式。

### 挂在子路径下

若反向代理把 `/cms/*` 原样转发给 Intence（不剥前缀），设 `BASE_PATH=/cms` 即可。默认入口是 `/admin/`；前端资源与接口都用相对路径，根路径与子路径共用同一份代码。

## 部署

想常驻服务器时，**一个站点一份安装**：代码一份，每站各装一份，不共用一个实例。

1. 代码按版本放到站点自己的目录：`/var/www/<站点>/Intence/releases/<版本>`，用 `current` 符号链接指向当前版本。目录结构、升级与回滚见 `docs/DEPLOY-PER-SITE.md`。
2. 配置放 `Intence/shared/.env`（不进仓库）：`SESSION_SECRET`（或 `ADMIN_TOKEN` / `ADMIN_PASSWORD`）、`SOCKET` 或 `PORT`、`BASE_PATH`、`SITE_NAME` / `SITE_TAGLINE` / `SITE_LOGO`。
3. `projects.local.json` 也放 `shared/`，只登记本站一个项目，`dataDir` 用相对路径（如 `../data`）指向站点真实数据目录。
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

5. 反向代理：以 OpenLiteSpeed 为例，用 extprocessor 指向 `uds://run/intence-<实例>/backend.sock`（也支持 `127.0.0.1:PORT`），把 `/admin(/.*)?` 转发过去。服务只绑本机地址或 socket，不要把端口开到公网。

> 本地开发是一个进程管多个项目，线上是一项目一实例。两者的差异只体现在 `projects.local.json`，代码是同一份。

> 数据文件只放服务器本地，不进 git 仓库；`git pull` 只更新工具代码，不会覆盖数据。

## 技术说明

- Node.js 原生 `http` 服务，无框架、无运行时依赖、无数据库。
- 前端是普通 HTML / CSS / JS，无构建步骤。
- 数据层在 `lib/`：每个项目一个实例，动态数据延迟合并写盘（临时文件 + 原子 rename），进程退出时刷盘。
- 长正文用 Markdown；动态数据用 JSON；站点源码里的数据以 TS / JSON 字面量原位读写。
- 服务默认只绑 `127.0.0.1`，通过 socket 或本机端口交给反向代理。
- 仓库分支：`main`。

## 目录结构

```text
server.mjs                  HTTP 服务：静态文件 + 登录 + /api/*
lib/store.mjs               动态数据层工厂，每项目独立实例
lib/articles.mjs / pages.mjs    Markdown 内容（文章 / 页面）
lib/contenttypes.mjs        自定义内容类型：定义、记录、导入
lib/taxonomy.mjs            类目树 + 标签
lib/appearance.mjs          站点信息 / 页头 / 页脚 / 区块
lib/users.mjs / invites.mjs 账号、角色、邀请码
lib/smtp.mjs / mailer.mjs   邮件配置与发信
lib/tsdata.mjs              TS 数据字面量读写
public/
  index.html                页面骨架
  app.js                    清单渲染 + 各类型编辑器
  style.css                 样式
  manifest.json             默认清单（菜单在这里定义）
examples/minimal-astro/     最小示例模板
bin/intence.mjs             脚手架命令：新建站点、组装后台
projects.json               项目注册表（示例，进仓库）
projects.local.json.example 本机配置模板
start.sh                    启动脚本（读 .env）
```

## 文档

- `CONTRACT.md`：数据契约、产品定稿口径与通用能力边界。
- `docs/DEPLOY-PER-SITE.md`：按站点部署、升级与回滚。
- `AGENTS.md`：维护者 / AI 接手说明与当前进度。
- `CONTRIBUTING.md`：贡献指南与提交约定。

## 许可

AGPL-3.0-or-later（GNU Affero General Public License v3 或更高版本），见 [LICENSE](LICENSE)。

- 可自由使用、复制、修改，包括用于你自己的网站。
- 分发修改版，或以网络服务形式向他人提供修改版时，须向使用者提供对应源码，并同样采用 AGPL-3.0 或更高版本。
- 本软件不提供任何担保。
