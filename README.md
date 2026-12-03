# Intence 轻量 Astro 内容管理

一个本地运行的网页后台：浏览器打开，填表改内容，点保存直接写回项目数据文件。

不做数据库，不做多级 CMS 结构，不部署到公网 CDN。它就是一个轻量的内容管理界面，给 Astro 站点用——**一个工具可以同时管理多个项目**。

## 功能

- **清单驱动**：后台菜单由清单（`manifest.json`）定义，加一项改一个 JSON，不用改代码。
- **多项目管理**：顶栏下拉切换当前项目，切到哪个就读写哪个项目的数据。项目注册表里加一项即可接入新项目。
- **浏览器直接编辑**：表格增删改、搜索、批量导入，保存即写回数据文件，刷新后仍在。
- **无需数据库**：long-form 正文用 Markdown，其余数据全部存 JSON。
- **中英界面**：默认中文，i18n 结构完整，可随时补全英文文案。
- **可选登录**：一个密码存环境变量，输一次 cookie 记住，不做用户系统。

当前已接通的数据类型：

| 类型 | 能做什么 |
|---|---|
| 评论 | 按状态筛选、通过、标垃圾、站长回复、删除 |
| 联盟链接 | 表格编辑、增删行、搜索、JSON/CSV 合并导入、全量保存 |
| 跳转规则 | 增删改，显示命中次数 |
| 404 记录 | 查看、删除、批量清理过期记录 |

规划中：站点信息、文章（Markdown 源码+预览）、优惠活动。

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

### 启用登录

本机开发可不设密码。任何非本机的访问都建议设密码：

```bash
ADMIN_PASSWORD=your-password node server.mjs
```

打开后先出现登录页，输密码进入。会话用 HMAC 签名的 cookie 记住 30 天；改密码会让所有会话失效。也可用 `.env` 文件配置（见 `.env.example`）。

## 部署

Intence 只负责**写回数据**，不负责站点构建和发布。写好数据后，由你的站点自己 push / 构建 / 部署。

若要把 Intence 本身放到服务器常驻：

1. 代码推到你的仓库，服务器 `git pull` 到部署目录（如 `/var/www/Intence`）。
2. 放 `.env`（不进仓库），设好 `ADMIN_PASSWORD`、`PORT` 等。
3. 编辑 `projects.local.json`，`dataDir` 指向服务器上各站点的真实数据目录。
4. 启动：

```bash
bash start.sh
```

systemd 常驻示例：

```ini
[Unit]
Description=Intence
After=network.target

[Service]
WorkingDirectory=/var/www/Intence
ExecStart=/bin/bash /var/www/Intence/start.sh
Restart=always

[Install]
WantedBy=multi-user.target
```

5. 若要走网页路径访问，用 Nginx / OLS 把某个路径反代到 `127.0.0.1:43210`；`HOST` 保持 `127.0.0.1`，不新开端口到公网。

> 数据文件（含访客邮箱等信息）只在服务器本地，不进 git 仓库。`git pull` 只更新工具代码，不会覆盖数据。

## 技术说明

- Node.js 原生 `http` 服务，无框架、无运行时依赖、无数据库。
- 前端是普通 HTML / CSS / JS，无构建步骤。
- 数据层在 `lib/store.mjs`：每个项目一个实例，内存改完标脏，延迟合并写盘（临时文件 + 原子 rename），进程退出时刷盘。
- 长正文用 Markdown，其余用 JSON；配置文件也是 JSON。
- 服务默认只绑 `127.0.0.1`。
- 仓库分支：`main`。

## 目录结构

```text
server.mjs                  HTTP 服务：静态文件 + 登录 + /api/*
lib/store.mjs               数据层工厂，每项目独立实例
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

私有项目。
