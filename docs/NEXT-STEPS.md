# 接下来要完成的事

> 写于 2026-12-04。目标：先让后台把本站数据完整管起来、能实际生产；通用化顺其自然，不插件化。
> 用法：新开对话时直接说「按 NEXT-STEPS 第 N 步做」，一次只做一步，做完勾选再下一步。

## 背景与共识（别再讨论这些，已经定了）

1. **不插件化**。优惠 / 工具 / 产品 / 联盟链接本质都是「内容类型」，收敛到一套通用 CRUD，不写独立模块，更不拆插件。
2. **通用版不需要用户服务器自带 Astro 源码**。数据用 JSON，源码放 GitHub，构建在 GitHub Actions 或本机。用户只改内容，不碰源码。
3. **数据分两类**：
   - 内容数据（文章、页面、站点信息、分类、标签、工具、优惠、产品、联盟链接）→ 线上/线下都能管，都是 JSON
   - 运行时数据（404、评论、点赞、跳转点击）→ 只能线上，来自真实访问
4. **静态站铁律**：内容数据改了必须重新构建才能上线。这不是缺陷，是取舍。
5. **顺序**：先把青松站这条链跑通（数据齐全 → 改完能上线），通用版从真实站点里长出来，不凭空设计。

## 当前线上状态（已完成，别重做）

- `current → releases/0.4.2`，`intence@Qingsongb2c` 模板服务 + UDS，OLS 反代正常
- 双写已修（Intence 唯一写者，Astro 走桥接 + mtime 刷新），真实数据写测试通过
- 用户体系已闭环（管理员已创建，`bootstrapRequired:false`）
- 回滚演练通过（0.4.2 → 0.4.1 → 0.4.2 全绿）
- 备份：`shared/backup/`，回滚旧目录 `/var/www/Intence` 保留

## 已完成：访客统计应用层清洗（2026-12-09，不单独发版）

- 概览的「来源 / 页面浏览量」新增统一清洗规则（`lib/visit-filter.mjs`）：维护路径、接口路径、feed、后台与跳转路径不算页面浏览；本站域名 / 登录回调 / IP / localhost 不算来源站点，「其他网站」等量回归「直接访问」。
- **通用能力，不是某站补丁**：站点域名从项目配置 `siteUrl` / `brand.siteUrl` 注入，额外垃圾来源从 `blockedReferrers` 注入；规则代码不出现站点名。JSON 数据源写入时拦截 + 读取时按明细重算；D1 数据源的 `listVisits` 已移入通用 `lib/d1store.mjs`，令牌只读、旧数据不删表，只在读取端重算。两实例同一份代码，已同步重启，线上异常条目即时消失。
- 边界：这是**应用层兜底**，不替代写入端的 bot / IP 过滤；CF Worker 里的 `/api/track` 仍未做路径与本站来源判断，属于独立一步（本地 HS 源码还有未提交改动，未动）。

---

## 第 0 步：两个站点数据剥离，Intence 只留通用代码（2026-12-06 新增，初始步骤）

**背景**：青松与 HouseScenery 都已上线。本地 `projects.local.json` 已按站点分开配置，主机 `shared/projects.local.json` 同样按站点分开。通用版要从这里起步，不能再让 Intence 仓库夹带任何站点数据。

**判断：这个做法是对的**——Intence 是通用后台（代码 + 配置），站点数据归站点自己：

- Intence 仓库只放通用代码、manifest、文档；`data/`、`projects.local.json` 已 gitignore，不进仓库。
- **统一约定（用户 2026-12-06 定）**：以后所有站点的**内容数据一律放仓库 `src/data/`**，符合 Astro 规范，通用模板也只有这一个地方，不在仓库根另建 `data/`、不让人到处找数据。HouseScenery 已是这个结构；青松仓库根的 `data/*.json` 是历史遗留（原本内容在 `src/data/*.ts`，为让主机/后台读到 JSON 才导出到根 `data/`），作为存量例外保留，迁到 `src/data/` 另起一步做。
- **运行时数据不属于仓库**，也不参与构建：青松 `store.json` / `users.json` / 草稿 / 审计 / 上传，HouseScenery D1 的评论/留言/点赞/404/点击，继续放各站点主机自己的数据目录，由 `projects.local.json` 单独指定。这不违反「内容数据放 `src/data/`」的约定。
- Intence 只通过配置**读取/写入**这两个站点的数据，不复制一份到自己仓库：本机读 `projects.local.json`，主机读 `shared/projects.local.json` 的 `dataDir` / `dataFiles` / `articlesDir` / `uploadDir` / `D1` 等映射。
- 运行时数据（青松 `store.json` / `users.json`；HouseScenery D1 的评论/留言/点赞/404/点击）只留在各自站点，不进 Intence 仓库。
- 这里的"从两个网站读数据"是指**本机/主机文件系统路径**，不是去 HTTP 抓网站页面；令牌只从环境变量读，不写配置文件。

**要做（只做剥离和确认，不改业务逻辑）**

1. 本地：确认 `Intence/data/` 下的遗留文件（`categories.json`、`store.json`）已不再被任何配置引用；先归档到 `.local/` 再清掉，之后该目录保持空。
2. 确认 `projects.local.json` 两个项目各自指向正确的数据目录：qingsong 指向 `qingsong-astro/data/`，housescenery 指向 HouseScenery 源码与 D1；`D1` 的 `tokenEnv` 只写环境变量名，不写值。
3. 主机：确认 `shared/projects.local.json` 同样是两个项目各读各的数据，且升级不会覆盖该文件。
4. 验收：切到 qingsong 面板读到青松数据、切到 housescenery 读到 HouseScenery 数据，两边互不串；`git status` 不出现数据文件；`data/` 为空或只留占位文件。

**产出**：Intence 仓库 = 纯通用代码；两个站点的数据各自独立，Intence 只做读取/写入的入口。

---

## 第 1 步：盘点后台 16 个面板，逐项标注数据可达性（只读诊断）

**目的**：把「哪些读得到、哪些读不到、为什么」变成一张确定的表，后面所有工作都基于它。

**要做**
1. 对 `public/manifest.json` 里每个 `enabled:true` 的面板，记录它调用的 API 和需要的配置字段。
2. 对照本机 `projects.local.json` 和线上 `/var/www/Qingsongb2c/Intence/shared/projects.local.json`，逐项标注：
   - ✅ 本机可达 / 线上可达
   - ❌ 缺哪个配置字段 / 文件在主机不存在
3. 实际请求线上每个 API，记录返回状态码和错误信息（用 `curl --unix-socket`）。

**已知会读不到的（待确认）**
- 站点信息 / 页头 / 页脚 / 外观区块 → 缺 `siteFile`、`promosFile`（主机无 site.ts）
- 分类标签 → 缺 `categoriesFile`、`tagsFile`（主机无源码）
- 优惠活动 → 缺 `dealsFile`（主机无 deals.csv）
- 工具目录 → 缺 `toolsFile`（主机无 tools.ts）
- 联盟产品 → 缺 `productsFile`/`productsDir`
- 文章 / 页面 → 有草稿目录，但「已发布」来自 GitHub，主机读不到
- 评论 / 链接 / 跳转 / 404 / 用户 / 媒体 / 内容类型 → 应该可达（都在 data/ 下）

**产出**：一张 `docs/DATA-AVAILABILITY.md` 表格，16 行，每行标注数据源、配置字段、本机/线上状态、修复方向。

---

## 第 2 步：确定「数据放哪」——把源码数据导出为 JSON（关键决策）

**目的**：解决第 1 步暴露的根本问题——数据在 Astro 源码里，主机读不到。

**推荐方案**：在**已有的** `qingsong-astro/data/` 目录里增加这些 JSON（该目录现在只有 `store.json` / `authors.json`），作为后台与构建共用的数据源：

```
data/
  site.json          ← 从 site.ts 导出（SITE / NAV / FOOTER_COLUMNS / SOCIALS / FRIEND_LINKS）
  categories.json    ← 从 categories.ts 导出
  tags.json          ← 从 tags.ts 导出
  deals.json         ← 从 deals.csv 导出
  tools.json         ← 从 tools.ts 导出（CATEGORY_TREE / TOOLS）
  products.json      ← 从 products.ts 导出
  promos.json        ← 从 promos.ts 导出
  store.json         ← 已有
  authors.json       ← 已有
```

**配套改动**
1. Astro 侧：新增一个生成脚本 `scripts/data2json.mjs`，从各 TS import 导出 JSON（一次性 + 后续手动/自动）
2. Astro 侧：组件改为从 JSON 读，或保留 TS import 但加一个「JSON → TS 回写」脚本（`json2data.mjs`），后台改 JSON 后回写 TS 再 build
3. Intence 侧：项目配置增加 `dataFiles` 映射，指向这些 JSON
4. **专用数据层只换数据源、不改面板结构**：`lib/appearance.mjs`（站点信息/页头/页脚）、`lib/taxonomy.mjs`（分类/标签）改为读写对应的 JSON 文件，面板和接口保持不变；否则线上仍然读不到这些数据
5. 部署脚本：`deploy.sh` 增加把 `data/*.json` 同步到主机 `data/` 的步骤

**为什么这样**：后台和 Astro 读同一份 JSON，主机上就有数据了；Astro 源码不用上主机，符合「通用版不需要源码」的共识。

**产出**：JSON 数据文件 + 双向转换脚本 + 部署同步。

### 内容 → GitHub → CI → 主机：本步必须同时打通（2026-12-04 核实）

第 1 步诊断时发现，线上 9 个面板读不到的根因是数据在 Astro 源码里；同时核实了「后台改内容 → 上线」这条链在当前 Intence 上是**断的**：

- 旧后台确实有这条路：`src/pages/api/admin/[...path].ts` 的 `articles/publish` 用 Contents API `commitFiles` 写 `src/content/articles/<slug>.md` → push main 触发 Actions 构建 → 强推 `deploy` 分支 → 主机 cron 每 2 分钟拉到 `html/` / `server/`，旧界面提示原文是「CI 构建后 2–4 分钟生效，本地记得 git pull」。
- Intence 代码里有同一套能力（`lib/github.mjs` 的 `commitFiles`、`lib/articles.mjs` 的 `publish()`），但**主机配置没有启用**：`publishMode: local` 且没有 `github` 配置块，`publish()` 直接抛错；主机 `data/articles/` 只有 1 个 JSON 草稿、0 个 md。结果：后台写的内容只落在主机 `data/`，不进 GitHub、不触发 CI、前台不会变。
- 主机上有可用令牌：`/var/www/susilky/backend/.env` 的 `GITHUB_TOKEN` 验证有效，对 `taopie1006/qingsongb2c` 有 push 权限。**按用户要求直接复用这同一份令牌，统一叫 `GITHUB_TOKEN`，不新建、不另配独立 token**；Intence 主机 `shared/.env` 里只是同名变量引用同一个值，token 只从环境变量读，不写仓库、不写日志。
- 「本地先 pull」的根因是上面这条链：后台直接 commit 远端 main，本地 clone 变 behind，直接 push 会被拒。本地 qingsong 仓库现已配置 `core.hooksPath=.githooks`（并提交了 `.githooks/pre-push`）：push 前自动 fetch 远端分支，落后就拦截并提示 `git pull --rebase origin main`，不会静默覆盖后台已发布内容。当前本地与远端 main 一致（`1df6805`），正常 push 不会被拦。

**不采用「把主机 Intence 改成 `publishMode: github`」这条路**，原因：Intence 的 `read()` 只读草稿和本地文章目录，不像旧后台会从 GitHub 读已发布正文；主机没有源码 checkout；主机 `articlesRepoDir` 还写成了绝对数据路径，提交路径会错（应为 `src/content/articles`）；媒体上传也只写主机 uploads，不会 commit 图片。改配置救不了这些缺口。

**本步选定方向**：后台保持 `publishMode: local`，把内容直接写进主机 `data/` 的 JSON（文章/页面仍写 md）；新增一个**显式的 GitHub 同步动作**（第 3 步做成后台「发布」按钮），把主机 `data/` 里变更的内容文件一次性 commit 到 qingsong 仓库对应路径，走 Contents/Git Data API 的 `commitFiles`（一次 commit 只触发一次 CI）。之后 CI 构建 → `deploy` 分支 → 主机 cron 拉取，链路就通了。

- 同步范围：上表所有 JSON（`site` / `categories` / `tags` / `deals` / `tools` / `products` / `promos`）+ 已发布文章 md、页面 md、上传图片。
- **不同步**：`store.json`（评论 / 联盟链接 / 跳转 / 404）、`users.json`、`revisions`、审计日志。这些是运行时数据，只在主机。
- Astro 构建必须改为从 `data/*.json` 读取，否则 commit 了 JSON 也不影响构建产物；保留 TS import 的话要加 `json2data.mjs` 回写。
- 同步后本地源码仓库会落后远端，照旧先 `git pull` 再 push，这是预期行为，不是故障。

**本步验收**：主机后台改一处内容 → 同步提交 → GitHub main 看到 commit → CI 构建 → 主机 cron 拉取 → 前台看到新内容；且第 1 步中标 ❌ 的 9 个面板全部变成线上可达。

### 2026-12-04 实施状态（已完成）

- **本地**：qingsong 新增 `data/*.json`（site/categories/tags/deals/tools/products/promos/pages）+ `data2json.mjs` / `json2data.mjs`；`pnpm build` 通过。Intence 新增 `dataFiles` 映射，专用数据层按后缀读写 JSON，16 个接口本地全部 200；临时副本验证 9 类数据写入后 JSON 结构不变。
- **线上**：qingsong `bbd0779` 已推送且 CI 成功，主机 cron 已把 8 个 JSON 同步到 `/var/www/Qingsongb2c/data/`（owner `intence:nogroup`）；Intence v0.4.3 已建 Release，`current → releases/0.4.3`，`shared/projects.local.json` 加 `dataFiles`。线上 16 个面板接口全部 200，前台首页 / 优惠 / 工具目录 / 页面 / 后台入口均 200。
- **边界**：发布按钮属第 3 步；本步只打通「JSON 数据在线上可达 + CI 同步 JSON」，主机改内容回写 GitHub 的闭环到第 3 步才完成。

---

## 第 3 步：打通「后台改数据 → 前台生效」的链路

**目的**：让线上改内容后能真正上线，否则后台只是摆设。

**三种方式，按推荐排序**
1. **GitHub Actions（推荐）**：后台提供「发布」按钮 → 触发 workflow → 拉取最新 JSON → build → deploy。用户不碰服务器。
2. **本机 build + deploy**：后台在本机跑，改完本地 build 再 deploy（现有流程，最简单）
3. **主机自构建**：主机装 Node + 源码，后台改完直接 build（要求最高，与共识冲突，不推荐）

**要做**
1. 在 Intence 加一个 `POST /api/admin/publish` 接口：按第 2 步选定方向，把主机 `data/` 里变更的内容文件用 `commitFiles` 一次性提交到 qingsong 仓库（token 从 `GITHUB_TOKEN` 环境变量读，复用 susilky 那份同值令牌），由 push main 触发现有 CI，不重复造构建触发
2. 前端加「发布」按钮，显示提交结果（commit sha / 失败原因）
3. 验证：改一条站点信息 → 发布 → CI 构建 → 主机 cron 拉取 → 前台看到新内容

**产出**：可用的发布链路。

### 2026-12-04 实施状态

- **代码已完成**：Intence v0.4.6 新增 `POST /api/admin/publish`（仅管理员，支持 `dryRun`），用 Git tree/blob sha 比对 `dataFiles` 指定 JSON、已发布文章 md 镜像与上传图片，差异一次 commit 到 qingsong main；CRLF 按 `.gitattributes` 归一化为 LF，图片按二进制处理。`public/app.js` 概览页新增「发布到前台」按钮。
- **文章缺失已修**：线上 `articlesRepoDir` 原先误指向草稿缓存 `data/articles/`，只显示 1 篇；现在 318 篇已发布 md 从 `src/content/articles/` 同步到主机 `data/published-articles/`，后台 `articlesDir` 指向该镜像，草稿继续留在 `data/articles/`。青松 CI 与 `deploy.sh` 会同步这个镜像，避免部署覆盖。
- **发布配置**：主机 `shared/.env` 的 `GITHUB_TOKEN` 与 `/var/www/susilky/backend/.env` 的同名变量同值（复用同一份令牌，不另建独立 token），不写仓库；`shared/projects.local.json` 配 `github.tokenEnv: GITHUB_TOKEN` / `publish` / `uploadRepoDir`。
- **线上验收**：Intence `current → releases/0.4.6`，后台读到 318 篇文章；发布预览扫描 2472 个文件（8 JSON + 318 文章 + 2146 图片）、0 个差异；修改一篇文章后发布得到一次 commit，CI 构建后由主机 cron 拉取。

---

## 第 4 步：把青松专有的四类内容收敛到统一内容类型

**目的**：优惠 / 工具 / 联盟产品 / 联盟链接本质都是「内容类型」，后台复用一套 CRUD 引擎，不再各写一个独立模块；但**菜单仍留在「内容」分组下，不并进「内容类型」面板**（用户 2026-12-04 明确）。

**边界（很重要）**
- 只动这四类：`deals`、`tools`、`products`、`affiliate-links`。
- **不动**站点信息、页头、页脚（`appearance` 面板）——它们是单例配置，不是内容记录。
- **不动**分类、标签（`taxonomy` 面板）——类目和标签已经在里面成对管理，不重复注册。
- **不动**「内容类型」面板的定位：它只管类型定义本身（增 / 改 / 删类型及其字段），不承载 deals/tools/products/affiliate-links 的记录。

**要做**
1. 这四类**不写进通用代码**（用户 2026-12-08 明确）：类型定义由用户在「内容类型」里建，或由站点自己的配置声明，绑到各站已有的数据文件上；通用版只提供引擎与适配器。字段口径参考：
   - `deals`（字段：id, title, campaign, coupon, link, start_date, end_date, content, image）
   - `tools`（字段：slug, name, category, url, description, tags...）
   - `products`（字段：slug, name, brand, price, affiliate_url, image_url...）
   - `affiliate-links`（字段：slug, title, url, note；点击计数单独存）
2. 后台 `manifest.json` 把这四类面板的 `kind` 改成 `content-type`，统一用 `renderContentTypes` 渲染；**四个菜单项仍保留在「内容」分组下，顺序不动**（页面、文章、媒体库、分类、评论、工具、联盟、优惠活动、内容类型）。
3. 删除独立模块 `lib/deals.mjs`、`lib/tools.mjs`、`lib/products.mjs` 及对应路由（数据层可由内容类型引擎接管）。
4. 数据默认**不迁移**：类型直接绑站点现有文件（单 JSON / 多文件目录），后台读写原文件，前台构建不用改；确实要换成默认存储时才迁移。
5. 联盟链接特殊处理：链接记录从 `store.json` 的 `links` 迁到 `affiliate-links` 内容类型；**`clicks` 点击计数是运行时数据，继续留在 `store.json`，不随内容迁移**，通过 slug 关联。

**验收**：后台「内容」分组下仍有 工具 / 联盟 / 优惠活动 独立菜单项，均能增删改查并写回 JSON；「内容类型」面板里只看到自建类型定义，不出现这四类的记录列表。站点信息、分类、标签面板保持原样。

### 实施口径（2026-12-08 定，动手前先看这段）

0. **两层内容，别混**（用户 2026-12-08 明确）：
   - **通用版自带**：页面、文章、媒体库、分类 / 标签、评论、用户 —— 各有专用面板与数据层（`pages.mjs` / `articles.mjs` / `taxonomy.mjs` …），是通用版的一部分，**不迁到内容类型引擎**，也禁止自建类型用这些 slug 顶掉（`content-types.json` 里登记为保留字）。
   - **站点自定义**：优惠活动、工具、联盟产品、联盟链接 —— 用户在「内容类型」里自己建（字段 + 存储绑定），或用站点声明。**通用代码里不出现这些名字**（`builtin-types.mjs` 已删，不许再加回来）。
1. **统一引擎 = 类型定义 + 存储适配器**，不是「全部塞进 `content-types/<slug>.json`」。HouseScenery 的优惠活动走 `dealsDir` 多文件 + `dealsFieldMap`，联盟产品走 `productsDir` 多文件，青松是单 JSON。适配器必须保留三种：单 JSON、多文件目录、`store.json.links`（联盟链接）。
2. 拆成四小步，每次对话只做一步、各自可验证可回退：
   - **4a** 通用引擎 + 三种适配器，老接口路径与返回结构不变（`/deals` `/tools` `/products` `/links` 仍走原模块），前端不动 → 用两站真实数据比对读写结果一致
   - **4b** deals 面板改走通用渲染（保留 CSV 导入 / 只读提示）
   - **4c** tools + products 接入
   - **4d** links 接入（`clicks` 仍留 `store.json`）+ 删 `lib/deals.mjs` / `lib/tools.mjs` / `lib/products.mjs` 与专用渲染
   - **2026-12-09 用户定：4b / 4c / 4d 取消，不做**。原因：4a-2 已把通用 `public/manifest.json` 里 `content-deals` / `content-tools` / `content-affiliate` 菜单移除，"面板改走通用渲染"已无对象；强做只会把站点类型名塞回通用代码。改为下面两条口径：
     - **本仓库保留专用能力**（`lib/deals.mjs` / `tools.mjs` / `products.mjs`、`renderDeals` / `renderTools`、对应路由与 i18n 都留着）：本仓库 = 青松自己的后台 + 通用引擎，两站现有面板继续可用，不因抽通用版先自断。
     - **通用版靠第 6 步抽 `intence-template` 时按清单剥离**：第 5 步产出的 `docs/SITE-SPECIFIC.md` 就是这份清单，模板里默认不含这四类。这样"能力留在本仓库、模板干净、线上不动"三件事同时成立。

### 4a 实施状态（2026-12-08）

- 新增 `lib/adapters.mjs`（单 JSON / 多文件目录 / `store.json.links` 三种读写）、`lib/collections.mjs`（记录引擎：读写、分节补丁、文本导入、校验）、重写 `lib/contenttypes.mjs`（用户类型注册表 + 存储解析 + 记录读写，`/types` `/type-data` 两个接口）。
- 引擎里没有任何站点类型名；类型由用户/站点声明。日期归一化只在声明 `dates` 时生效，多文件目录不强制日期格式（HS 有 `1-Nov-26` 这种写法）。
- 三处按真实数据修正：单 JSON 写回要剥掉 `_file` 等界面临时键；多文件读要按 `dates` 归一化（`2026/11/3` → `2026-11-03`）；链接读取按 `store.mjs` 口径补 `title` 兜底并丢弃无 url 条目。
- 一个必须记住的坑：`saveType` 只在**默认存储**时初始化空记录文件；绑定了站点已有文件的类型，创建时绝不能落盘，否则先写空数组把原数据清空。
- 验收：两站真实数据 13/13 通过（青松 9 优惠 / 2 产品 / 90 工具 / 375 链接；HS 77 优惠 / 2565 产品），写回字节一致，链接写回保留 `clicks` / `comments` / `redirects`。

### 4a-2 内容类型面板补内置类型（2026-12-09 用户定，已完成）

- **内置类型也要显示，但只有文章、页面**：它们是默认内容类型，通常不出现在自定义类型列表里；为了管理汇总，在「内容类型」面板以只读项列出，让用户知道这两类也是内容类型。数据仍由文章 / 页面专用面板管理，这里不放记录编辑，字段表完整后再开放可更改。
- **不属于内容类型，不放这里**：媒体库（资源）、分类 / 标签（分类法）、评论（互动）、用户（账号）。
- **新建不预填**：新建类型不默认塞 `title` 字段；一个类型都没有时显示空态 + 新建按钮，不自动进入新建表单。
- **字段类型只加必要的，不照搬别家清单**（2026-12-09 用户定）：保留现有 `text / textarea / number / checkbox / date / url / list`，本步新增 **`select`** 和 **`image`** 两种类型（`select` 带 `options`，多选用 `multiple: true` 表达，不单开 `multiSelect`）。`number` 用 `integer: true` 表示整数，`date` 用 `withTime: true` 表示带时间，都不单开类型。顺带补一个已知缺口：`list` 后端已支持，但前端字段类型下拉里没有，要加回去。
- **「图片」是独立字段类型 `image`，不是字段上的开关**（2026-12-09 用户最终定，中途反复过）：图片本来就是字段类型之一，和 select 并列出现在类型下拉里；**不要做成「任意字段勾一个图片选项」的开关**。值仍是媒体库路径字符串（`/images/xxx.jpg` 这类），和两站现有数据、现有模板字段的 `media:true` 口径一致。选图复用 `GET /api/admin/media?q=` 浏览 + 上传接口，缩略图预览。不采用别家「`{ id, src, alt, width, height }`」的对象形状——那会让绑定站点数据的 `fieldMap` 全部失效。后端为兼容旧配置仍接受 `media:true` / `image:true` 写法，但界面只暴露 `image` 类型。
- **明确不加**：`multiSelect` / `integer` / `boolean` / `datetime` / `slug` / `json` / `file` / `reference` / `repeater` / `portableText` / `blocks`。理由：前五个都能用「基础类型 + 选项」覆盖；`file` / `reference` / `repeater` / `portableText` / `blocks` 各要一套独立编辑器，等内容真的需要再逐个加，不预先做。
- **字段形状自己定，不抄别家结构**：继续用 `{ key, label, labelEn, type }`，本步补几个真正用得上的选项 —— `required`（必填）、`defaultValue`（新建记录预填）、`placeholder`（输入提示）、`options`（`select` 用）、`rows`（`textarea` 行数）。不使用其他 CMS 的 `slug` / `validation` / `widget` 那套命名，也不做 `minLength` / `pattern` 这类正则校验面板：轻量版靠必填 + 类型本身约束就够了。「类型 → 字段 → 条目」是 WP、Drupal、Strapi 等都有的通用模型，只借鉴思路，代码与结构自己设计。
- **存储不变**：本步只动内容类型定义与渲染，仍走 JSON 适配器；本地 SQLite 适配器按 `docs/DECISIONS.md` 6.2 排在后面，不混进来。
- **通用 fallback 清单已清理**（2026-12-09 完成）：`public/manifest.json` 移除 `content-tools` / `content-affiliate` / `content-deals`，回到 15 个通用面板；站点自定义类型以后在「内容类型」里建。

### 4a-2 实施状态（2026-12-09 完成）

- 「内容类型」固定列出文章、页面两个只读内置类型（可跳到专用面板），后面才是自建类型；媒体库 / 分类 / 标签 / 评论 / 用户不入内。
- 空数据为「还没有内容类型」+ 新建按钮，不自动进入新建表单；新建类型的字段表为空，不预填 `title`。
- 字段类型 9 种：`text / textarea / number / checkbox / date / url / list / select / image`。补回前端漏掉的 `list`；`number` 用 `integer:true`、`date` 用 `withTime:true`、`select` 多选 `multiple:true`。**`image` 是独立字段类型**，值存媒体库路径字符串并带缩略图，选图复用 `GET /api/admin/media?q=` 与 `POST /api/admin/media/upload`；界面不提供「图片开关」，后端兼容旧 `media:true` 写法。
- 字段选项支持 `required / defaultValue / placeholder / options / rows`，只做必填校验，不做正则面板；字段形状仍是 `{ key, label, labelEn, type, ... }`。
- 后端 `lib/contenttypes.mjs` 白名单与序列化同步扩充，保存已有类型时保留 `storage / sections / dates` 绑定；`required` 在写记录时服务端也校验。中英文案已补 `public/i18n/index.js`。
- 临时副本验证：空态、不预填、9 种类型、选项持久化、必填拦截、image 类型选图写回路径字符串、多选数组写回均通过；未动两站线上数据，未发版。
- 已知边界：记录唯一键默认取 `slug` 字段，新建类型若没有该字段，记录区会提示补一个；引擎本身未改。


---

## 第 5 步：标注青松专有内容，供抽通用版时剥离

**目的**：不做业务逻辑改造，只把「哪些是青松专有、通用版不要」写清楚，避免以后抽模板时又纠结。

**明确边界**
- **青松专有（通用版删除）**：`deals`、`tools`、`products`、`affiliate-links` 四类内容类型，以及它们的菜单项、示例数据和前台页面（`deals.astro`、`tools` 目录、`shop`、`/goto` 联盟跳转）。
- **通用保留**：文章、页面、媒体、用户、评论、跳转规则（redirects）、404、内容类型引擎本身、站点信息、分类、标签。
- **不改造**：站点信息、分类、标签维持现有专用面板与数据层，不纳入内容类型。

**要做**
1. 在 `manifest.json` 给这四类加标记（例如 `"siteSpecific": true`），供抽模板时批量过滤。
2. 写一份 `docs/SITE-SPECIFIC.md`：列出专有内容、对应页面/路由/数据，以及剥离时需要删的文件清单。
3. 通用模板里默认 `enabled: false` 或直接不包含这些项。

**验收**：抽通用版时照单删除即可，不需要再判断哪些是专有；青松站不受影响。

---

## 第 6 步：抽通用模板（这时才做通用版）

**前提**：第 1-4 步在青松站跑通，第 5 步的专有清单已确定。

**要做**
1. 建 `intence-template` 仓库：Astro 静态站 + Intence 后台 + JSON 数据 + schema + 一键部署脚本；**内容数据固定放 `src/data/`，仓库根不设数据目录**
2. 提供 `intence init` 脚手架
3. 写 `CONTRACT.md` / `AGENTS.md`：给 AI 看的简明数据契约
4. 发布 v1.0.0

**验收**：别人 clone 模板 → 打开后台 → 改内容 → 点击发布 → 自动构建上线，全程不碰源码。

---

## 第 7 步：后台外观（登录页两模式 + 自带 logo，2026-12-09 用户定，应用层）

> **排期未定**：这是**通用能力**，最终要进第 6 步的模板。是先做它，还是先抽模板，见文末「排期怎么走」。下面写的是方案，不是「现在开工」的指令。

**背景（用户原话）**：登录界面要两种模式 —— HousesScenery admin 那种「左边登录框、右边是图」，和现在的「中间一个框」；logo 默认是 Intence 自带，后台给一个小面板能换登录页 logo、登录页图片。这样进后台左上角直接就位，不必再去抓前台 favicon（现在跨域首字节 1.14s，中间先闪一个紫方块）。邮箱/用户名登录**已经支持**，本步不动。

**配置存哪**：`<dataDir>/admin-ui.json`，按项目一套（项目可在 `projects.local.json` 用 `dataFiles.adminUi` 指过去）。
- 不放 `projects.local.json` 的 `brand`：主机 `shared/` 归 root，`intence` 写不进去。
- 不放 `site.json`：那是前台站点信息，后台外观混进去会污染前台消费方。
- 跟 `appearanceFor()` 一个套路：mtime 缓存、读失败或非法值退回默认，**配置坏掉不能让登录页打不开**。

**字段（最小集）**

```json
{ "loginMode": "center", "logo": "", "loginImage": "", "loginBlurb": "" }
```

- `loginMode`：`center`（默认，现在的居中卡片）| `split`（左框右图）
- `logo`：图片路径或 URL；**空 = 内置 Intence 标记（内联 SVG，零请求）**
- `loginImage`：split 模式右侧图（媒体库路径）
- `loginBlurb`：可选，图片上的说明文字；留空则只显示图

**要做**

1. `lib/admin-ui.mjs`：`read(projectId)` / `save(projectId, patch)`。白名单校验：`loginMode` 只接受两个枚举值；字符串字段 trim + 长度上限；图片只接受站内路径或 `http(s)`，拒绝 `javascript:` / `data:` 之外的伪协议。
2. 服务端：`sessionPayload()` 增加 `adminUi`（登录前就要拿到）；新增 `GET /api/admin/admin-ui`、`PUT /api/admin/admin-ui`（仅 admin，写完清缓存）。
3. **把 `injectBrandCss()` 升级成 `injectBrand()`**（接 v0.6.9 的首屏直出）：
   - 顶栏 `#brand-favicon` 的 `src` 直接写 `adminUi.logo`，没配就写**内联 SVG data URI**；`.brand-mark` 那个紫方块不再当可见兜底。
   - 登录页 `#login-mark` 同样换成 logo 或内联 SVG。
   - split 模式给 `<body>` 打 `data-login-mode="split"`，右侧图用 `<img>`（`fetchpriority` 低、`decoding="async"`）或 `<link rel="preload">` 写进 HTML，浏览器解析 HTML 就开始下，不等 JS。
4. 前端：`.login-overlay[data-mode="split"]` 用 grid 两栏、右栏 `object-fit: cover`；`< 860px` 退回居中、不显示图。切项目时重新应用 `adminUi`（复用 `projectCache` / `applyBrand` 那条线）。
5. 新面板 `appearance-admin`「后台外观 / Backend look」，排在 `appearance-style` 之后：模式单选（两个缩略预览）、logo 选图、右侧图选图、右侧文案。**不新开顶级分组**，它属于「外观」这一块。
6. 三份清单都加这一项：`public/manifest.json`、`examples/minimal-astro/manifest.json`、`.local/housescenery/manifest.json`；HS 主机 `shared/housescenery.manifest.json` 同步改，跑 `apply-housescenery-customizations.sh --check` 确认锚点不 MISS。
7. 中英 i18n 补齐；`public/*.css` 动了必须升 `package.json` version（静态资源按 `?v=` immutable，不升等于没改）。

**验收**

- 两种模式都正常，`< 860px` 居中；没配置时显示内置 Intence 标记，且 **Network 里没有任何图片请求**。
- 配了 logo 后，登录页与后台顶栏首屏就位；顶栏那条链路里**不再出现前台 `favicon.ico` 请求**。
- `admin-ui.json` 写坏（坏 JSON / 非法值 / 不存在的图）不白屏，退回默认。
- 面板改完即时生效（不用重启），写盘后清缓存。

---

## 第 8 步：所有列表默认只取第一页（2026-12-09 用户定，应用层）

**背景**：文章、产品在 v0.6.4 已服务端分页 + 空闲预取，其余列表还是一次拉全量。用户要求「后台所有有列表的都分页，默认只加载第一页」。

**先只读盘点（别猜）**：逐个接口看返回体大小与是否已支持 `offset/limit`。主机实测的重灾区：

| 面板 | 载荷 | 耗时 |
| --- | --- | --- |
| 联盟 → 点击统计 | 324KB | 0.95s |
| 404 记录 | 335KB | 0.98s |
| 前台会员（dataset） | — | 0.76s |
| 点赞 | — | 0.65s |
| 评论 | — | 0.46s |

**统一口径**（跟文章/产品一套，不发明第二套）
- 服务端：`?offset=0&limit=30`，返回 `{ items, total }`；`limit` 上限 100。
- 前端：复用已有 `paginateRemote` / `pagerHtml` / `createPagePrefetch`；首屏只画第一页，空闲再预取后续页。
- 大表（404、联盟点击）额外「列表只回摘要列」：列表不需要完整 UA / referrer / 路径细节，点开详情再取单条（如 `GET /api/admin/notfounds/<id>`），目标首屏 < 40KB。
- dataset（`members`）也走同一套 offset/limit，`lib/datasets.mjs` 的 `list()` 加参数。
- 搜索必须**先服务端过滤再分页**，不能先分页再过滤（否则第二页搜不到东西）。

**注意**

- `content-clicks` 面板保持 disabled：点击数就是「404 跳转」和「联盟链接」两块，已分别在各自面板里。
- 分页状态不进 URL hash（跟 `#<slug>` 路由打架），切面板重置。

**验收**：每个列表面板首屏请求 < 60KB；404 / 联盟点击首屏 < 40KB；翻页、改每页条数、搜索都正常；写入后自动回第一页并清预取缓存。

---

## 第 9 步：`app.js` 按面板拆包（2026-12-09 记录，风险最高，放最后）

**背景**：`public/app.js` 约 290KB 一整包，首屏把 15 个面板的渲染代码全下了。首屏只渲染导航 + 概览，其余面板点开再加载才合理。这是 v0.6.8 就记下的遗留项，用户说的「延迟加载从 1 开始」如果指的是拆包，就做这步。

**为什么放最后**：所有 `render*` 函数互相引用（`esc` / `paginateRemote` / `pagerHtml` / 表单工具），拆错就是全站白屏；而前面两步的收益更直接（少请求、少载荷），先把它们做完再评估是否值得拆。

**做法（真要动时）**
1. 先量：`app.js` 目前首屏下载 + 解析耗时（弱网 3G 模拟），确认瓶颈是体积还是往返。
2. 拆法：`app.js` 只留 boot + 路由 + 导航 + 概览，其余按面板 slug 打成 `panels/<slug>.js`，动态 `import()`。
3. 共享层（`core/` `ui/`）保持同步加载，别让每个包重复打包一份。
4. 静态资源仍按 `?v=<VERSION>` immutable，拆出来的包同样带 version 参数。

---

## 执行纪律

- **一次只做一步**，新开对话说「按 NEXT-STEPS 第 N 步做」
- **先只读诊断再动手**，每步产出先确认再继续
- **青松线上版本只在 main 发布**，改动不直接上线，先在临时副本验证
- **不插件化**：任何方案里出现「插件」二字就停下来重新想
- 每步完成更新本文档的勾选状态和 `docs/DATA-AVAILABILITY.md`
- 备份永远在 `shared/backup/`，回滚旧目录 `/var/www/Intence` 别删

---

## 进度

- [x] 第 0 步：两个站点数据剥离，Intence 只留通用代码（2026-12-08 完成）
  - 归档 `data/categories.json`、`data/store.json` 到 `.local/archived-site-data-20261208/`；`data/` 保持空。
  - `manifests/housescenery.json` 移出仓库到 `.local/housescenery/manifest.json`，本地配置已改指该路径；主机仍从 `shared/housescenery.manifest.json` 重打定制，不受影响。
  - 仓库内新增 `examples/minimal-astro/`（极简 Astro 示例 + 通用数据 + 专用清单），`projects.json` 的 demo 指向它；真实站点只用本机 `projects.local.json` 读取，不进仓库。
- [x] 第 1 步：盘点面板数据可达性 → 产出 `docs/DATA-AVAILABILITY.md`（2026-12-04）
- [x] 第 2 步：源码数据导出为 JSON（2026-12-04，线上 16 面板全 200；发布按钮留第 3 步）
- [x] 第 3 步：打通发布链路（2026-12-04，318 篇文章可见；发布按钮与 CI 闭环已验证）
- [x] 通用能力基线（2026-12-09）：`examples/minimal-astro/` 改为空白内容模板（数据全空、示例文章移除、补 pages/promos/uploads 契约），15 个通用面板本地临时副本逐个 200；新增 `docs/GENERIC-CAPABILITIES.md` 固定通用必备能力、三站对照与功能沉淀优先级。不改任何业务代码、不碰两站数据。
- [x] 第 4 步：青松专有四类内容收敛到统一引擎（2026-12-09 调整收口）
  - 4a 引擎 + 三适配器已完成；4a-2 内容类型面板（内置类型 + 9 种字段）已完成。
  - **4b / 4c / 4d 取消**（2026-12-09 用户定）：通用 manifest 已移除三类面板，改渲染无对象；本仓库保留专用能力，通用版靠第 6 步抽模板时剥离。
- [x] 第 5 步：标注专有内容，定剥离清单（2026-12-09 完成）
  - 产出 `docs/SITE-SPECIFIC.md`：四类专有内容（deals / tools / products / affiliate-links）分别列出类型定义、数据文件、后台 `lib/*.mjs`、`app.js` 渲染函数、server 路由、i18n 文案、前台页面，并附第 6 步剥离操作清单。
  - 站点清单 `.local/housescenery/manifest.json` 给 `content-deals`、`content-tools`、`content-affiliate` 三个菜单及其 `products` / `affiliate` 两个 tab 加 `siteSpecific: true`（覆盖四类）；青松无独立 manifest、走通用清单，通用 `public/manifest.json` 与 `examples/minimal-astro/manifest.json` 均不加回四类。
  - 反向核对：两份通用清单的 `enabled:true` 面板完全一致，正好 15 个（当前项目 2 + 内容 6 + 外观 4 + 系统 3）。
  - 待定项：`appearance-blocks` 里的 `deals-banner` 是通用促销区块还是随 deals 剥离，留到第 6 步抽模板前定；本步未改。
  - 边界：未改业务代码、未删 lib 模块、未动两站线上数据、未发版。
- [x] 通用能力：清单 `kind: "dataset"` 通用只读数据集（2026-12-09，随 v0.6.5）
  - `lib/datasets.mjs` 声明数据集（`id` / `columns` / `list()`，SQL 只在代码里），`lib/d1store.mjs` 暴露 `listDataset`，`GET /api/admin/dataset/<id>` 不支持时返回 `{ items: [], total: 0 }`。
  - `public/app.js` 新增 `renderDataset`（通用只读表格 + id / name 子串搜索 + 列级 `render` 钩子），在 `switch (item.slug)` 之前接管；i18n 中英补齐；清单默认不带，靠站点 `enabled` 打开。
  - HouseScenery「前台会员」从主机 `shared/` 补丁改为 `members` 数据集（含收藏预览读 `/index-data.json`，1 小时缓存）；两个 members 补丁先在 0.6.5 里随 `scripts/housescenery/` 兜底，上线验证后已从仓库与主机 `shared/` 一起退役（主机副本留在 `shared/backup/*.retired-*`）。
  - **修正（2026-12-09 用户指出）**：0.6.5 把「前台会员」做成了和「用户」平级的独立菜单项，方向错了 —— 它本来就该在用户里面。
    清单项新增 `parent`：声明后不进侧栏，改为父面板标题下的内页 tab（第一个 tab 是父面板自己），
    父面板禁用 / 对编辑角色受限时子项跟着不显示。HouseScenery 清单改成 `"parent": "system-users"`，运行副本已同步。
- [x] 通用能力：项目管理（导入 / 关闭项目，2026-12-09，随 v0.6.6）
  - 项目下拉改自绘菜单：切换、每项 `✕` 关闭、底部「导入项目」、面板 `✕` 关闭；`locked: true` 的预览项目不给关闭按钮。
  - 新增 `lib/projects.mjs`：`scanFolder` / `browseFolders` / `loadRegistry` / `addProject` / `removeProject`（纯函数，可单测）；
    扫描把 `data/`（运行时）和 `src/data`、`static/data`（内容 JSON）分开认，内容文件不在 `dataDir` 时写绝对路径。
  - `GET /api/admin/projects/browse|scan`、`POST /api/admin/projects`、`DELETE /api/admin/projects/<id>`（仅 admin）；
    写盘后热加载注册表 + 清该项目缓存，新增不用重启；默认项目被关掉时顺延。
  - 本地 `projects.local.json` 给 `demo` 加 `locked: true`。主机两个实例各只有一个项目且文件归 root，「至少保留一个」与不可写校验都会挡住，这个能力实际只对本地通用版有意义。
  - 随 v0.6.6 发布。
- [x] 通用能力：左上角按部署形态分两路（2026-12-09，随 v0.6.6）
  - 多项目 / 注册表可写（本地开发）：保持项目下拉，能切、能导入、能关。
  - 单项目 / 注册表不可写（线上每个实例只有一个站点）：不显示下拉，直接「图标 + 站点名」，整块点击去前台首页。
  - 判定在服务端 `session.projectSwitcher`，由 `registry.projects.length > 1 || registryWritable()` 自动得出；
    注册表顶层写 `projectSwitcher: true/false` 可显式覆盖。同一份代码两路，不开分支、不加环境变量。
    线上两个实例实测：`shared/` 对 `intence` 不可写、各只有一个项目 → 自动收起下拉，左上角为「图标 + 站点名」。
- [ ] 第 6 步：抽通用模板（**主线目标，未放弃**）
  - `examples/minimal-astro/` 已具备模板本体（15 个通用面板、无专用菜单），第 5 步已以此为基准核对；独立仓库 `intence-template`、`intence init` 脚手架、`CONTRACT.md` / `AGENTS.md`、v1.0.0 发版仍未做。
  - 动手前先定 `docs/SITE-SPECIFIC.md` 第 4 节的 `deals-banner` 归属，再按第 5 节清单剥离。
  - **执行顺序待用户定**：第 7、8 步是通用能力，抽模板时本应已在里面（否则抽完还要回头改两遍）；但它们不是第 6 步的替代品，也不是「跳过第 6 步」。见下方三条路径。
- [ ] 第 7 步：后台外观（登录页 center/split 两模式 + 自带 Intence logo + 可换登录图）—— **待开工**
  - 用户 2026-12-09 晚定：这是应用层，跟第 8 步一起排，不动业务数据。
  - 关键收益：顶栏/登录页图标改由后台自己直给，不再跨域抓前台 favicon；默认图形内联 SVG，首屏零请求。
- [ ] 第 8 步：所有列表默认只取第一页（404 / 联盟点击两个大表额外只回摘要列）—— **待开工**
- [ ] 第 9 步：`app.js` 按面板拆包 —— **待评估**，先做完 7、8 步再量是否需要

### 排期怎么走（用户定，2026-12-09 提出疑问）

第 6 步没被跳过，也没被放弃。争的只是**谁先谁后**，因为第 7、8 步都是通用能力，最终都要进模板：

- **路径 A（推荐）**：先做第 7 步 → 回第 6 步抽模板 → 第 8 步分页并进模板一起做。
  理由：第 7 步是当前真实痛点（每次进后台闪一下），且是**纯新增**（新文件 + 新面板 + 注入逻辑），不动现有结构，风险低；分页要改的列表多、面广，正好在抽模板时一次做对，不必先做一遍再搬一遍。
- **路径 B（严格顺序）**：先抽第 6 步模板 → 7、8 之后再做。
  代价：模板抽完还要补两轮，`app.js` 结构要再动一次，等于返工。
- **路径 C**：7、8 都做完再抽模板。
  代价：第 6 步继续往后推，且中间要额外发两个版本。

**未定之前不要动第 7 步代码**，等用户拍。
