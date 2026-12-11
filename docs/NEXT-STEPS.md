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

### 追加：当天 404 的地址不算页面浏览（2026-12-10，随 v0.6.15）

- 事故现象：概览「页面」里还混着 `/item/30-fluted-2-drawer-wide-smart-nightstand-set-of-2-50817.html` 这类地址。HS 现在的商品页是 `/products/<slug>`，`/item/*.html` 是 WordPress 时代的老地址，**线上返回 404**；而 404 页自己带埋点（`src/pages/404.astro`），爬虫扫一条老地址就记一次浏览。12-08 → 12-10 三天 222 次浏览里，37 次落在 404 页上。
- 改法：不再靠路径名单。`lib/visit-filter.mjs` 新增 `visitDayKey` / `deadPathsByDay` / `isDeadPathOn`，把站点自己的 404 明细（D1 `not_found` 的 `path + created_at`）按 UTC+8 的「日」建成索引；`lib/d1store.mjs` 的 `listVisits` 聚合页面时，把「当天这条路径 404 过」的浏览剔掉，同时从页面榜移除。以后换任何老地址都自动覆盖。
- 只比对同一天：昨天 404、今天上线的地址照常计数。两个查询并行；`not_found` 读不到（老项目没这张表）就退回原口径，概览不会打挂。
- 实测（HS 线上数据）：浏览量 222 → 184，12-08 49→38、12-09 172→146、12-10 1→0，`/item/*`、`/lego/*`、`/pages/new-product-launch` 从页面榜消失。
- **未做 1**：JSON 数据源（qingsong）没接同一条规则 —— 它的 `notfounds` 只有 path + 次数 + 最后时间，没有按天明细，只能粗略匹配，且 `/` 这类真页面一旦某天 404 过会误伤，留作独立一步。
- **根因已改（2026-12-10，两站前台）**：404 页不再上报页面浏览，从源头不记，不依赖路径规则。
  - HS：`src/pages/404.astro` 删掉 `/api/track` 那段（`Base.astro` 的保留）；`/api/notfound` 照旧，「系统 → 404」面板数据不变。走 `deploy.yml`：commit + push main → 构建 → 部署 Worker（`pnpm deploy` 只作紧急回滚，本地手动部署会被下一次 CI 覆盖）。
  - qingsong：`BaseLayout.astro` 新增 `track` 开关（默认 true），`404.astro` 传 `track={false}`；push main → Actions → deploy 分支 → 主机 cron。
  - GA / GTM 不受影响：删的是自建埋点，GTM 与「代码统计」的 headCode / statsCode 原样保留，GA 后台照旧记 404 页。
  - 线上验证：两站死链返回的 404 页已无 `/api/track` 调用，正常页照常上报；HS 连打 3 次死链，`visits` 无新行。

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
4. 当前仓库先发布 v0.7.0（2026-12-10 已发，契约草案）；后台评审改动走 v0.7.x；
   **不发 v1.0.0**，从 v0.9 起做正式独立版并公开

**验收**：别人 clone 模板 → 打开后台 → 改内容 → 点击发布 → 自动构建上线，全程不碰源码。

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
  - `deals-banner` 归属原留到第 6 步前定，2026-12-10 用户定为**随 deals 剥离**（站点专有，非通用）；本步未改代码。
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
- [x] 通用能力：后台自己的外观（登录页两种模式，2026-12-09，随 v0.6.10）
  - `<dataDir>/admin-ui.json`（`lib/admin-ui.mjs`）按项目一套；面板 `appearance-login`（外观组，editor 前后端都禁）。
  - 登录页 `center`（居中卡片，默认）/ `split`（左登录框、右一张图，窄屏退回单列）；可配 logo 与右侧图，图片地址只收 http(s)/`/`/`data:image`。
  - 后台图标不再等 `/api/project`、不再抓前台 favicon：`index.html` 内联 SVG + 标签页 data URI，配了 logo 才由服务端注入 `<img src>`。`SITE_LOGO` 不再作用于后台。
  - 清单项支持 `hint` / `hintEn`（面板说明），没写回落到通用 `selectHint`。
- [x] 通用能力：列表按页取数（2026-12-09，随 v0.6.11）
  - 列表接口统一 `offset / limit / q`，服务端先过滤再分页；不带 `limit` 仍回全量形状。
  - 前端一个骨架 `remoteListPager`（内部 `createPagePrefetch`）：评论、留言、点赞、点击、404、跳转、数据集全部只取当前页；行操作改按 slug / path / id 定位。
  - D1 两个重列表落到 SQL：`pageLinkHits`（COUNT + LIMIT/OFFSET + SUM，原 324KB）、`pageNotFounds`（COUNT(DISTINCT path)，原 335KB）。
  - 例外：联盟链接面板是整表批量编辑器，保留全量；要按页编辑需把保存换成单条 PUT。
- [x] 第 6 步：抽通用模板（2026-12-11 用户确认完成）
  - 前置已定：`deals-banner` 随 deals 剥离（2026-12-10 用户定）。空白模板 `examples/minimal-astro/manifest.json` 已删该区块定义，
    `data/promos.json` 已删 `dealsBannerData`；`block-manager` 机制不动。青松线上清单仍保留它，抽仓库时按 `docs/SITE-SPECIFIC.md` 第 4 节处理。
  - 已产出 `CONTRACT.md`（内容 / 运行时数据的字段契约、必需页面、`@theme` 规则、三条硬边界）与 `AGENTS.md`（目录职责、禁改项、app.js 拆分顺序、验证命令）。
    契约阶段按用户 2026-12-10 选择执行：先定契约再抽仓库，两站线上代码与数据未动。
  - 版本口径（2026-12-10 用户定）：当前仓库已发 **v0.7.0**（契约草案）；后台评审要改走 **v0.7.x 小版本**；
    **不发 v1.0.0**，等大致可用后从 **v0.9** 起做正式独立版并公开。
  - 计数勘误：两份通用清单 `enabled:true` 实际是 **17 项**（15 个前台数据面板 + 后台设置 + 邮件设置）；
    v0.7.1 前是 16 项，旧记录写「15 个」是把后台面板排除在外，抽模板时按 17 项核对，别误删。
  - 2026-12-11（随 v0.7.1）：「外观 → 登录页」并进新的「系统 → 后台设置」`system-settings`，同一个面板加了后台语言与后台样式；
    老清单里的 `appearance-login` 仍指向同一面板，站点清单不用改。demo 加了 `previewDir`，后台 `/preview/` 直接看前台构建产物。
  - 2026-12-11：独立仓库 / 脚手架 / 薄页面已落地（私有远端 `taopie1006/intence-template` 已建并推送，本地首提交 `924ee48`）。
    Astro 7 页（首页 / 列表 / 详情 / 页面 / 关于 / 搜索 / 404）、`@theme` 令牌、17 项清单、内容 JSON 在 `src/data/`；
    `bin/intence.mjs` 提供 `init`（复制模板 + 从主仓组装 `_intence/`，可 clone GitHub 模板），`start.mjs` 三步向导生成 `.env` /
    `projects.local.json`。后台新增 `INTENCE_ROOT`（放在 `_intence/` 时自动取站点根）。已验证 `npm run build` 7 页、临时站点 10 个接口 200、
    示例文章可读、向导首次生成配置。
  - 剩余：`examples/minimal-astro/` 仍是旧布局（内容 JSON 在根 `data/`），主仓组装的 `_intence/` 仍带旧站点专有后端能力（清单不启用），
    按 `docs/SITE-SPECIFIC.md` 剥离后端、模板 `src/data/` 迁移收尾、CF Pages 上线路径仍归 v0.9 正式独立版。两站线上未动。
  - 2026-12-11（随 v0.7.2）：登录体系改成面向真实用户。新增 `AUTH_REQUIRED` + 一次性安装密钥建首个管理员
    （`lib/setup.mjs`，24h / 只存哈希 / 用完即删）、一次性邀请码自助注册（`lib/invites.mjs`）、
    TOTP + 恢复码（`lib/totp.mjs`，密钥用 `SESSION_SECRET` 加密）。新接口 `/api/setup`、`/api/login/mfa`、
    `/api/admin/2fa*`、`/api/admin/invites*`、`/api/register`。`ADMIN_TOKEN` 降级为应急兼容，本地免登录不变。
    临时副本 E2E 已跑通安装 → 登录 → 绑定 → 两步登录 → 恢复码 → 邀请注册 editor → 权限隔离；两站线上未动。
  - 2026-12-11：demo 从「数据全空」改成带**最小示例内容**：`data/pages.json` 一页 about、`src/content/articles/hello-intence.md` 一文、
    `data/site.json` 的 NAV / FOOTER_COLUMNS / SOCIALS 与 SITE 基础字段、`taxonomy.json` 一个分类两个标签；
    相关说明（README / projects.json / AGENTS.md）同步，不再写「全空」。只为点选演示，删掉不影响通用能力。
  - 2026-12-11（随 v0.7.3）：按用户反馈改两点 —— ① 首次建号从「一次性安装密钥」改成**先到先得**（非开发人员打开后台填
    用户名 + 邮箱 + 密码即成管理员，建成即关入口；可选 `SETUP_KEY` 加固），邮箱改必填（也可作登录标识）；
    ② 新增「系统 → 邮件设置」`system-smtp` 面板，像 WP 的 SMTP 插件配主机/端口/加密/账号/发件人 + 一键测试，
    管理员发邀请码可勾「同时发邮件」。发信用标准库 `net/tls`（`lib/mailer.mjs`，零 npm 依赖），
    配置存 `data/smtp.json`、密码用 `SESSION_SECRET` 加密（`lib/smtp.mjs`）。新增 `GET|PUT /api/admin/smtp`、
    `POST /api/admin/smtp/test`，邀请接口加 `sendEmail`。DECISIONS 6.1 追加覆盖性补充（此前写「不做 SMTP」，现以此为准）。
    临时副本用假 SMTP 跑通先到先得建号 → 邮箱必填拦截 → 测试邮件 → 邀请邮件含邀请码 → 邀请注册 →
    editor 权限隔离 → SETUP_KEY 加固；本机免登录实例未动，两站线上未动。
  - 2026-12-11（随 v0.7.4）：修复「升级到 0.7.3 后邮件设置 / 后台设置面板消失」。根因是这两个 app 级面板被当普通清单项，
    站点用自定义旧清单（HS 的 `shared/housescenery.manifest.json`）就缺项；升级脚本只换程序文件不换清单，所以看不到。
    改法：`server.mjs` 新增 `APP_LEVEL_PANELS` + `withAppPanels()`，在两处清单出口（首屏注入 + `GET /api/manifest`）强制注入
    `system-settings` / `system-smtp`，缺则补、`enabled:false` 纠正为启用、旧 slug `appearance-login` 就地升级；其余清单内容原样保留。
    **不是给 HS 清单补项**（那是打补丁，换站点仍会丢），是让中心代码兜底。临时副本用 HS 风格旧清单验证通过；tag + Release v0.7.4 已发，两站线上未动（等各自 self-update）。
  - 2026-12-11（随 v0.7.5）：把 app 级基线从「硬编码两项」升级为「整份 demo 清单」。用户口径：demo 清单（`examples/minimal-astro/manifest.json`）就是 Intence 实际拥有的 app 级能力面板，demo 只是查看后台/演示前台的通道，与某站点无关 → 站点清单只能做加法（站点专有面板），不能做减法（删/禁 app 级面板）。`server.mjs` 把 `APP_LEVEL_PANELS` 改成读随版本发布的 demo 清单（`appBaseline()`），`withAppPanels()` 仍统一注入到两处出口：基线 17 项缺则补、禁用纠正、旧 slug 就地升级；站点专有面板与实例级内容类型残渣（`content-tools`/`likes`/`clicks`，不在基线）原样保留。层级澄清：`content-types`（引擎）是 app 级必备，`content-tools`/`likes`/`clicks` 是用它建的站点实例、属抽取遗留，两者不同层。真实 HS 清单起隔离服务验证两出口均 24 项/enabled 21，17 项到位、站点项保留、残渣禁用；接口在 HS 实例均存在（401 非 404）。tag + Release v0.7.5 已发，两站线上未动（等各自 self-update）。
  - 2026-12-11（模板仓 `intence-template` main）：剔除 CF Pages 部署工作流。用户收到 `Deploy to Cloudflare Pages` workflow run 邮件后指出过早——CF Pages 上线路径归 v0.9 正式独立版，当前模板不预置。
    删除 `.github/workflows/deploy.yml`，AGENTS.md / README.md / CONTRACT.md 改为「模板只产出 dist/，部署交给使用者」；提交 `25b802e` 已推送 main，workflow 不再运行。
    同提交修 `.gitignore`：`data/` → `/data/`，此前 `src/data/*.json` 被误伤从未入库，现已补提交（模板内容 JSON 真正进 git）。
  - 2026-12-11（主仓，未发版）：`intence init` 组装 `_intence/` 时剥离站点专有后端能力。新增 `bin/strip-site-specific.mjs`（规则表 + 命中校验 + 括号匹配，失配即抛错、不静默产坏代码），
    由 `bin/intence.mjs` 的 `assembleBackend()` 调用，只改 `_intence/` 副本、主仓源码与两站线上零改动。剥离 deals / tools / products / affiliate-links 的 lib 模块、import、懒创建、路由、渲染函数、菜单分发、constants、i18n 专有文案；
    保留 store 层 links/clicks 与 `renderD1Stats`（通用只读视图，§3.1/§5.1）。组装后逐文件 `node --check`。临时站点实测：17 项通用面板 API 全 200，deals/tools/products/links 四类 GET/PUT/POST 全 404，前台 7 页 build 通过。
  - 2026-12-11（主仓，未发版）：`examples/minimal-astro/` 内容 JSON 迁到契约布局。5 个内容文件（site/taxonomy/pages/promos/code）`git mv` 到 `src/data/`；运行时数据（store/articles/authors/admin-ui）留 `data/`。
    `projects.json` + 本机 `projects.local.json` 的 demo `dataFiles` 改指 `../src/data/*.json`，补 `publishRepoDir: src/data` / `articleRepoDir` / `uploadRepoDir`；manifest `source` 标注、Astro `index.astro` import、README 目录契约与面板计数（17）同步。
    实测后台接口读到 `src/data/` 示例值、demo build 通过、首页产物含示例站点名。
  - 下一步：按 `docs/DECISIONS.md` 第 9 节顺序推进（拆 `public/app.js` 为原生 ESM → 薄模板 → 组装 / 向导 → 上线路径 → 发版），一次一件。主仓本轮改动（剥离 + demo 迁移）未发版，可随下次 v0.7.x 一起发。

---

## 第 7 步：去站点痕迹，做成真正独立的项目（2026-12-11 用户定，尚未开工）

> 背景：第 6 步做完后用户发现仓库里仍到处是青松 / HouseScenery 的字样和讨论过程记录，判断标准只有一条——**跟本项目无关的都该清掉**。
> 本步**一次性列出全部剩余项**，不再临场判断；开工时按 7a → 7b → 7c 顺序，一次一件。

### 7a 文档与样例（只影响文字，不影响运行）

清完后仓库只留：`README.md`、`CONTRACT.md`、`DEPLOY-PER-SITE.md`、`LICENSE`、`CHANGELOG.md`（历史不动）。

- 已删（2026-12-11，用户授权「不是项目独立的都可以清理掉」）：`docs/DATA-AVAILABILITY.md`、`docs/DATA-AVAILABILITY-housescenery.md`、`docs/HOUSESCENERY-CONFIG-DRAFT.md`、`docs/CORE-ROADMAP.md`（已废弃）、`screenshots/deals.png`。
- 待处理：
  - `docs/DECISIONS.md`（9 处站点名）、`docs/NEXT-STEPS.md`（23 处）、`docs/SITE-SPECIFIC.md`（21 处）、`docs/GENERIC-CAPABILITIES.md`（5 处）、`docs/ARTICLE-no-plugin-market.md`：要么删，要么改写成只讲本项目通用能力的版本（**删之前先把口径搬进 `CONTRACT.md`**，别丢决策）。
  - 根目录 `DEVELOPMENT.md`（764 行内部开发指南，含两站对接细节）、`AGENTS.md`（AI 接力说明，含两站 release 路径）。
  - `docs/DEPLOY-PER-SITE.md` 开头两处站点名（目标站点先做 X，再复用给 Y）改成中性表述。
  - 样例侧已顺手改完：`.env.example`（`GITHUB_TOKEN` 说明、`SITE_BRAND_PROJECT` 示例）、`projects.local.json.example`（去掉 deals/tools/products 字段）、`examples/minimal-astro/README.md`。`examples/minimal-astro/README.md` 里指向 `docs/GENERIC-CAPABILITIES.md` 的链接要跟着 7a 的结果处理。
- **注意**：删文档等于删掉接力文档，删前把仍然有效的口径写进 `CONTRACT.md` / `AGENTS.md` 的继任版本。

### 7b 代码层抽象（原 v0.9 内容，做完才允许删模块）

现状：`lib/deals.mjs`、`lib/products.mjs`、`lib/tools.mjs` + `server.mjs` 路由 + `public/app.js` 面板 + `i18n` 文案是按站点写的，通用代码里仍出现这四个名字（另外 `server.mjs` 的 `affiliate` 分支）。

**不能直接删**：青松与 HouseScenery 两个线上站都从本仓发版升级，删了下次升级它们的清单里仍有菜单项、后端却 404（菜单在、点进去空），比整项消失更难查。

要做的是把「站点专有」变成「通用能力」：

1. **TS 字面量写回做成通用存储**：`lib/collections.mjs` 已有 `storage.kind: "text"` + `parse` / `serialize` 的通道（`textAdapter`），但 `lib/contenttypes.mjs` 的 `STORAGE_KINDS` 只放行 `json / dir / links`。把「读 TS 里的 `export const X: T[] = [...]`、只替换数组字面量、保留类型定义与注释」做成内置存储类型（由后台配置项声明文件名与变量名，不靠 JSON 里写函数），联盟产品、工具这类就都能用「建类型」搞定。
2. **类目树视图通用化**：`tools` 的分类树与 `taxonomy` 的类目树是同一种结构，抽成内容类型的一个可选视图（`sections` / 树形字段），不再由 `tools.mjs` 单独实现。
3. **点击统计维持通用只读视图**：已在 `store` 层的 links / clicks 与 `renderD1Stats`，不随剥离走。
4. **多文件目录按组写回**（`products` 的品牌分组）确认 `dirAdapter` + `groupKey` 已覆盖，缺什么补什么。

### 7c 删除与收尾（7b 验收通过后）

- 删 `lib/deals.mjs` / `lib/products.mjs` / `lib/tools.mjs`，以及 `server.mjs` / `public/app.js` / `i18n` / `constants` 里对应分支；`bin/strip-site-specific.mjs` 的规则表随之退役（主仓已经干净，不再需要组装时剥离）。
- `scripts/housescenery/` 四个部署脚本：属于站点运维，不属本项目。删之前确认两站的补丁链已另有落点。
- **两站升级路径必须先定**：要么各冻结一份带这些模块的代码分支，要么两站在各自清单里改成自建内容类型（走 7b 的通用能力）。这一步定了才能删。

### 验收

- 仓库全文检索 `青松|HouseScenery|qingsong|housescenery|managercenter|deals|products|affiliate` 只剩 `CHANGELOG.md` 历史条目与 `scripts/housescenery/`（若 7c 未删）。
- 两个线上站各用 7b 后的通用能力重建那几类面板，点开有数据、能保存；或已切到冻结分支。

