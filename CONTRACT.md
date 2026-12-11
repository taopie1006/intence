# Intence 通用版数据契约（CONTRACT.md）

> v0.7 草案：2026-12-10，随仓库 v0.7.0 发布，对应 `docs/NEXT-STEPS.md` 第 6 步的契约阶段。
> 后台仍由用户评审，字段可能调整；有改动要同步本文与 `AGENTS.md`，并随 v0.7.x 小版本发布。
> 版本口径（2026-12-10 用户定）：**不发 v1.0.0**；后台改到大致可用后，从 v0.9 起做正式独立版并公开。
> 读者：用 AI 改外观的人、接手维护的 AI、以及后面抽 `intence-template` 的人。
> 内容运营者不看本文，只看模板 README。
> 决策依据：`docs/DECISIONS.md`（口径最高）、`docs/SITE-SPECIFIC.md`（剥离清单）、`docs/GENERIC-CAPABILITIES.md`（能力基线）。

---

## 0. 三条硬边界

1. **单一真源是 `intence` 仓库**。用户站里的 `_intence/` 后台目录由发布脚本从主仓复制组装，不在每个站里手工维护第二份。
   - `_intence/` 绝不能放进 `public/`，否则会被 Astro 打进 `dist/` 公开出去。
   - `_intence/` 绝不写进根 `package.json` 的 `workspaces`，它零依赖、不是 npm 包。
   - 部署脚本只清 `dist/` / `html/`，不碰仓库根目录。
2. **仓库布局可以组装，数据契约必须解耦**。Intence 只认三样东西：内容 JSON、文章 Markdown、上传目录。
   它不认识 Astro 的组件、布局或任何内部目录结构；AI 改 `src/` 时只要不改本文的路径与字段，后台和前台就能对上。
3. **密钥不进内容数据**。`src/data/*.json` 会被提交、会被前台读，只放公开内容。
   GitHub token、会话密钥、邮件 API key 一律放环境变量或服务端 `.env`；后台 `users.json`（含 scrypt 哈希）、运行时 `data/` 不进 git。
   后台不发信；要发信由使用者自己接 HTTP 邮件 API，模板不预置账号。

---

## 1. 目录职责（通用模板的目标布局）

```text
mysite/
├── src/
│   ├── data/                   # 内容 JSON：站点信息、分类、页面、区块、代码统计
│   ├── content/articles/       # 文章 md（文件名 = slug）
│   ├── content/pages/          # 页面 md（可选；也能用 pages.json）
│   ├── theme/default/          # 布局与语义色令牌，@theme 别名指向这里
│   └── pages/                  # 首页 / 列表 / 详情 / 关于 / 搜索 / 404
├── data/                       # 运行时数据，不进 git：store.json / users.json / 草稿 / 审计
├── public/
│   ├── uploads/                # 媒体库上传目录
│   └── _redirects              # 可选：静态跳转规则
├── _intence/                   # 后台，发布脚本组装产物，MANAGED 标记
├── manifest.json               # 15 个通用面板的清单
├── projects.json               # 注册表：dataDir / dataFiles / publishRepoDir
├── astro.config.mjs
├── start.mjs                   # 首次向导：生成 .env 与本机配置
└── package.json
```

**当前状态**：仓库里的 `examples/minimal-astro/` 还是旧布局，内容 JSON 与运行时数据都在根目录 `data/`。
抽 `intence-template` 时按本契约迁到 `src/data/`：在 `projects.json` 里用 `dataFiles` 指向 `../src/data/*.json`（相对 `dataDir` 解析），
并设 `publishRepoDir: "src/data"`，让「发布到前台」把内容提交到同一个位置。青松仓库根 `data/*.json` 是历史存量例外，不迁移、不为它改契约。

`data/` 与 `src/data/` 的区别必须记牢：

| 目录 | 放什么 | 进 git | 谁写 |
|---|---|---|---|
| `src/data/` | 内容：站点信息、分类 / 标签、页面、区块、代码统计 | 是 | 后台写，Astro 构建读，发布按钮提交 |
| `src/content/articles/` | 文章 md | 是 | 后台写草稿，发布按钮提交到仓库 |
| `public/uploads/` | 上传图片 | 是（按需） | 后台上传，发布按钮可一并提交 |
| `data/` | 运行时：评论 / 404 / 跳转 / 访客、用户、草稿、审计、后台外观 | 否 | 后台，只在本地或主机 |

---

## 2. 内容文件 schema

字段名与大小写是契约。**只能加字段，不能改名或删语义**；未知字段一律原样保留。

### `src/data/site.json`

```json
{
  "SITE": {
    "name": "", "author": "", "tagline": "", "description": "",
    "url": "", "logo": "", "favicon": ""
  },
  "NAV": [
    { "label": "首页", "href": "/", "hot": false, "children": [] }
  ],
  "FOOTER_COLUMNS": [
    { "title": "栏目", "links": [{ "label": "关于", "href": "/about/" }] }
  ],
  "SOCIALS": [
    { "label": "YouTube", "href": "https://youtube.com/@handle", "icon": "youtube", "size": 22, "type": "img" }
  ],
  "theme": {
    "color": "", "font": "",
    "colors": {
      "primary": "", "background": "", "text": "", "textSecondary": "",
      "heading": "", "link": "", "onPrimary": "", "border": ""
    },
    "fontBody": "", "fontHeading": "", "googleFont": ""
  }
}
```

- `SITE.name` / `SITE.tagline` / `SITE.description` 是首页与 SEO 的默认值；`SITE.logo` / `SITE.favicon` 是站内图片路径或完整 URL。
- `NAV` / `FOOTER_COLUMNS[].links` 的节点形状是 `{ label, href, hot?, children? }`，`href` 必填。后台页头 / 页脚面板维护这两个数组。
- `SOCIALS[].label` 用内置平台名（YouTube / Instagram / TikTok / Pinterest / Facebook / X (Twitter) / LinkedIn / Reddit），后台按平台模板拼 URL；`type` 可为 `img` / `rss`。
- `theme.colors` 是 8 个语义色，`color` / `font` 是它们的旧别名，保留兼容。颜色只接受 CSS 颜色写法，字体栈只接受字体名与逗号分隔；`googleFont` 是 CSS2 family 查询值，在线加载、不下载到本站。

### `src/data/taxonomy.json`

```json
{
  "categories": [
    { "slug": "news", "name": "新闻", "aliases": [], "description": "", "children": [] }
  ],
  "tags": [
    { "slug": "astro", "name": "Astro", "count": 0 }
  ]
}
```

- `categories` 是树，节点必填 `slug` 与 `name`，`slug` 全树唯一；`children` 可递归。
- `tags` 是平铺数组，必填 `slug` 与 `name`；站点已有的 `label` / `description` / `parent` / `order` / `products` 会被保留。
- 文章编辑器从这两处读取候选；模板页不需要认识它们。

### `src/data/pages.json`

```json
[{ "slug": "about", "md": "---\ntitle: 关于\n---\n\n正文" }]
```

- 数组，每项 `{ slug, md }`。`slug` 是页面标识；`md` 必须是以 `---` 包裹的 frontmatter + Markdown 正文。
- 页面 frontmatter 常用键：`title`（必填）、`description`、`template`、`crumb`、`path`、`component`。除非配了 `component`，正文不能为空。
- 也可改用 `pagesDir` 指向 `src/content/pages/*.md`；两者二选一，别同时写。

### `src/data/promos.json`

```json
{ "sidebarBlocks": [] }
```

- `appearance-blocks` 面板由清单里的 `blocks[]` 声明区块，每个声明给一个 `varName`（这里是 `sidebarBlocks`）和字段表。
- 通用模板只保留 `sidebar-promos`；`deals-banner` 已按 `docs/SITE-SPECIFIC.md` 第 4 节剥离，属于站点自有内容。
- 区块条目字段按清单声明：`title` / `text` / `image` / `imageAlt` / `link` / `linkText`。`image` 存图片路径字符串。

### `src/data/code.json`

```json
{ "statsCode": "", "headCode": "", "bodyCode": "" }
```

- 三段代码原样输出到前台：`statsCode`（统计脚本）、`headCode`（head 内）、`bodyCode`（body 末尾）。
- 这里是公开前端代码，不放 token。具体统计脚本内容属于站点配置，不属于通用能力。

### `src/content/articles/*.md`

文件名（去 `.md`）= `slug`。文件必须以 frontmatter 开头：

```markdown
---
title: 文章标题
description: 摘要
pubDate: "2026-12-10"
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

- 后台编辑器内部用 `title / description / pubDate / updatedDate / category / tags / draft` 等键；
  项目可配 `fields.article` 把它们映射到自己的 frontmatter 键名（如 HouseScenery 的 `status: published`），未配置的键与键序原样保留。
- 日期写 `YYYY-MM-DD` 或带时间的 ISO 值，编辑后归一化为 `YYYY-MM-DDTHH:mm:ss+08:00`；`pubDate` 在未来且非草稿 = 已预约，定时发布由后台处理。
- `draft: true` 不进已发布镜像；草稿正文另存 `data/articles/*.json`。
- 文章列表可由 `articlesDir` 直接指仓库 `src/content/articles/`，也可用 `data/published-articles/` 做镜像（青松线上用后者），
  发布按钮都提交到仓库 `src/content/articles/`。

### 运行时数据（`data/`，模板可留空文件，不进仓库）

`store.json` 的形状固定为：

```json
{
  "comments": {}, "likes": {}, "links": {}, "clicks": {},
  "redirects": {}, "redirectClicks": {}, "deletedRedirects": [],
  "notfounds": {}, "rate": {},
  "visits": { "total": { "visitors": 0, "views": 0 }, "days": {}, "sources": {}, "referrers": {}, "pages": {}, "details": {} },
  "adminIps": []
}
```

- 这是运行时唯一写者（后台）的文件；前台只通过自己的接口写评论 / 404 / 点击，不要直接改。
- `visits.details` 按 UTC+8 日期存逐项明细，概览按时段从它重算；`adminIps` 是统计排除名单。
- `users.json`：`{ "users": [{ "username", "passwordHash", "role": "admin|editor", "name", "bio", "email", "enabled", "v", "createdAt" }] }`。
  **新建用户 `email` 必填**（可作登录标识，忽略大小写）；老用户缺邮箱时编辑保留原值不被清空。
  密码是 `scrypt$salt$hash`，**绝不把明文密码写进这个文件**；文件不存在且未开 `AUTH_REQUIRED` 时才回退 `ADMIN_PASSWORD`。
  可选 `totp` 字段：`{ enabled, secret（SESSION_SECRET 加密后的密文）, lastCounter, recovery: [哈希] }`；
  恢复码只回显一次、落盘只有哈希。用户表至少保留一位启用的 admin。
- `setup.json` 旧机制（一次性随机密钥，v0.7.3 起默认不再生成）：只存 `{ hash, createdAt }`，不存密钥明文；
  `invites.json` 存邀请码哈希、角色、有效期与使用记录，不存用户密码。
- `smtp.json`：`{ enabled, host, port, encryption: "ssl|starttls|none", user, passEnc, from, fromName }`。
  `passEnc` 是 `SESSION_SECRET` 加密后的密文（AES-256-GCM），**不明文存 SMTP 密码**；前端只拿到掩码。
  发信用标准库 `net/tls`，零 npm 依赖；仅用于测试邮件与邀请码邮件。
- `admin-ui.json`：`{ "login": { "mode": "center|split", "logo": "", "image": "" } }`。这是后台自己的外观，不是前台 `site.json`；不配就用内置 SVG 标记。
- `content-types.json`：`{ "version": 1, "types": [{ "slug", "name", "keyField", "fields": [], "storage": {} }] }`；
  自建类型的默认记录落在 `data/content-types/<slug>.json`。字段类型只有 9 种：`text / textarea / number / checkbox / date / url / list / select / image`。
  `number` 用 `integer: true`、`date` 用 `withTime: true`、`select` 多选 `multiple: true`；`image` 的值就是媒体库路径字符串。
  `posts / articles / pages / categories / tags / comments / media` 是保留 slug，自建类型不能占用。
  **创建绑定已有文件的类型时不能写空记录文件**，否则会清空站点原数据。

### 图片路径约定

- 后台上传写到项目 `uploadDir`（模板是 `public/uploads/`），返回 `uploadPrefix`（默认 `/uploads/`）开头的站内绝对路径。
- 文章封面、内容类型 `image` 字段、区块 `image` 字段都存这个路径字符串，不存 `{ id, src, alt }` 对象。
- 发布按钮默认把上传提交到 `public/wp-content/uploads`；通用模板应设 `uploadRepoDir: "public/uploads"`，让仓库路径与运行时路径一致。

---

## 3. 必需页面与 `@theme` 规则

### 3.1 薄模板页面清单

目标 `src/` ≤ 15 个文件，至少覆盖：

| 页面 | 读什么 | 状态 |
|---|---|---|
| 首页 `src/pages/index.astro` | `SITE`、`NAV`、`articles.json` / 已发布文章 | 已有（demo 最简版） |
| 文章列表 | 已发布文章 + 分类 / 标签 | 待抽仓库时补 |
| 文章详情 `articles/[slug].astro` | 单篇 md 渲染 | 已有（最简版） |
| 页面 `pages/[slug].astro` | `pages.json` 的 md | 待抽仓库时补 |
| 关于 / 搜索 / 404 | `SITE`、`pages.json`、构建期索引 | 待抽仓库时补 |

404 页可以记 404，但**不要上报页面浏览**；浏览埋点只放正常页，GA / GTM 由 `code.json` 自行注入。

### 3.2 `@theme` 别名

- 布局层用 `@theme` 别名指向 `src/theme/default`；用户复制一份改名即可换外观，不改后台数据字段。
- 后台只管「区块顺序 + token」，**不长成布局编辑器**。布局永远是 `src/` 的事。
- 数据字段只增不改、不删语义；组件 props 不承诺跨版本稳定，升级时自行 diff。
- 当前 demo 还没有 `@theme` 与 `src/theme/`，这是抽仓库时要补的一项，不要误以为已经实现。

---

## 4. 通用面板基线（15 个，缺一不可）

| 分组 | 面板 |
|---|---|
| 当前项目（2） | 站点信息 `config-site`、用户 `system-users` |
| 内容（6） | 页面 `content-pages`、文章 `content-articles`、媒体库 `content-media`、分类 `content-taxonomy`、评论 `content-comments`、内容类型 `content-types` |
| 外观（4） | 样式 `appearance-style`、页头 `appearance-header`、页脚 `appearance-footer`、区块 `appearance-blocks` |
| 系统（3） | 跳转规则 `system-redirects`、404 记录 `system-notfounds`、代码统计 `system-codes` |

「后台设置」`system-settings`（v0.7.1 起，之前叫 `appearance-login`）是后台自己的面板：后台语言、后台登录页、后台样式，
数据存 `dataDir/admin-ui.json`，与前台 `site.json` 无关。上表 15 项是前台数据面板基线；
加上它与「邮件设置」`system-settings`/`system-smtp`，清单里 `enabled:true` 实际是 **17 项**（v0.7.3 起；旧文档写「15 个面板」时把后台面板排除在外，抽模板时按 17 项核对，别误删）。
老站点清单里仍写 `appearance-login` 也照样能用——两个 slug 指向同一个面板。
优惠 / 工具 / 联盟产品 / 联盟链接是站点自建类型，**不在这 15 项里**，通用代码里不出现这些名字。

---

## 5. 接入与发布

- `projects.json` 的 `dataDir` 指运行时目录，`dataFiles` 指内容 JSON（相对 `dataDir` 解析，绝对路径也允许），`articlesDir` 指文章 md，`uploadDir` 指上传目录。
- `manifest` 可指向项目自己的清单；不填用后台默认清单。通用模板必须显式指向自己的干净清单。
- 「发布到前台」`POST /api/admin/publish` 用 Git blob sha 比对内容文件，差异一次 commit 到 GitHub 仓库，触发 CI 构建；
  运行时数据（`store.json` / `users.json` / 草稿 / 审计）永不发布。token 只从 `GITHUB_TOKEN` 环境变量读。
- 部署只走一条默认路线：云端构建（CF Pages 或 GitHub Actions），本地零构建。主机只放静态产物，不 checkout 源码。

---

## 6. 禁止改动的位置

- `_intence/` 带 `MANAGED` 标记，升级会覆盖；要改功能就改主仓，走发布脚本。
- `dist/` / `html/` 是构建产物，永远不要手改。
- `src/data/` 的字段名、`store.json` 的键名、`articles` frontmatter 的语义键：只能加，不能改名或删。
- 不要把运行时 `data/`、`.env`、`users.json` 提交进仓库。
- 不要把站点专有内容类型名（优惠 / 工具 / 联盟产品 / 联盟链接）写回通用代码或通用清单。
