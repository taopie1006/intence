# Intence 模板数据契约

本文给维护模板的人与 AI 看：后台写什么、前台读什么、哪些边界不能动。内容运营者只需要读 `README.md`。后台与 CLI 在主仓 [taopie1006/intence](https://github.com/taopie1006/intence)。

## 三条硬边界

1. **后台由 Intence 主仓组装**。站点的 `_intence/` 目录由 `intence init` 复制生成，带 `MANAGED` 标记；升级整体覆盖，不在站点里维护第二份后台源码。
2. `_intence/` 绝不能放进 `public/`，否则会被 Astro 打进 `dist/` 公开出去。它也不进入根 `package.json` 的 `workspaces`，零依赖、不是 npm 包。
3. 运行时 `data/`、`.env`、`projects.local.json` 不进 git。内容 JSON 在 `src/data/`，文章在 `src/content/articles/`。

## 目录布局

```
site/
├── src/
│   ├── data/                 内容 JSON：site / taxonomy / pages / promos / code
│   ├── content/articles/     文章 Markdown，文件名即 slug
│   ├── pages/                首页 / 列表 / 详情 / 页面 / 关于 / 搜索 / 404
│   ├── layouts/              共享布局
│   ├── lib/                  内容读取辅助
│   └── theme/default/        默认令牌（@theme 指向这里）
├── public/uploads/           媒体库上传目录
├── data/                     运行时数据（不进 git）
├── _intence/                 后台（MANAGED，不进 git）
├── manifest.json             面板清单
└── projects.json             项目注册表
```

`dataFiles.<key>` 相对 `dataDir` 解析。模板里 `dataDir` 是 `data/`，要指内容 JSON 就写 `../src/data/<file>.json`。

## 内容数据

字段名与大小写是契约。**只能加字段，不能改名或删语义**；未知字段一律原样保留。

### `src/data/site.json`

```json
{
  "SITE": { "name": "", "author": "", "url": "", "tagline": "", "description": "", "logo": "", "favicon": "" },
  "NAV": [{ "label": "首页", "href": "/", "hot": false, "children": [] }],
  "FOOTER_COLUMNS": [{ "title": "栏目", "links": [{ "label": "关于", "href": "/about/" }] }],
  "SOCIALS": [{ "label": "YouTube", "href": "https://youtube.com/@handle", "icon": "youtube", "size": 22, "type": "img" }],
  "theme": {
    "color": "", "font": "",
    "colors": { "primary": "", "background": "", "text": "", "textSecondary": "", "heading": "", "link": "", "onPrimary": "", "border": "" },
    "fontBody": "", "fontHeading": "", "googleFont": ""
  }
}
```

`NAV` 与页脚链接节点形状为 `{ label, href, hot?, children? }`，`href` 必填。颜色只接受 CSS 颜色写法，字体只接受字体名与逗号分隔；`googleFont` 是在线加载的 CSS2 family 查询值。

### `src/data/taxonomy.json`

```json
{
  "categories": [{ "slug": "news", "name": "新闻", "aliases": [], "description": "", "children": [] }],
  "tags": [{ "slug": "astro", "name": "Astro", "count": 0 }]
}
```

分类是树，`slug` 全树唯一；标签是平铺数组。未知字段原样保留。

### `src/data/pages.json`

```json
[{ "slug": "about", "md": "---\ntitle: 关于\n---\n\n正文" }]
```

`md` 必须是 frontmatter + Markdown。也可用 `pagesDir` 指向 `src/content/pages/*.md`，两者二选一。

### `src/data/promos.json`

```json
{ "sidebarBlocks": [] }
```

区块名由清单 `appearance-blocks.blocks[].varName` 决定。模板只保留 `sidebar-promos`；条目字段为 `title / text / image / imageAlt / link / linkText`。

### `src/data/code.json`

```json
{ "statsCode": "", "headCode": "", "bodyCode": "" }
```

三段公开前端代码原样输出，不放密钥。404 页不输出 `statsCode`。

### `src/content/articles/*.md`

文件名（去 `.md`）即 `slug`。文件以 frontmatter 开头：

```markdown
---
title: 文章标题
description: 摘要
pubDate: "2026-12-11"
updatedDate: ""
category: 新闻
categories: []
tags: []
keywords: []
seoTitle: ""
noindex: false
canonical: ""
image: ""
author: admin
draft: false
---

正文 Markdown
```

日期写 `YYYY-MM-DD` 或 ISO 值；`pubDate` 在未来且非草稿表示已预约。`draft: true` 不进入前台已发布列表。后台可通过项目配置把内部键映射到自己的 frontmatter 键名，未配置的键与键序原样保留。

### 运行时数据（`data/`，不进仓库）

`store.json` 保存评论、点赞、链接点击、跳转规则、404、限流、访客明细与统计排除 IP；`users.json` 保存用户（用户名、密码哈希、邮箱、角色）；`admin-ui.json` 保存后台自己的语言、登录页与样式；`smtp.json` 保存加密后的邮件配置；`content-types.json` 保存自建类型定义。

密码是 `scrypt$salt$hash`，SMTP 密码用 `SESSION_SECRET` 加密，恢复码只存哈希。不得把明文密钥写进任何数据文件。

### 图片路径

后台上传写到 `public/uploads/`，返回 `/uploads/...` 开头的站内绝对路径。封面、`image` 字段与区块图片都存这个路径字符串，不存对象。

## 必需页面

| 页面 | 读什么 |
|---|---|
| `src/pages/index.astro` | `SITE`、`NAV`、已发布文章、侧栏区块 |
| `src/pages/articles/index.astro` | 已发布文章 + 分类 / 标签 |
| `src/pages/articles/[slug].astro` | 单篇 Markdown |
| `src/pages/pages/[slug].astro` | `pages.json` 的 Markdown |
| `src/pages/about.astro` | `about` 页面 |
| `src/pages/search.astro` | 构建期文章索引 |
| `src/pages/404.astro` | 静态提示页，不上报浏览 |

## `@theme` 规则

布局层用 `@theme` 别名指向 `src/theme/default`；复制一份目录改名即可换外观，不改后台数据字段。后台只管「区块顺序 + 令牌」，不生成布局。组件 props 不承诺跨版本稳定，升级时自行 diff。

## 面板基线

清单 `enabled: true` 共 17 项：15 个前台数据面板（站点信息、用户、页面、文章、媒体库、分类、评论、内容类型、样式、页头、页脚、区块、跳转规则、404 记录、代码统计），加上后台设置与邮件设置。

内容类型引擎提供类型定义与三种存储适配器（单 JSON / 多文件目录 / `store.json.links`）。站点可自建类型并绑定现有文件；创建绑定已有文件的类型时不能写空记录文件。

## 接入与发布

- `projects.json` 的 `dataDir` 指运行时目录，`dataFiles` 指内容 JSON，`articlesDir` 指文章 Markdown，`uploadDir` 指上传目录。
- 模板显式使用自己的 `manifest.json`；不填才使用后台默认清单。
- 「发布到前台」用 Git blob sha 比对内容文件，差异一次提交到站点仓库，触发 CI 构建；运行时数据永不发布。令牌只从 `GITHUB_TOKEN` 读取。
- 模板不预置自动部署工作流；`npm run build` 产出 `dist/`，部署目标与触发方式由使用者决定。云端一键上线路径属 v0.9 正式独立版。

## 禁止改动

- `_intence/`、`dist/` 是组装/构建产物，不手改。
- 内容字段名、`store.json` 键名、文章 frontmatter 语义键只能增加，不能改名或删除。
- 不把运行时 `data/`、`.env`、`users.json` 提交进仓库。
