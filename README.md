# Intence 模板

一个可直接用于生产的 Astro 静态站起点：内容由 Intence 后台编辑，前台在构建时读取文件。没有数据库，后台不进入 `public/`，部署产物是纯静态文件。

## 快速开始

已安装 `intence` 命令时：

```bash
intence init my-site --name "我的站点"
cd my-site
npm install
node start.mjs          # 首次向导：生成 .env / projects.local.json，并启动后台
```

也可以在另一个终端只构建前台：

```bash
npm run build
```

从源码使用脚手架：

```bash
git clone https://github.com/taopie1006/intence.git
cd intence
npm link
intence init my-site
```

后台默认地址是 `http://127.0.0.1:43210/admin/`。首次访问由第一个人创建管理员：用户名、邮箱和至少 10 位含字母数字的密码；管理员建成后注册入口自动关闭。本地可以用 `--no-auth` 走免登录模式。

## 部署

模板自带 `.github/workflows/deploy.yml`：推送 `main` 后构建并把 `dist/` 发布到 Cloudflare Pages。需要在仓库 Secrets 里配置：

- `CF_API_TOKEN`
- `CF_ACCOUNT_ID`
- `CF_PAGES_PROJECT`

也可以把 `dist/` 交给任何静态托管服务；后台「发布到前台」会把内容文件提交到仓库，CI 负责重新构建。

## 目录

| 路径 | 用途 | 进 git |
|---|---|---|
| `src/` | Astro 页面、主题与内容 JSON | 是 |
| `src/content/articles/*.md` | 文章正文，文件名即 slug | 是 |
| `data/` | 运行时数据：评论、404、跳转、访客、用户、后台设置 | 否 |
| `_intence/` | 后台，由 `intence init` 从 Intence 主仓组装，带 `MANAGED` 标记 | 否 |
| `manifest.json` | 站点后台面板清单（17 项通用面板） | 是 |

后台通过 `projects.json` 的 `dataFiles` 读写内容：路径相对 `data/` 解析，所以 `../src/data/site.json` 指的就是 `src/data/site.json`。运行时数据始终留在 `data/`，不会被发布到前台仓库。

## 改外观

`@theme` 别名定义在 `astro.config.mjs`，默认指向 `src/theme/default`。复制该目录、改别名即可换整套布局与令牌，不需要改后台数据字段。后台「样式」面板写入的颜色和字体会覆盖同名 CSS 变量。

## 边界

- 不要手改 `_intence/`；它是组装产物，升级会整体覆盖。后台功能请改 Intence 主仓后重新组装。
- 不要把 `_intence/` 放进 `public/`，否则会被打进公开的 `dist/`。
- 404 页不注入统计脚本，也不上报浏览。
- 完整数据契约见 `CONTRACT.md`；给维护 AI 的提示见 `AGENTS.md`。

## 许可

AGPL-3.0-or-later。
