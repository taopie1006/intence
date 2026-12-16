# Intence 数据契约与产品口径（CONTRACT.md）

> v0.7 草案：2026-12-10 起草，随 v0.7.x 小版本同步更新；后台仍可能调整，改动同时更新本文与 `AGENTS.md`。
> 版本口径：**不发 v1.0.0**；后台改到大致可用后，从 v0.9 起做正式独立版并公开。
> 口径优先级：**本文 > `AGENTS.md` > `CHANGELOG.md`（历史条目不动）**。
> 读者：用 AI 改外观的人、接手维护的 AI、使用模板建站的人。
> 内容运营者不读本文，只看模板 README。
> 许可：AGPL-3.0-or-later（见 `LICENSE`）。

---

## 0. 三条硬边界

1. **单一真源是 `intence` 仓库**。用户站里的 `_intence/` 后台目录由发布脚本从主仓复制组装，不在每个站里手工维护第二份。
   - `_intence/` 绝不能放进 `public/`，否则会被 Astro 打进 `dist/` 公开出去。
   - `_intence/` 绝不写进根 `package.json` 的 `workspaces`，它零依赖、不是 npm 包。
   - 部署脚本只清 `dist/` / `html/`，不碰仓库根目录。
2. **仓库布局可以组装，数据契约必须解耦**。Intence 只认三样东西：内容 JSON、文章 Markdown、上传目录。
   它不认识 Astro 的组件、布局或任何内部目录结构；AI 改 `src/` 时只要不改本文的路径与字段，后台和前台就能对上。
3. **密钥不进内容数据**。`src/data/*.json` 会被提交、会被前台读，只放公开内容。
   GitHub token、会话密钥等一律放环境变量或服务端 `.env`；后台 `users.json`（含 scrypt 哈希）、运行时 `data/` 不进 git。
   后台默认不配置发信；启用发信时由「系统 → 邮件设置」面板配置 SMTP，使用标准库 `net/tls`，密码用 `SESSION_SECRET` 加密后存 `data/smtp.json`（见 §2 运行时数据），这是下面「secret 不进 data/*.json」规则的唯一例外。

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
├── manifest.json               # 17 项通用面板的清单
├── projects.json               # 注册表：dataDir / dataFiles / publishRepoDir
├── astro.config.mjs
├── start.mjs                   # 首次向导：生成 .env 与本机配置
└── package.json
```

**仓库现状**：内容 JSON 放在 `src/data/`，运行时数据在 `data/`；官方站点模板在主仓 `template/`（从原独立模板仓并入，保留提交历史，含 `src/theme/default` 与 7 个薄页面），`examples/minimal-astro/` 是最小演示。`intence init` 把模板复制到站点目录，并从主仓组装后台到 `_intence/`。

在 `projects.json` 里用 `dataFiles` 指向 `../src/data/*.json`（相对 `dataDir` 解析），并设 `publishRepoDir: "src/data"`，让「发布到前台」把内容提交到同一个位置。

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
- `tags` 是平铺数组，必填 `slug` 与 `name`；站点已有的 `label` / `description` / `parent` / `order` 等额外键会被保留。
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
- 通用模板只保留示例区块 `sidebar-promos`；其它横幅、推广位由站点在自己的清单 `blocks[]` 里声明，不写进通用模板。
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
  项目可配 `fields.article` 把它们映射到自己的 frontmatter 键名（例如用 `status: published` 表示已发布），未配置的键与键序原样保留。
- 日期写 `YYYY-MM-DD` 或带时间的 ISO 值，编辑后归一化为 `YYYY-MM-DDTHH:mm:ss+08:00`；`pubDate` 在未来且非草稿 = 已预约，定时发布由后台处理。
- `draft: true` 不进已发布镜像；草稿正文另存 `data/articles/*.json`。
- 文章列表可由 `articlesDir` 直接指仓库 `src/content/articles/`，也可用 `data/published-articles/` 做镜像（线上部署用后者）；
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
- `admin-ui.json`：`{ "lang": "zh|en", "login": { "mode": "center|split", "logo": "", "image": "" }, "style": { ... } }`。
  这是后台自己的外观，不是前台 `site.json`；不配就用内置 SVG 标记与默认样式。
- `content-types.json`：`{ "version": 1, "types": [{ "slug", "name", "keyField", "fields": [], "storage": {} }] }`；
  自建类型的默认记录落在 `data/content-types/<slug>.json`。字段类型只有 9 种：`text / textarea / number / checkbox / date / url / list / select / image`。
  `number` 用 `integer: true`、`date` 用 `withTime: true`、`select` 多选 `multiple: true`；`image` 的值就是媒体库路径字符串。
  `posts / articles / pages / categories / tags / comments / media` 是保留 slug，自建类型不能占用。
  **创建绑定已有文件的类型时不能写空记录文件**，否则会清空站点原数据。
- 内容类型的存储由 `lib/contenttypes.mjs` 的 `STORAGE_KINDS` 放行，支持 `json`（单 JSON 文件，可带 `itemKey` 顶层记录键与 `sections` 分节）/ `dir`（多文件目录，可按 `groupKey` 分组写回，读出的记录带 `_group` 分组序号）/ `links`（`store.json.links`）/ `ts`（TS 文件里的 `(export) const <varName>: T[] = [...]` 数组字面量）。`ts` 存储只替换该数组字面量，类型定义、注释与其它 const 原样保留；同文件其它 const 用 `sections: { 原始 const 名: 返回别名 }` 一并读写，后台类型设置里配置 `storage.file` / `storage.varName` / `readOnly`。
  - **可选树形视图**：`type.tree = { section, format: 'nodes' | 'groups' }`，`section` 自动登记进 `sections`（未写映射时原始键 = 区块名）。`nodes` 是 `[{ slug, name, children }]`（可用 `idKey` / `labelKey` / `childrenKey` 改名，要求唯一标识与名称非空、不重复）；`groups` 是 `{ 组名: ['子项', ...] }`。树形视图需要绑定 `ts` 存储或带 `itemKey` 的 `json` 存储；写入前做结构校验，区块数据通过 `PUT /api/admin/type-data` 的 `patch` 与记录一起保存。

### 图片路径约定

- 后台上传写到项目 `uploadDir`（模板是 `public/uploads/`），返回 `uploadPrefix`（默认 `/uploads/`）开头的站内绝对路径。
- 文章封面、内容类型 `image` 字段、区块 `image` 字段都存这个路径字符串，不存 `{ id, src, alt }` 对象。
- 发布按钮默认把上传提交到 `public/wp-content/uploads`；通用模板应设 `uploadRepoDir: "public/uploads"`，让仓库路径与运行时路径一致。

---

## 3. 必需页面与 `@theme` 规则

### 3.1 薄模板页面清单

目标 `src/` 保持薄（约十几个文件），至少覆盖以下页面（`template/` 已提供参考实现）：

| 页面 | 读什么 |
|---|---|
| 首页 `src/pages/index.astro` | `SITE`、`NAV`、已发布文章 |
| 文章列表 | 已发布文章 + 分类 / 标签 |
| 文章详情 `articles/[slug].astro` | 单篇 md 渲染 |
| 页面 `pages/[slug].astro` | `pages.json` 的 md |
| 关于 / 搜索 / 404 | `SITE`、`pages.json`、构建期索引 |

404 页可以记 404，但**不要上报页面浏览**；浏览埋点只放正常页，GA / GTM 由 `code.json` 自行注入。

### 3.2 `@theme` 别名

- 布局层用 `@theme` 别名指向 `src/theme/default`；用户复制一份改名即可换外观，不改后台数据字段。
- 后台只管「区块顺序 + token」，**不长成布局编辑器**。布局永远是 `src/` 的事。
- 数据字段只增不改、不删语义；组件 props 不承诺跨版本稳定，升级时自行 diff。

---

## 4. 通用面板基线（17 项，缺一不可）

| 分组 | 面板 |
|---|---|
| 当前项目（2） | 站点信息 `config-site`、用户 `system-users` |
| 内容（6） | 页面 `content-pages`、文章 `content-articles`、媒体库 `content-media`、分类 `content-taxonomy`、评论 `content-comments`、内容类型 `content-types` |
| 外观（4） | 样式 `appearance-style`、页头 `appearance-header`、页脚 `appearance-footer`、区块 `appearance-blocks` |
| 系统（5） | 后台设置 `system-settings`、邮件设置 `system-smtp`、跳转规则 `system-redirects`、404 记录 `system-notfounds`、代码统计 `system-codes` |

- 「后台设置」`system-settings`（v0.7.1 起，之前叫 `appearance-login`）管后台语言、登录页与后台样式，数据存 `dataDir/admin-ui.json`，与前台 `site.json` 无关。
- 上表 17 项即 `examples/minimal-astro/manifest.json` 与 `public/manifest.json` 中 `enabled:true` 的基线；站点清单只能在此基础上做加法（站点专有面板），不能做减法或禁用 app 级基线面板。旧口径里的「15 个面板」没有把后台设置 / 邮件设置算进去，按 17 项核对，别误删。
- 老站点清单里仍写 `appearance-login` 也照样能用——两个 slug 指向同一个面板；`withAppPanels()` 在两处清单出口强制并入缺失或禁用的基线项。
- 站点自建的内容类型（单 JSON / 多文件目录 / `store.json.links` 等）不在基线里；**通用代码里不出现站点自定义类型名**，类型由站点在「内容类型」里自建或由站点配置声明。

---

## 5. 接入与发布

- `projects.json` 的 `dataDir` 指运行时目录，`dataFiles` 指内容 JSON（相对 `dataDir` 解析，绝对路径也允许），`articlesDir` 指文章 md，`uploadDir` 指上传目录。
- `manifest` 可指向项目自己的清单；不填用后台默认清单。通用模板必须显式指向自己的干净清单。
- 「发布到前台」`POST /api/admin/publish` 以发布基线（`dataDir/.publish-baseline.json`，每路径记本地 / 线上 blob sha）为准：
  只把后台相对基线改过、且与线上不同的文件一次 commit 到 GitHub 仓库，触发 CI 构建；线上被其它途径改过不驱动后台发布；
  后台与线上都改过同一文件时拒绝发布并列出冲突。首次发布只建立基线不提交（`baselineCreated`），`dryRun` 不写基线。
  运行时数据（`store.json` / `users.json` / 草稿 / 审计）永不发布。token 只从 `GITHUB_TOKEN` 环境变量读。
- 默认部署路线：云端构建（GitHub Actions 或其它 CI），本地零构建；主机只放静态产物，不 checkout 源码。本地构建备选，主机自构建不做。

---

## 6. 禁止改动的位置

- `_intence/` 带 `MANAGED` 标记，升级会覆盖；要改功能就改主仓，走发布脚本。
- `dist/` / `html/` 是构建产物，永远不要手改。
- `src/data/` 的字段名、`store.json` 的键名、`articles` frontmatter 的语义键：只能加，不能改名或删。
- 不要把运行时 `data/`、`.env`、`users.json` 提交进仓库。
- 不要把站点自定义内容类型名写回通用代码或通用清单。

---

## 7. 产品定稿与通用能力边界

### 7.1 定位与不做的事

- **定位**：文件级内容编辑层 + 一份薄 Astro 模板。不是 WordPress 替代品，不是运行时 CMS，不做插件系统、不做主题市场。
- 不做插件 / 主题市场，是因为它们会把长期维护责任（生命周期、兼容、审核、权限）压在一个人身上；外观交给用户在 `src/` 里用 AI 改。
- 不做运行时 CMS（不引入必选数据库、不常驻动态渲染）；静态站 + 构建时数据是默认形态。
- 不做 OAuth、邮箱验证码、短信登录；保留的唯一对外登录辅助是管理员建号 + 一次性邀请码自助注册，二次认证用 TOTP + 恢复码。
- 服务端业务能力（支付、搜索服务、订单等）不接进后台：支付用托管结算，搜索用 Pagefind（构建期生成索引），表单 / 邮件用第三方或自建 SMTP 配置。

### 7.2 发行与扩展面

- **单仓发行、契约解耦**：仓库布局可以打包成一个模板（`_intence/` 由脚本组装），但后台只认内容 JSON / Markdown / 上传目录三样契约。开发期独立运行，发行期组装进模板。
- **扩展面三个，做两个**：
  - 前台外观：`src/` 与 `@theme` 自由改；承诺「数据字段只增不改、不删语义」，不承诺组件 props 跨版本稳定。
  - 数据与面板：`extras/panels/*.js` + `manifest.json` 加一项；能加载、不报错，**不是 API，坏了改自己的文件**，不承诺兼容。
  - 服务端能力（支付、搜索服务、发信服务等）：不做。
- **文档分工**：`README.md` 服务内容运营者；`CONTRACT.md` 与 `AGENTS.md` 服务用 AI 改外观的人与接手维护者。

### 7.3 数据与存储决策

- 内容真源始终是 JSON + Markdown，静态构建直接读；运行时数据默认落 `store.json`，或由项目 `source: "d1"` 走 D1 适配层。
- SQLite（`node:sqlite`）**可以**作为内容类型引擎的第 4 种存储适配器，但不是默认、不替换 JSON；若站点选用，必须自行解决「构建时读得到」。
- 内容类型引擎 = 类型定义 + 存储适配器：单 JSON / 多文件目录（按 `groupKey` 分组写回）/ `store.json.links` / TS 字面量四种，加可选树形视图；新增站点内容类型不再写专用模块。
- `store.json` schema 变更必须向后兼容（新代码能读旧数据）。
- 运行时数据只能有一个写者；前台若需要写运行时数据，应经后台的 store 写接口转发，不直接改文件。

### 7.4 通用能力清单（基线面板之外的必备代码能力）

- 文章：草稿、定时发布、修订回滚、Markdown 源码 + 预览、批量导入；多用户与审计、媒体上传与引用统计。
- 发布到前台（`POST /api/admin/publish`）、自升级通道、概览访客统计与统计排除 IP、代码统计。
- 项目管理：项目是**指向外部目录的指针**，导入只写路径不复制；`locked:true` 项目不可关，最后一个项目不可删；关项目只删指针不删磁盘；写盘后热加载不重启。
- 左上角按部署形态分两路：多项目 / 注册表可写 → 项目下拉；单项目 / 线上不可写 → 图标 + 站点名直达前台。
- 清单机制：项可带 `parent`（挂进父面板做内联 tab，不进侧栏）、`hint` / `hintEn`（说明）、`kind: "dataset"`（通用只读数据集，列定义在服务端 `lib/datasets.mjs`，清单只给 id，默认不启用）。
- 内容类型引擎：绑定已有数据文件的四种存储（单 JSON / 多文件目录 / links / TS 字面量）、可选树形视图（`nodes` / `groups`）、字段表、必填 / 正则 / 唯一 / 日期校验、CSV / JSON 导入合并；`lib/store.mjs` 的 `listLinkHits()` 与 D1 的 `listLinkHits()` 同形，点击统计只读视图对文件源与 D1 都可用。
- 登录体系：首个访问者先到先得建管理员（可选 `SETUP_KEY` 加固）、邮箱必填可作登录标识、`role` 分 admin / editor 且至少保留一位启用的 admin、会话带 `v` 版本号、密码登录按 IP + 用户名限流、`ADMIN_TOKEN` 仅作隐藏应急兼容。
- 邮件：后台自带 SMTP 面板（主机 / 端口 / 加密 / 账号 / 发件人 / 测试），密码加密落盘；仅用于测试邮件与邀请码邮件。

### 7.5 路线图（未做，按优先级）

1. **留言面板通用化**：`lib/store.mjs` 补文件源 `messages`（落 `store.json.messages`，结构对齐 D1 的 id/status/created），面板按数据源自动切换；模板默认不启用。
2. **点击统计作为通用只读视图**：读 `store.json.clicks` 或 D1 `link_hits`，列固定为标识 / 命中 / 最近；不做独立菜单，数据全表不截断。
3. **字段式区块页（`blockPages`）**：把现有的声明式字段编辑抽成通用能力，站点在 `projects.local.json` 声明文件、section 与字段表；模板给空示例。
