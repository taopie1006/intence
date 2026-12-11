# 站点专有内容清单（供第 6 步抽通用模板时剥离）

> 定稿：2026-12-09，对应 `docs/NEXT-STEPS.md` 第 5 步。本步**只产出清单与标记**：
> 不改业务代码、不删 `lib/` 模块、不动两站线上数据、不发版。
> 第 6 步抽 `intence-template` 时按本文逐项删除即可，不需要再判断哪些是站点专有。

## 0. 总口径

- **通用版基线** = `examples/minimal-astro/manifest.json` 里 `enabled:true` 的 **15 个面板**（见第 3 节），
  `public/manifest.json` 已与它一致：四类菜单 `content-deals` / `content-tools` / `content-affiliate` 已从通用清单移除，**不要加回去**。
- **本仓库现状** = 青松自己的后台 + 通用引擎。四类专用能力（数据层、渲染、路由、文案）**全部保留**，
  两站现有面板继续可用，不因抽通用版先自断。
- 四类专有内容指：**`deals`（优惠活动） / `tools`（工具目录） / `products`（联盟产品） / `affiliate-links`（联盟链接）**。
  通用代码里不出现这些名字（`builtin-types.mjs` 已删），类型由站点自己声明或绑定现有文件；
  引擎只提供「类型定义 + 三种存储适配器」（单 JSON / 多文件目录 / `store.json.links`）。
- **通用保留**：文章、页面、媒体、用户、评论、跳转规则（redirects）、404、内容类型引擎本身、站点信息、分类、标签。
  站点信息 / 分类 / 标签维持现有专用面板与数据层，不纳入内容类型，也不随本清单剥离。

## 1. 四类内容总表

| 内容 | 站点菜单 | 数据文件（青松 / HS） | 后台模块 | `app.js` 渲染函数 | 后台路由 | 前台页面 |
|---|---|---|---|---|---|---|
| deals | `content-deals` | `data/deals.json`（源 `src/data/deals.csv` → `deals.ts`） / `src/data/deals/*.json` | `lib/deals.mjs` | `renderDeals` | `GET/PUT /deals`、`POST /deals/import` | `src/pages/deals.astro`、`DealCard.astro`、`lib/deals-page.ts` |
| tools | `content-tools` | `data/tools.json`（源 `src/data/tools.ts`） / 无 | `lib/tools.mjs` | `renderTools` | `GET/PUT /tools` | `src/components/page-parts/tools-directory.astro`、`ToolCard.astro`、首页精选 tab |
| products | `content-affiliate` 的 `products` tab | `data/products.json`（源 `src/data/products.ts`） / `src/data/products/*.json` | `lib/products.mjs` | `renderProducts` | `GET/PUT /products`、`POST /products/import` | `src/pages/shop/index.astro`、`shop/[slug].astro`、`ProductCard.astro` |
| affiliate-links | `content-affiliate` 的 `affiliate` tab | `data/store.json` 的 `links` 与 `clicks`（点击是运行时数据） / D1 `manual_links` + `link_hits` | `lib/store.mjs`、`lib/d1store.mjs`（链路部分） | `renderLinks`、`renderD1Stats(kind='clicks')` | `GET/PUT /links`、`POST /links/import`、`GET /clicks` | `src/pages/goto/[...slug].ts`、`src/lib/store.ts` |

> 路由列省略前缀 `/api/admin/`；行号基准见下文明细（基于 2026-12-09 工作区）。

## 2. 逐类明细

### 2.1 deals（优惠活动）

- **类型定义**：站点自建类型，字段口径 `id, title, campaign, coupon, link, start_date, end_date, content, image`
  （`docs/NEXT-STEPS.md` 第 4 步）。青松数据目录**没有** `content-types.json`，说明这四类目前是代码层专用能力，
  不是在内容类型引擎里注册的类型；类型定义不写进通用代码。
- **数据文件**：
  - 青松：`data/deals.json`（后台读写），源为 `src/data/deals.csv` → 构建脚本 `scripts/deals-csv2ts.mjs` → `src/data/deals.ts`。
  - HouseScenery：`src/data/deals/*.json` 多文件 + `dealsFieldMap` + `dealsReadOnly:true`（CSV 是源，后台只读）。
- **后台模块**：`lib/deals.mjs`（单 JSON / CSV 文本导入 / `dealsDir` 多文件三种模式；
  `FIELDS` 与 `HEADER` 定义字段映射）。共用 `lib/import.mjs` 的 `parseRows`（通用工具，不随 deals 删）。
- **`app.js` 渲染函数**：`renderDeals`（约 2106 行），含 CSV 粘贴导入、日期筛选、只读提示、修订回滚；
  菜单分发在约 622 行 `case 'content-deals'`，tab 分发在约 1771 行 `def.slug === 'deals'`。
- **server 路由**：`server.mjs` 约 1427–1464 行：`GET /api/admin/deals`（含 `describe()` 只读标志）、
  `PUT /api/admin/deals`、`POST /api/admin/deals/import`；实例懒创建在约 331–344 行 `dealsFor()`；
  发布文件扫描约 442 行、修订快照约 1291 行也有 deals 分支。
- **i18n 文案**：`public/i18n/index.js` 的 `zh` 段约 78–83 行 / `en` 段约 312–316 行
  （`dealId` / `dealCampaign` / `dealCoupon` / `dealStart` / `dealEnd` / `dealsReadOnlyHint` / `dealImportHint` 等）。
- **前台页面**：`src/pages/deals.astro`（列表 + 日历筛选 + 评论）、`src/components/DealCard.astro`、
  `src/lib/deals-page.ts`、`src/pages/index.astro` 的 deals tab；横幅来自 `src/data/promos.ts` 的 `dealsBannerData`（见第 4 节待定项）。

### 2.2 tools（工具目录）

- **类型定义**：站点自建类型，字段口径 `slug, name, category, url, description, tags...`（`NEXT-STEPS.md` 第 4 步）。
  实际数据结构是「固定 TS 样板 + JSON 字面量」：`categoryTree`（分类树）、`featuredSlugs`（首页精选）、`tools`（工具条目）。
- **数据文件**：青松 `data/tools.json`（后台读写），源 `src/data/tools.ts`；HouseScenery 无工具目录。
- **后台模块**：`lib/tools.mjs`（定位并替换 TS 里的 JSON 字面量，样板按模板重生成；
  不读不写首页精选 `featuredTabs`，那部分硬编码在 `index.astro`）。共用 `lib/tsdata.mjs`（通用工具，不随 tools 删）。
- **`app.js` 渲染函数**：`renderTools`（约 2287 行），含分类树编辑、三类链接（官方 / 联盟 / 点评）、`/goto/<slug>/` 短链互转；
  菜单分发约 624 行 `case 'content-tools'`，tab 分发约 1777 行 `def.slug === 'tools'`，
  页面面板约 2738 行有「去工具面板」链接。
- **server 路由**：`server.mjs` 约 1620–1627 行 `GET/PUT /api/admin/tools`；实例懒创建约 356–362 行 `toolsFor()`。
- **i18n 文案**：`zh` 段约 84–94 行 / `en` 段约 319–327 行
  （`toolCats` / `toolIcon` / `toolHref` / `toolHrefType` / `toolAffiliate` / `toolLinks` / `toolSlugRequired` 等）。
- **前台页面**：`src/components/page-parts/tools-directory.astro`（工具目录，由 `StaticPage` 按 frontmatter `component` 渲染）、
  `src/components/ToolCard.astro`、`src/pages/index.astro` 首页精选 tab；数据源 `src/data/tools.ts`。

### 2.3 products（联盟产品）

- **类型定义**：站点自建类型，字段口径 `slug, name, brand, price, affiliate_url, image_url...`（`NEXT-STEPS.md` 第 4 步）。
- **数据文件**：青松 `data/products.json`，源 `src/data/products.ts` 的 `export const PRODUCTS: Product[]`；
  HouseScenery `src/data/products/*.json` 多文件（按品牌 / 联盟计划分文件，2500+ 条，每条带 `_file` 标明来源）。
- **后台模块**：`lib/products.mjs`（单 JSON / TS 数组 / 多文件目录三种模式，按 `_file` 分组写回）；
  `productsDirFor()` 解析配置。共用 `lib/tsdata.mjs` / `lib/import.mjs`（通用工具，不随 products 删）。
- **`app.js` 渲染函数**：`renderProducts`（约 3973 行），含远程分页、CSV/JSON 导入、字段表驱动编辑、修订回滚；
  tab 分发约 1768 / 1776 行 `def.slug === 'products'`。
- **server 路由**：`server.mjs` 约 1636–1677 行：`GET /api/admin/products`（带 `q/page/limit` 分页）、
  `PUT /api/admin/products`、`POST /api/admin/products/import`；实例懒创建约 365–375 行 `productsFor()`；
  发布文件扫描约 444–446 行、修订快照约 1300 行也有 products 分支。
- **i18n 文案**：`zh` 段约 171–176 / 182 行 / `en` 段约 401–405 / 411 行
  （`productSlug` / `productName` / `productBrand` / `productPrice` / `productAffUrl` / `productImage` / `productSaved` 等）。
- **前台页面**：`src/pages/shop/index.astro`（列表 + 筛选）、`src/pages/shop/[slug].astro`（详情）、
  `src/components/ProductCard.astro`；数据源 `src/data/products.ts` / `products.json`。

### 2.4 affiliate-links（联盟链接）

- **类型定义**：站点自建类型，字段 `slug, title, url, note`；**`clicks` 是运行时数据，不随内容迁移**，
  继续留在 `store.json`（青松）或 D1 `link_hits`（HS），通过 slug 关联。
- **数据文件**：青松 `data/store.json` 的 `links`（对象：slug → { title, url, note, clicks, ... }）与 `clicks`；
  HouseScenery D1 `manual_links` + `link_hits`。
- **后台模块**：没有独立 `lib/affiliate-links.mjs`；链路在 `lib/store.mjs`（文件源 `getLinkTable` / `saveLinks` / `importLinks` /
  `listLinkHits` / `bumpClick`）与 `lib/d1store.mjs`（D1 源）里。**这两个模块是通用的 store 层，剥离时只删链接相关方法与路由，
  不要整体删文件**——评论、404、redirects、点赞仍共用它们。
- **`app.js` 渲染函数**：`renderLinks`（约 4214 行，列表 / 导入导出 / 计数）与 `renderD1Stats(box, data, kind='clicks')`
  （约 4589 行，只读点击统计）；tab 分发约 1774 行 `def.slug === 'affiliate'`。
- **server 路由**：`server.mjs` 约 1760–1850 行：`GET /api/admin/links`、`PUT /api/admin/links`、
  `POST /api/admin/links/import`、`GET /api/admin/clicks`；限流计数约 1032–1033 行（`saveLinks` / `importLinks`）。
- **i18n 文案**：`zh` 段约 171 / 209–221 行 / `en` 段约 401 / 433–446 行
  （`linkSlug` / `linkHint` / `clicks` / `hits` / `emptyLinkSlug` / `linkSlugBad` / `linkUrlBad` 等）。
- **前台页面**：`src/pages/goto/[...slug].ts`（302 跳联盟地址，`bumpClick` 记一次点击，查询参数不带到目标）；
  链接表在 `src/lib/store.ts`。

## 3. 站点 manifest 标记与 15 面板反向核对

### 3.1 标记落点

- **HouseScenery 站点清单** `.local/housescenery/manifest.json`（不进 git，主机对应 `shared/housescenery.manifest.json`）：
  已给 `content-deals`、`content-tools`、`content-affiliate` 三个菜单项加 `"siteSpecific": true`；
  `content-affiliate` 下的 `products` 与 `affiliate` 两个 tab 也各加了标记，使四类都有可过滤的落点。
  该菜单里的 `categories` / `tags` / `clicks` tab **不加**——分类 / 标签是通用能力，点击统计是通用只读视图。
- **青松**：`projects.local.json` 里 qingsong 项目**没有** `manifest` 字段，走通用 `public/manifest.json`；
  通用清单已无四类菜单，因此没有可加标记的地方。青松四类的剥离以本文清单为准，
  不为标记而新建站点 manifest（那会改变线上菜单，超出本步边界）。
- **通用清单** `public/manifest.json` 与模板清单 `examples/minimal-astro/manifest.json`：都不加、也不加回四类项。

### 3.2 反向核对：剥离后正好剩 15 个通用面板

`public/manifest.json` 与 `examples/minimal-astro/manifest.json` 的 `enabled:true` 项逐一比对，
两边 slug 完全一致。前台数据面板共 15 个（下表）；加上下表外的后台设置面板
（v0.7.1 起叫 `system-settings`，之前是 `appearance-login`，指同一个面板），
清单 `enabled:true` 实际是 **16 项**（2026-12-10 核对勘误，抽模板时按 16 项核对）：

| 分组 | 面板 |
|---|---|
| 当前项目（2） | `config-site`、`system-users` |
| 内容（6） | `content-pages`、`content-articles`、`content-media`、`content-taxonomy`、`content-comments`、`content-types` |
| 外观（4） | `appearance-style`、`appearance-header`、`appearance-footer`、`appearance-blocks` |
| 系统（3） | `system-redirects`、`system-notfounds`、`system-codes` |

结论：第 6 步抽模板时不需要从通用清单删任何菜单项；只要**不把四类菜单加回去**，
模板天然就是 15 个通用面板的目标状态。`appearance-blocks` 里的 `deals-banner` 已按第 4 节决定剥离。

## 4. 已定：`deals-banner` 区块随 deals 剥离（2026-12-10，用户定）

- **决定**：选②。`deals-banner` 只是青松 `/deals/` 的横幅，不是通用能力；通用模板只留 `sidebar-promos`。
  `block-manager` 机制本身通用，不因这个区块实例而改代码。
- **已改（空白模板）**：`examples/minimal-astro/manifest.json` 的 `appearance-blocks.blocks` 删掉 `deals-banner` 定义；
  `examples/minimal-astro/data/promos.json` 删掉 `dealsBannerData` 字段，只留 `sidebarBlocks`。
- **暂不改（两站线上）**：仓库根 `public/manifest.json` 是青松线上后台当前使用的清单，里面还带这个区块定义；
  青松 `src/pages/deals.astro` 也还在读 `dealsBannerData`。抽 `intence-template` 时以干净的模板清单为准，
  不为剥离先改青松线上配置；若要让青松继续编辑横幅，抽模板时把该定义迁到青松自己的站点清单，
  不要把 deals 菜单或横幅区块加回通用模板。

## 5. 第 6 步剥离操作清单（照单执行；只改了空白模板，两站线上未动）

抽 `intence-template` 时按本文删除/不复制：

1. **通用源码**：删 `lib/deals.mjs`、`lib/tools.mjs`、`lib/products.mjs`；
   从 `server.mjs` 删 `dealsFor` / `toolsFor` / `productsFor` 懒创建、`/deals` `/tools` `/products` 路由、
   发布扫描与修订快照中的对应分支、affiliate 的 links CRUD 路由（`/links` `/links/import` 的 GET/PUT/POST）；
   从 `public/app.js` 删 `renderDeals` / `renderTools` / `renderProducts` / `renderLinks` / `renderD1Stats`（likes/clicks 独立面板是做两站时的遗留，
   不在通用基线内）、菜单与 tab 分发；从 `public/core/constants.js` 编辑器名单删 `content-tools` / `content-affiliate`；
   从 `public/i18n/index.js` 删上述 zh/en 专有文案。
   **`lib/store.mjs` / `lib/d1store.mjs` 的 links/clicks 数据方法保留**（2026-12-11 勘误，覆盖原文"删链接与点击相关方法"）：
   这两个模块是通用 store 层，links/clicks 与 redirects/comments/likes 共用同一份 `store.json` 与 D1 连接；
   删方法会伤到通用能力，且 `getLinkTable` / `listLinkHits` 等是通用只读视图的数据来源。剥离只删**路由与渲染**，数据层方法与通用 `/api/admin/clicks` 路由保留。
   **共用工具 `lib/import.mjs` / `lib/tsdata.mjs` 不删。**
2. **配置**：不复制 `dataFiles.deals/tools/products`、`dealsDir` / `dealsFieldMap` / `dealsReadOnly`、
   `productsDir` / `productsVar` / `productsMainFile`、`toolsFile` 等绑定；`promosFile` 保留（区块机制通用）。
3. **前台模板**：不复制 `src/pages/deals.astro`、`src/components/DealCard.astro`、`src/lib/deals-page.ts`、
   `src/components/page-parts/tools-directory.astro`、`src/components/ToolCard.astro`、
   `src/pages/shop/`、`src/components/ProductCard.astro`、`src/pages/goto/`、`src/lib/store.ts` 里的 goto 逻辑；
   不复制 `data/deals.*` / `tools.*` / `products.*`。
4. **清单**：模板清单以 `examples/minimal-astro/manifest.json` 为准，`deals-banner` 已于第 6 步前置阶段删除；
   不从本仓库根 `public/manifest.json` 复制清单（它仍是青松线上在用的一份，带四个专有名与横幅区），
   青松若要继续编辑横幅，把该区块搬进青松自己的站点清单。
5. **验收**（2026-12-11 更新为 17 项基线，覆盖原"15 个面板"旧口径）：
   模板后台只剩 demo 清单的 **17 项 app 级基线**（第 3.2 节 15 个前台面板 + `system-settings` + `system-smtp`）；
   四类专有的 deals / tools / products / affiliate(links) API 均 404（通用只读 `/api/admin/clicks` 保留）；
   模板 `appearance-blocks` 只有 `sidebar-promos`；青松 / HS 实例不受影响（本仓库能力保留）。
   实现在 `bin/strip-site-specific.mjs`（由 `intence init` 组装 `_intence/` 时调用，只改副本）。
