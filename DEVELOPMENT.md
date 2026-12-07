# 营务司 · 开发指南（内部）

这是 Intence 的**内部开发文档**，记录开发过程、具体站点的对接细节、参考代码位置、待办清单。对外文档见 `README.md`。

名称对外只用 **Intence**，「营务司」仅内部称呼。本文件是内部文档，所以沿用「营务司」。

## 接手必读：项目总路线与最终口径（2026-12-03 19:42，优先级最高）

> **本对话到此为止。** 后续新开对话时，只看这一节；历史轮次只作记录，**不得凭旧章节自行推断**。一次对话只做下面一个阶段/一个步骤，做完验收就停，不再顺手往下做。

### 先说清楚：之前那“七步”不是全部后续工作

之前列的七步，只是 **A 阶段：修当前半改代码的收尾**，因为菜单、内容类型、联盟入口被改乱了，不先修到一致状态就没法上线。

它**不包含**：

- 青松（qingsong）真正上线；
- housescenery 项目继续开发。

所以不要把那七步当成“整个项目剩余工作”。总路线是下面 A / B / C 三块。

### 总路线（按这个顺序，不要跳）

#### A 阶段：把当前代码修到可上线状态（2026-12-03 已完成，本阶段即本轮工作）

目标：菜单口径一致、内置项都能打开、CPT 半成品收尾、全程不写真实数据。

A1. **只修清单**
   - 优惠活动、工具必须是独立菜单；
   - 联盟独立菜单；内容类型保留但只做 CPT 通用入口；
   - 不要把优惠活动 / 工具 / 联盟产品 / 联盟链接塞回内容类型；
   - 产品归属有历史口述歧义：先只读核对现有清单，能确认就不问；确认不了只问一句“产品是独立菜单，还是联盟里的联盟产品 tab？”，**不得自行发明或二选一**。

A2. **只修渲染分发**
   - `content-deals` → 优惠活动编辑器；
   - `content-tools` → 工具编辑器；
   - `content-affiliate` → tabs 渲染，显示联盟产品 / 联盟链接；
   - `content-types` → 暂时显示 CPT 占位说明，不做新建类型界面。

A3. **只做 CPT 类型管理界面**
   - 新建类型、改字段、删字段、删类型；
   - 只用已有 `/api/admin/types`；
   - 不做记录表。

A4. **只做 CPT 记录表编辑**
   - 自建类型 records 的增删改；
   - 只用已有 `/api/admin/type-data`；
   - 不改内置项。

A5. **临时副本验证**
   - 不写真实 qingsong / housescenery 数据；
   - 不用生产 D1 做写操作；
   - 验证 A1–A4 闭环、中英文、无页面错误。

A6. **只修文档**
   - 写回最终菜单结构和本轮结果；
   - 不再加功能。

A7. **收尾检查**
   - JS/MJS `node --check`；
   - JSON `JSON.parse`；
   - `git status --short`；
   - 真实数据无测试残留。

A 阶段验收：菜单最终口径一致；优惠活动 / 工具 / 联盟都能打开；CPT 可新增类型和记录；测试只在临时副本完成。

#### B0 阶段：上线前补齐四项（2026-12-03 23:15 用户拍板，下一个对话就做这个）

> 用户原话：这四个「干脆补齐」，补齐后再把后台挂到 qingsong。所以执行顺序是 **B0 → B（上线）**，B0 不验收不进 B。
> 只做这四项，不顺手加功能；每项做完先自检（`node --check` + 浏览器冒烟），再进下一项。

**推荐顺序：B0-1 → B0-3 → B0-2 → B0-4**。1 / 3 / 4 只碰 Intence；2 需要改 qingsong 模板，改前先说明改哪几行。

##### B0-1 媒体库（最优先，写作最先卡在这里）

现状（别重复造）：文章编辑器已经能做图片上传——粘贴 / 选图 / 封面都在前端压缩成 base64，调 `POST /api/admin/articles/upload-local` 落到 `uploadDir`（qingsong = `public/wp-content/uploads/YYYYMM/`），`server.mjs` 已把 `/wp-content/uploads/` 挂成静态资源。**上传链路是通的，缺的是「库」：看不见、搜不到、复用不了、不敢删。**

要做的：

1. `public/manifest.json` 加菜单项 `content-media`（媒体库 / Media，group 内容，`kind: "media"`，`enabled: true`）；`public/app.js` 的 `loadEditor` 加渲染分支。
2. 新增 `lib/media.mjs` 与四个接口（都用 `project` 定位 `uploadDir`）：
   - `GET /api/admin/media?offset&limit&q` — 递归扫 `uploadDir`，返回 `url / name / bytes / mtime`，按 mtime 倒序；**分页在服务端做**（图会上万张），前端沿用 30 / 50 / 100。
   - `GET /api/admin/media/usage?url=` — 扫文章 / 页面 / 产品 / 优惠 / 站点信息的文本字段，返回引用它的条目（slug + 标题），删前必须调。
   - `POST /api/admin/media/upload` — 与 `articles/upload-local` 共用同一个函数（把现有逻辑抽出来，不允许出现两套上传实现）。
   - `DELETE /api/admin/media` — `path.resolve` 后必须仍在 `uploadDir` 内；有引用默认拒绝并列出引用，`force=1` 才删，前端二次确认。
3. 选图器：图片字段（文章封面、页面、产品、优惠、站点 logo）旁加「从媒体库选」，弹窗 = 搜索 + 分页 + 缩略图，选中回填 URL。
4. 中英文案补齐。

不做：alt 单独存字段（qingsong 现在用标题当 alt）、文件夹 / 标签 / 批量重命名、在线裁剪。

验收：上传一张 → 媒体库能看到并搜到 → 某篇文章封面用选图器选中 → 删除被引用图被拒并列出引用 → 解除引用后可删 → 磁盘上确实没了。

##### B0-2 SEO 补齐（先只读核对，别重复实现）

现状：`BaseLayout.astro` 已输出 canonical、`og:*`、Twitter 卡、JSON-LD；`src/pages/sitemap.xml.ts` 已生成 sitemap，`robots.txt` 已指向它；文章编辑器已有 `seoTitle` / `description` / `keywords` / `image`（→ `og:image`）/ `pubDate` / `updatedDate`。**大部分 SEO 是有的，只补缺口。**

要做的：

1. 文章 frontmatter 增 `noindex`（boolean）与 `canonical`（string）：`lib/articles.mjs` 的 `FIELD_ORDER` 加上、编辑器右栏加勾选与输入、保存不丢字段。
2. qingsong `layouts/PostSidebar.astro`、`layouts/PostStandard.astro` 传 `BaseLayout` 时补 `robots` / `canonical` 覆盖 —— **这一项必须改 qingsong 前台**，动手前先说明改哪几行。
3. 核对 `layouts/StaticPage.astro` 是否把 `seoTitle` / `description` 传给 `BaseLayout`；没传就补，页面编辑器暴露这三个字段。
4. 只读核对 `src/pages/*.astro` 现有的 SEO 传参，已有的一律不动。

不做：站点级默认 og 图、自动生成摘要、结构化数据改版。

验收：一篇文章勾 noindex 后构建出的 HTML 是 `noindex,follow`；填 canonical 后 `link rel=canonical` 指向自定义地址；一个静态页面能改 SEO 标题与描述。

##### B0-3 定时发布

现状：有 `draft` 布尔、本地草稿 json、`articles/publish`（github / local 两种模式）、`pubDate` 带时区。没有「到点自动发布」。

要做的（先做稳的，不做进程内定时器——重启就丢）：

1. 口径：`pubDate` 在未来 + `draft: false` = 已预约；文章列表加「已预约」状态徽标。
2. `GET /api/admin/articles/scheduled` — 返回待发布清单，按 `pubDate` 升序。
3. `POST /api/admin/articles/publish-due` — 只推 `pubDate <= now` 的草稿；用 `X-Intence-Cron` 内部 token 校验（token 从 env 读，不硬编码）。
4. 主机侧用 cron 每 5 分钟调这个接口；构建生效仍走现有 `publishMode`。**主机 cron 与构建触发写进 B 阶段步骤，本轮不改 qingsong 逻辑。**

不做：自动保存历史、多人协作、失败重试队列（先记日志，失败手动重试）。

验收：本地临时副本设一个 2 分钟后的时间 → 列表显示「已预约」→ 到点调 `publish-due` → 草稿消失、目标文件出现、列表状态回到已发布。

##### B0-4 多用户 + 修订（最重，放最后；只做能验收的最小闭环）

现状：只有 `ADMIN_PASSWORD` + HMAC cookie，没有用户表、没有版本历史、没有操作日志。

**4a 修订（先做，价值最高、风险最低）**

1. 保存文章 / 页面 / 产品 / 优惠前，把磁盘上的上一版快照到 `dataDir/revisions/<type>/<slug>/<ISO时间>.md|json`，每个 slug 保留最近 20 份（超出删最旧）。
2. `GET /api/admin/revisions?type=&slug=` 列表；`GET .../revision?id=` 取原文；`POST .../restore` 回滚（回滚前也存一份当前版）。
3. 编辑器加「历史」按钮：右侧按时间列出，点开看原文，可「恢复此版本」；diff 用纯行对比，不引第三方库。

**4b 多用户（最小角色模型）**

1. `dataDir/users.json`：`username / scrypt 哈希 / role(admin|editor) / createdAt`；文件不存在时回退 `ADMIN_PASSWORD`，保证现有部署不炸。
2. 登录先查 `users.json`；session payload 带用户名；`GET /api/admin/session` 返回当前用户与角色。
3. 角色口径：**admin 全权；editor 不能进 站点信息 / 外观 / 工具 / 联盟 / 内容类型 / 跳转规则，且不能删媒体。** 不做文章归属隔离（editor 可改所有文章），需要时另开。
4. 用户管理放「系统 → 用户」（新增菜单项），只有 admin 看得见。
5. 操作日志 `dataDir/audit.log`，一行一条 JSON（谁 / 什么时候 / 改了什么），先只记写操作。

不做：OAuth / 双因素 / 找回密码、字段级权限。

验收：改一篇文章 → 历史里出现上一版 → 回滚后内容变回去、且回滚本身也留了记录；新建 editor 账号 → 登录后左侧看不到「站点信息 / 外观 / 工具 / 联盟 / 内容类型 / 跳转规则」，直接访问也返回 403。

> 若为了尽快上线要砍，**只砍 4b（多用户）**，4a（修订）保留。

##### B0 阶段完成状态（2026-12-04，B0-1 → B0-3 → B0-2 → B0-4 全部验收）

四项都做了，**4b 多用户没有砍**。全程只在 `.tmp-b0/` 临时副本验证，没写真实 qingsong store.json / 内容文件，没用生产 D1 凭证。

- **B0-1 媒体库**：`lib/upload.mjs`（上传唯一实现，文章与媒体库共用）、`lib/media.mjs`（递归列表、服务端分页、引用扫描、路径校验删除）；新菜单 `content-media`；四个接口；文章封面 / 页面 / 产品 / 优惠 / 站点 logo-favicon 都能从媒体库选图。
- **B0-3 定时发布**：`lib/articles.mjs` 加 `scheduled()` / `publishDue()`；草稿列表的 `draft` 取 md 里的字段，否则预约草稿会被一律当草稿；列表「已预约」徽标；`X-Intence-Cron` 令牌从 `INTENCE_CRON_TOKEN` 读，未配置时接口返回 503。
- **B0-2 SEO**：文章 `noindex` / `canonical`、页面 `seoTitle` 从 frontmatter 到编辑器到写盘全通；qingsong 前台改了 5 个文件：`src/content.config.ts`（schema）、`src/layouts/BaseLayout.astro`（`canonicalUrl` 覆盖）、`PostSidebar.astro` / `PostStandard.astro`（传 `robots` / `canonicalUrl`）、`StaticPage.astro`（`seoTitle ?? title`）。`src/pages/*.astro` 只读核对，未动。
- **B0-4 修订 + 多用户**：`lib/revisions.mjs`（每 slug 20 份、回滚前留快照）、`lib/users.mjs`（scrypt / admin-editor）、`lib/audit.mjs`（写操作 JSON 行）；历史弹窗带行级 diff；editor 的 API 403 与菜单隐藏两条都做了；用户管理在「系统 → 用户」，只有 admin 可见。

验收记录：
- API：上传→列表→搜索→引用命中→409 拒绝→解除引用→删除落盘；预约清单/令牌 401/到期发布；修订生成→回滚→回滚也留记录；editor 403（站点信息、媒体删除）/ 200（媒体列表）；审计日志有行。
- 浏览器（临时端口 43220，Chrome 无头）：媒体库上传与选图回填；预约徽标中英；SEO 字段写回 md；editor 菜单隐藏、admin 用户管理、历史 diff 与回滚；全部零控制台错误。
- qingsong `pnpm exec astro build` 通过；临时注入字段构建后 HTML 为 `noindex,follow`、自定义 canonical、页面 SEO 标题，随后已还原注入文件。
- 版本：`package.json` 0.3.0，`CHANGELOG.md` 已写；**尚未 commit / push**。qingsong 仓库里原本未提交的 `deals.csv`、`tools.ts` 本轮没碰。

下一步：**B1 上线前冻结**（只做只读核对，不部署、不碰生产 D1）；再 B2 推代码与主机部署。

**B1 冻结核对（2026-12-04，只读，已做）**：B0 四项验收通过；本机 `projects.local.json` 的 qingsong `dataDir` 指向 `D:/Tao/WorkBuddy/qingsong-astro/data`，`publishMode=local`，`uploadDir` 指向项目上传目录；`git ls-files data/store.json` 为空（未进仓库）。主机部署时仍需在主机单独写 `projects.local.json` 指向主机真实路径。qingsong 仓库只有 `content.config.ts` + 4 个布局的 SEO 改动，以及原有的 `deals.csv`、`tools.ts` 改动；`src/content/` 无测试残留。未调用生产 D1、未部署、未提交 / push。

#### B 阶段：青松（qingsong）上线（B0 已验收，可进 B1）

目标：把 Intence 放到主机，让 qingsong 真实可用。

B1. **上线前冻结**
   - B0 四项必须全部验收；
   - 确认 `projects.local.json` 的 qingsong `dataDir` 指向主机上真实 qingsong 数据目录；
   - 确认 qingsong `publishMode` 保持 `local`（保存直接写主机文件，暂不走 GitHub 发布）；
   - 确认 `data/store.json` 这类含评论邮箱/IP 的文件不进 GitHub；
   - 不动生产 D1。

B2. **推代码和主机部署**
   - Intence 代码推 GitHub；
   - 主机 pull 到部署目录；
   - 主机放 `.env`，至少 `ADMIN_PASSWORD`；
   - 按文档用 `start.sh` 或 systemd 常驻；
   - 复用 qingsong `/managercenter/` 路径反代到本机 Intence 服务；
   - 停用旧 qingsong `managercenter` 后台，避免两个后台并存。

B3. **上线只读验收**
   - 登录页可用；
   - 中英切换可用；
   - 每个菜单能打开、无 4xx / 5xx、无页面错误；
   - 只做只读核对；**如需对真实数据做写测试，先单独征求用户同意**；
   - 确认写回路径是主机真实项目目录，不是仓库副本。

B4. **上线后记录**
   - 记录部署路径、启动方式、反代路径、回滚方式；
   - 更新 `DEVELOPMENT.md` 上线状态；
   - 不在上线对话里顺手做 housescenery。

B 阶段验收：浏览器打开正式 `/managercenter/`，qingsong 真实数据只读可见，登录和菜单正常，部署记录写清。

**B 阶段上线状态（2026-12-04，v0.4.2）**

- 部署路径 `/var/www/qingsongb2c/Intence`：`releases/0.4.1` + `current` 符号链接 + `shared/`（`.env`、`projects.local.json`、`backup/`）。旧 `/var/www/Intence` 保留作回滚，不再启用。
- systemd `intence@qingsongb2c`（模板 `intence@.service`）：`User=intence` / `Group=nogroup`、`UMask=0007`、`RuntimeDirectory=intence-qingsongb2c`，监听 UDS `/run/intence-qingsongb2c/backend.sock`；旧 `intence.service` 已 stop + disable。
- OLS vhost `qingsongb2c`：`extprocessor intence-qingsongb2c` 指向 `uds://run/intence-qingsongb2c/backend.sock`，规则 `RewriteRule ^/managercenter(/.*)?$ http://intence-qingsongb2c/managercenter$1 [P,L]`，**未动 `/api/*`**；备份 `/root/intence-deploy-backup/vhconf.conf.bak-20261204-141119`。
- 前台 Astro 的 store 写操作改走 Intence 桥接（`/api/store/ops` + `STORE_SECRET`），Astro 不再写 `store.json`；读侧 mtime 刷新，双写丢数据问题已修。
- 回滚：停 `intence@qingsongb2c`，恢复 vhconf 备份 + `systemctl restart lsws`，必要时重启旧 `intence.service`；Astro 侧去掉 `INTENCE_STORE_SOCKET` 后重启。旧 Astro 后台仍在 4321，代码未删。
- tag `v0.4.1` 已推 GitHub；`v0.4.0` 是回灌主机线上改动的基线版本。

#### C 阶段：housescenery 项目（默认搁置，B 完成后另开对话）

目标：qingsong 稳定上线后，再单独处理 housescenery；**默认不做，不等用户明确同意不碰生产 D1**。

C1. **先确认范围**
   - 先确认最终菜单：评论 / 联盟 / 404 是否仍保留；
   - 确认联盟产品是本地 `products/*.json`，联盟链接是 D1 `manual_links`；
   - 确认是否允许用生产凭证；
   - 没确认前只读代码和本地文件，不切到线上 D1 项目做写操作。

C2. **只读验证 D1**
   - 先说明“查什么、为什么查”，经用户同意后再查；
   - 只读查询表、字段、样例；
   - 不改线上数据。

C3. **写操作验证**
   - 必须再次单独征求用户同意；
   - 先备份 / 限定单条测试记录；
   - 写回后立即回读、还原、确认无残留；
   - 不允许把临时数据留在生产 D1。

C4. **功能收尾**
   - 修 housescenery 清单与最终菜单不一致的地方；
   - 更新文档中“housescenery 状态”；
   - 不做 qingsong 的改动。

C 阶段验收：用户明确授权后才碰生产 D1；所有写操作可回滚；真实数据无测试残留；文档状态更新。

### 后续待办（不排期，别主动做）

- **首页精选工具改成「后台从工具列表手动挑」**：数据通道已就绪（`/api/admin/tools` 的 GET/PUT 已透传 `featuredSlugs` / `categoryTree`，只是后台没有 UI）。届时加选择器 + 排序，写回 `featuredSlugs` / `featuredTabs`，qingsong `index.astro` 读同一份数据。**要动 qingsong，做之前单独开对话。**
- **区块自动发现（扫首页 section）**：用户 2026-12-03 明确说**先不做**，除非以后重新提出。

### 最终口径（不可再猜）

1. **qingsong 先上线**，顺序是 A → **B0（补齐媒体库 / SEO / 定时发布 / 多用户）** → B（上线）→ C，不能先做 housescenery。
2. **优惠活动 / 工具**独立菜单；不要再合并到“内容类型”里。
3. **联盟**独立菜单，只管联盟产品和联盟链接。
4. **内容类型**已经做出来，**保留**，但只作为以后通用阶段的 CPT 入口：新增类型、改字段、删类型、管理记录；不再收纳内置项。
5. “产品”这个词有历史歧义；按 A1 的只读核对规则处理，不自行发明菜单。
6. 不碰生产 D1、不写真实产品文件、不写真实 qingsong 数据；除非对应阶段明确授权。
7. 后续新对话不得凭旧章节自行推断，只按本节工作。

### A 阶段完成状态（2026-12-03 本轮，A1–A7 已验收）

A 阶段已做完。**下一阶段是 B0（上线前补齐四项，见下方「B0 阶段」），B0 验收后才进 B（qingsong 上线）**；B 未开始前不要再改 A 阶段的菜单结构与代码。

> 2026-12-03 晚补充：用户又提了 7 条「后台各处交互不一致」的问题，已单独完成，见「第十六轮：后台一致性改造」。那一轮只动前端交互与工具链接模型，不改变 A 阶段菜单结构；B 阶段仍未开始。

**最终菜单结构（qingsong，`public/manifest.json`）**

```text
当前项目
  概览 / 站点信息
内容
  文章 → 页面 → 内容类型[CPT] → 优惠活动[CSV] → 工具[JSON] → 联盟[多 Tab] → 分类[多 Tab] → 评论
    ├ 联盟：联盟产品 / 联盟链接
    └ 分类：类目 / 标签
外观
  页头 / 页脚 / 区块
系统
  跳转规则 / 404 记录
```

- 优惠活动、工具、联盟都是**独立菜单**；内容类型**只有自建类型**，无内置 tab。
- 产品归属按只读核对确认：联盟产品是「联盟」菜单里的一个 tab（qingsong 单 TS 文件 `products.ts` 两条，housescenery 多 JSON 目录两条路径共用该 tab）。
- housescenery 菜单不变：评论 / 联盟（两 tab）/ 404；D1 仍搁置。

**本轮改动（不写真实数据、不用生产 D1）**

- A1 `public/manifest.json`：新增独立 `content-deals`、`content-tools`；`content-types` 去掉 deals/tools tab，改 `kind: "cpt"`、指向 `/api/admin/types`；联盟已独立，未改。
- A2 `public/app.js`：`loadEditor` 分发改为 `content-deals`→优惠活动、`content-tools`→工具、`content-affiliate`→多 tab、`content-types`→CPT；旧 tab 渲染器改名为 `renderTabs`，补 `tools` 分支。
- A3/A4 `public/app.js`：CPT 界面落地——类型列表 / 新建类型 / 改字段（key、中英文名、类型）/ 删字段 / 删类型；选中类型的记录表支持加行、按字段类型编辑、删行、保存；只用已有 `/api/admin/types`、`/api/admin/type-data`。新增少量中英文案与 `style.css` 表单样式。
- A5 临时副本验证（已销毁副本）：API 17 项全过（四菜单独立、三类接口可读、类型增改删、记录写入回读、重复 slug 拦截、文件写在临时 dataDir）；Playwright 17 项全过（四菜单打开、联盟两 tab 数据、CPT 新建/写记录/删除/英文文案无残留、零控制台错误）。真实项目文件与生产 D1 未写。
- A6 本节写回结果；A7 收尾检查见下方。

已完成、保留：`lib/contenttypes.mjs` 数据层、`server.mjs` 两个 CPT 接口、`public/md.js` 等，均未改动。

### 第十轮界面改造：作者 / 详情编辑 / 外观（2026-12-03）

用户列 10 条，逐条核对后完成 9 项（第 7 项评论按用户要求保持现状）：

1. **作者管理** ✅：仿 susilky `src/data/authors.json`，新建 `lib/authors.mjs` + `/api/admin/authors`，数据在 `dataDir/authors.json`（默认 `taogor` / 涛哥）。新增「作者管理」菜单，增删改作者；文章编辑器作者从 input 改成下拉，历史名不在表里会自动补进选项。文章 frontmatter 仍存展示名（不存 slug），和 susilky 一致。
2. **页面编辑器 + HTML 预览** ✅：页面改成文章那种「左侧正文 + 右侧字段」布局，保存按钮移到顶部。`public/md.js` 放行安全的原始 HTML 块（table/video/a/div 等），`<script>/<style>` 等执行类标签不渲染——之前预览里 HTML 显示成标签文本的问题已修。
3. **内容类型菜单** ✅：移到内容组最后（`public/manifest.json`）。
4. **工具** ✅：从 11 列宽表格改成列表 + 点击名称进详情编辑。`affiliateSlug` 查清并保留：它是老站首页精选的转化位字段——有值时首页点击优先跳 `/goto/<slug>/`，不是"填了就上首页"；界面加了说明。
5. **联盟产品 / 链接** ✅：都从宽表格改成列表 + 详情编辑（截图里简介被挤的问题不再存在）。保留导入/导出/复制/分页等增强功能。
6. **分类 / 标签** ✅：点击名称进详情编辑；类目的树形层级、↑↓、加子项保留在列表里。
7. **评论** ✅（保持）：用户认可老后台评论管理界面，不做单独详情编辑；此前补的来源筛选/分页/标题映射/头像/角标保留。
8. **页头 / 页脚** ✅：改为点击名称进详情编辑；页头保留自由添加顶级项/子菜单/排序，页脚从"每行文字|链接"文本框改成结构化栏目 + 链接条目 + 社交按钮，可自由增删。
9. **区块** ✅：list 型区块从宽表格改成列表 + 详情编辑，支持 ↑↓ 排序。
10. **跳转** ✅：回到老后台习惯——顶部 from/to/code 快速添加、列表只读显示命中数、点击进详情编辑改、删除。

**未做，需单独确认**：首页 section 编辑。qingsong 首页 `featuredTabs` 现在写在 `src/pages/index.astro` 源码里，要做后台编辑必须改前台源码把这份配置迁到数据文件——按"Intence 不擅自改前台源码"的边界，这轮没动。`affiliateSlug` 字段已保留并说明，等用户确认要做首页 section 编辑时再迁配置。

验证：临时副本 + 43213 端口，作者数据层增删改通过、Playwright 24 项冒烟全过（14 个菜单全打开、作者下拉、工具/产品/类目/页头详情编辑、中英切换、零控制台错误）；真实 qingsong 无 `authors.json`，未写真实数据。临时副本保留在 `.tmp-parity/`（用户此前拒绝删除，未动）。

### A 阶段补充：老后台四块增强功能对齐（2026-12-03）

用户指出「评论、联盟链接、404、跳转的老后台增强功能没搬全」。核对后补齐，均只改 `public/app.js` + `public/style.css`，不动数据结构、不写真实数据：

- **评论**：状态筛选之外补来源筛选（文章评论 / 留言页）、分页 20 条、文章标题映射（`page_title` 或 `/api/admin/articles` 的 title）、文字头像、页面链接、菜单待审核角标。
- **联盟链接**：搜索补 note、分页 20 条、复制路径/完整链接、导出 JSON/CSV、批量导入面板（粘贴 + 文件，CSV/JSON）、标题自动生成 slug、保存前校验 slug 格式/重名/URL 前缀；改 slug 时删除旧 key，避免多出一条。
- **404**：分页 30 条、路径可点开、转为重定向（写 redirect + 删 404）、清理 180 天前先统计条数再确认。
- **跳转**：分页 40 条、刷新按钮、即时生效提示；保留 `_orig` 改名逻辑。
- 新增少量中英文案与分页/头像/导入框样式；`node --check` 通过。
- 验证：临时副本（25 条测试评论 + 真实链接/404/跳转副本）+ 43212 端口，Playwright 24 项全过，零控制台错误，英文无中文界面文案残留。测试脚本与测试评论只在临时副本里。
- **数据口径（别再误读）**：Intence 不导入数据。qingsong 上线后 `dataDir` 指向主机真实项目目录，直接读写那份 `store.json`；本机副本 `comments` 目前 0 条，界面空是数据空，不是功能没接。housescenery 的 D1 评论仍是骨架、按约定搁置，未用生产凭证验证。

### 新开对话建议模板

> 只执行 `DEVELOPMENT.md`「接手必读：项目总路线」里的 **B0-1 / B0-2 / B0-3 / B0-4 / B1 / B2 / B3 / B4 / C1 / C2 / C3 / C4 中的某一项**（A1–A7 已完成，不用再做）。做完这一项就停，不要执行下一项，不要顺手改其他东西。先只读核对当前状态，再按该项验收。

## 一句话

一个本地/自托管的网页后台，浏览器打开，填表改内容，点保存直接写回项目文件。不接入数据库（除非站点本身用数据库），不部署到公网 CDN，不照搬 CMS 的多级结构。

## 定位与边界

> **优先级：先把 qingsong 按信息架构完整跑通，再谈第二个站。** 早期写的是“不为了通用提前做创建内容类型 / 创建区块这类配置界面”，但**内容类型现在已经做出来了，按最终口径保留**；只是它不再承载优惠活动 / 工具 / 联盟产品 / 联盟链接。工具结构上保持零站点知识。
>
> **顺序纪律（2026-12-03 纠偏）**：第八轮在 qingsong 的「分类」「外观」都没做的情况下先接了 housescenery D1，属于越级。D1 代码保留但**搁置**，后续开工一律先清 qingsong 的待办。

| 站 | 前台 | 后台 | 范围 |
|---|---|---|---|
| qingsong | 自有主机（国内访问需要） | 主机，复用 `/managercenter/` 路径 | 信息架构已逐项接通，可上线；部署由站点自己 push / 构建负责 |
| housescenery | Cloudflare Worker（不搬回主机） | 同一台主机，数据源走 Cloudflare 接口 | 第八轮已接 D1 骨架，**搁置**，等 qingsong 完成后再碰 |
| susilky | CF Worker + 商店 | 已有完整后台 | **不并入**，只做参考 |

- 三个站的**差异靠清单补**，共用同一份工具代码。
- qingsong 现有 `managercenter` 后台**停用**，功能全部搬进 Intence。
- susilky 不迁移：其商店逻辑与系统不共用，工作量不划算。只借用能用的代码与界面思路。

## 一个工具，多个项目

Intence 不塞进任何站点项目里，独立运行。顶栏下拉切换"当前项目"，切到哪个项目，就读写那个项目的数据（通常是本地数据文件，站点本身用数据库的走接口）——**一个代码管多个站**。

- 项目注册表：`projects.json`（进仓库的示例）+ `projects.local.json`（本机真实路径，不进仓库，优先）。
- 每个项目配 `id` / `name` / `dataDir`（该项目的 store.json 所在目录）/ 可选 `manifest`（项目自己的清单）。`enabled:false` 的项目菜单里不显示。
- 数据层 `lib/store.mjs` 是工厂模式，每个项目一个实例，互不串数据；`source: "d1"` 的项目换成 `lib/d1store.mjs`（见第八轮）。
- 加新项目：在注册表里加一项即可，不用改代码。

**职责边界**：Intence 只管把数据写回项目目录，**不碰部署**。写好之后各项目自己 push / 构建 / 部署（qingsong 走 GitHub → 主机定时 pull → 自动构建）。注意 qingsong 的 `data/store.json` 含评论邮箱 IP，本来就不进 git、不走 GitHub 部署；Intence 写的是主机本地数据，跟代码部署是两条路。

## 信息架构（历史记录，已被顶部「接手必读」覆盖）

```text
当前项目
  概览              ← 回欢迎页
  站点信息          ← 站名 / 作者 / 网址 / logo 等

内容
  文章        [MD]   文章信息 + 正文；字段含分类 / 标签 / 日期 / 状态（draft）
  页面        [MD]
  内容类型    [多 Tab]  自定义内容类型入口（优惠活动 / 联盟应归到这里）
  工具        [JSON]  原「工具目录」
  分类        [多 Tab]  统一入口：类目（树形）+ 标签（平铺），两个 tab
    ├ 类目    ← 原「分类 [JSON 树]」
    └ 标签    ← 原「标签 [JSON]」，不再单独占一个菜单项
  评论        [JSON]

外观
  页头        [JSON 树]
  页脚        [JSON]
  区块        [区块管理器]  站点所有区块都在这里，按站点需求定

系统
  跳转规则    [JSON]  重定向 / 跳转
  404 记录    [只读]
```

约定：

- **分类**是统称（taxonomy），下面两种：**类目**（category，树形）和**标签**（tag，平铺）。**只有一个「分类」菜单项，进去两个 tab：类目 / 标签**；标签不作为独立菜单项。以后加品牌、系列也是加 tab。（当前尚未接通，见待办。）
- **内容类型**：历史段原文为“优惠活动和联盟先放进去，第一版不做创建界面”。此说法**已作废**；最终以顶部「接手必读」为准：内容类型保留为通用 CPT 入口，支持新建类型；优惠活动 / 工具 / 联盟按最终口径不作为它的内置 tab。
- **区块**不是固定的一两个。外观下的「区块」是站点的区块管理器，所有区块都在这里管，具体有哪些区块按站点需求由清单决定。侧栏推广、活动横幅只是 qingsong 当前的两个例子。（当前尚未接通，见待办。）
- 取消原「设置」分组和「文章默认值」独立项。默认值在文章编辑里处理。
- slug 一律短横线：`config-site`、`data-deals`、`block-header`。菜单只显示名称 + 类型标签，slug 只在详情页显示，用于定位和直达链接。

## 技术约定

- Node 24 + 普通 HTML / CSS / JS，本地服务只绑 `127.0.0.1`。
- 不引入框架、不引入自有数据库。长正文用 MD，其余一切用 JSON，config 也用 JSON。站点本身已有数据库时（housescenery 的 D1）走接口读写，不等于 Intence 自带数据库。
- 数据源做成可切换：`file`（qingsong，默认）/ `d1`（housescenery，走 Cloudflare D1 REST API）。换数据源只改项目注册表里的 `source`，不重写后台。
- MD 编辑器 = **源码 + 预览**，不做所见即所得，避免表格 / `|` 换行 / CTA 链接被改坏。
- 界面：现代、清晰；三组菜单用浅灰小标题、不折叠；中英切换只影响后台界面语言，与站点语言无关。

## 部署

- 代码推 GitHub，主机 pull；本地不必常驻服务。
- qingsong 复用现有 `/managercenter/` 路径，不新开子域名。
- 公网访问要加登录：一个密码存环境变量，输一次 cookie 记住，不做用户系统。
- qingsong 的 `data/store.json` 含评论邮箱与 IP，**不进 GitHub 仓库**。主机 pull 的是工具代码，数据文件本来就在主机项目目录里。

## 当前状态（2026-12-03）

老后台能搬的部分已搬进 Intence，独立跑起来，浏览器里能增删改、保存写回文件。第九轮按信息架构补齐 qingsong 的分类、外观、站点信息、页面、内容类型入口；A 阶段（2026-12-03）把菜单口径和 CPT 入口收尾，状态见下表。qingsong 已具备上线条件（等 B 阶段），housescenery D1 保持搁置。

- `server.mjs`：静态服务 + 登录（密码 cookie）+ `/api/admin/*` 接口，逻辑搬自老后台 `[...path].ts`。
- `lib/store.mjs`：数据层，从 `store.ts` 逐行搬成 JS，数据格式完全一致；另有 D1 适配层（见第八轮）。
- `public/`：清单驱动的菜单 + 各已接通类型的编辑界面，中英切换。
- `data/store.json`：**本地副本**，从 qingsong 复制，不进仓库。
- **多项目**：项目注册表 + 顶栏切换，每项目独立数据层。`projects.local.json` 指向真实项目目录（不进仓库）。
- **D1 数据源**：housescenery 已接骨架（评论 / 联盟 / 404），搁置中；见第八轮。

界面默认中文；中英文案已全部走 I18N，key 一一对应，切换后无中文残留。

### 信息架构逐项状态（对照上面那张架构图）

| 架构项 | 状态 | 说明 |
|---|---|---|
| 概览 | ✅ | 欢迎页 |
| 站点信息 | ✅ | `src/data/site.ts · SITE`，站名 / 作者 / 网址 / 标语 / Logo 等 |
| 文章 [MD] | ✅ | 源码+预览、草稿/发布、图片上传、导入 MD |
| 页面 [MD] | ✅ | `src/content/pages/*.md`，源码+预览，本地模式保存即生效 |
| 内容类型 [CPT] | ✅ | A 阶段完成：自建类型增删改、字段编辑、记录表增删改，只用 `/api/admin/types` 与 `/api/admin/type-data` |
| 优惠活动 [CSV] | ✅ | 独立菜单，`content-deals` → `/api/admin/deals` |
| 工具 [JSON] | ✅ | 独立菜单，`content-tools` → `/api/admin/tools` |
| 联盟 [多 Tab] | ✅ | 独立菜单，两个 tab：联盟产品 / 联盟链接；链接支持复制路径/链接、JSON/CSV 导出、文件导入、标题生成 slug、分页 20 条、格式与重名校验 |
| 分类 [多 Tab] | ✅ | 一个菜单两个 tab：类目树（categories.ts）+ 标签（tags.ts），文章点选同步 |
| 评论 [JSON] | ✅ | 状态筛选 + 来源筛选（文章/留言页）、分页 20 条、文章标题映射、文字头像、待审核角标、通过/标垃圾/回复/删除 |
| 页头 / 页脚 | ✅ | `site.ts · NAV` 树形编辑；`FOOTER_COLUMNS / SOCIALS` |
| 区块 [区块管理器] | ✅ | 按清单定义管理 `promos.ts` 的侧栏推广、活动横幅，不另造菜单 |
| 跳转规则 | ✅ | 增删改、命中次数、分页 40 条、改名先删旧规则（仅文件数据源） |
| 404 记录 | ✅ | 按次数排序、分页 30 条、转为重定向、删除、清理 180 天前（清理前报条数） |

qingsong 侧按信息架构逐项已全部接通；housescenery 仍只开放 D1 里的评论 / 联盟 / 404，按约定搁置。

## 本地测试

```bash
cd Intence
node server.mjs                 # 默认 127.0.0.1:43210，无密码
# 浏览器打开 http://127.0.0.1:43210
```

数据读写的是 `data/store.json` 副本，**不碰 qingsong 真实数据**。改完想看效果：浏览器里操作 → 保存 → 刷新页面确认。

带登录测试：

```bash
ADMIN_PASSWORD=your-password node server.mjs
# 打开后先出现登录页，输你设的密码进入
```

想让 qingsong 项目真正用起来：复制 `projects.local.json.example` 为 `projects.local.json`，把 qingsong 的 `dataDir` 改成 qingsong 项目的 `data` 目录（示例里已填好本机路径），重启即可。顶栏下拉会列出注册表里的项目，切到哪个就读写哪个的数据。**写真实数据含访客邮箱，确认好再切。**

housescenery 项目是 `source: "d1"`：切到它会直接读写**线上 D1**，需要先设置 `d1.tokenEnv` 指定的环境变量（默认 `CLOUDFLARE_API_TOKEN`）。本地不看线上数据时不要切这个项目；要测 D1 逻辑就按第八轮的方式用本地假接口。

## 主机部署

1. 代码推 GitHub；主机 `git pull` 到部署目录（如 `/var/www/Intence`）。
2. 主机上放 `.env`（不进仓库），至少设 `ADMIN_PASSWORD`。数据目录由 `projects.local.json` 里各项目的 `dataDir` 指定（`DATA_DIR` 已废弃，别再配）。
3. 启动：`bash start.sh`，或用 systemd 常驻：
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
4. 后台入口默认 `/admin/`。`.env` 里 `BASE_PATH=/admin`（可改成自己的 slug；`BASE_PATH=` 留空表示根路径，只用于本地开发）。在 OLS/Nginx 把**同一路径**反代到 `127.0.0.1:43210`，例如 `RewriteRule ^/admin(/.*)?$ http://intence-node/admin$1 [P,L]`，且规则要放在 `/admin` 的 403 拒绝规则之前。`HOST` 保持 `127.0.0.1`，不新开子域名。改入口必须同时改 `.env` 与反代规则并重启服务，后台内不提供在线改路径（改了反代不会跟着变）。
5. pull 只更新工具代码，`data/store.json` 是主机本地文件，不会被覆盖。

## 下一步（历史记录，已被顶部「项目总路线」覆盖）

已完成：

1. ~~主机可跑：登录、启动脚本、数据源适配层~~ ✅
2. ~~按新架构重写清单（只是菜单骨架，别当成全接通）~~ ✅
3. ~~接通评论、联盟、跳转、404~~ ✅
4. ~~一个工具多个项目：项目注册表 + 顶栏切换~~ ✅
5. ~~打通 qingsong 真实数据~~ ✅
6. ~~接通文章（MD 源码+预览，草稿/发布）~~ ✅
7. ~~文章编辑器图片上传 + 导入 MD~~ ✅
8. ~~接通优惠活动（直接读写 deals.csv）~~ ✅
9. ~~接通精选工具（工具目录 tools.ts）~~ ✅
10. ~~英文文案补全（硬编码中文全部改走 I18N）~~ ✅
11. ~~housescenery 接 D1 骨架（评论 / 联盟 / 404，本地闭环已验证）~~ ✅ 但搁置，见下

已完成（第九轮，严格按 qingsong 优先顺序）：

12. ~~分类页：类目树 + 标签两个 tab，写回 categories.ts / tags.ts~~ ✅
13. ~~外观分组：页头、页脚、区块管理器~~ ✅
14. ~~站点信息（`config-site`）~~ ✅
15. ~~页面 [MD]~~ ✅
16. ~~内容类型多 Tab 入口：优惠活动、联盟归位~~ ✅（历史决定，已作废；最终以顶部「项目总路线」为准）
17. ~~README 同步~~ ✅

待办：

18. ~~housescenery D1 生产验证与继续开发~~ —— 已并入顶部总路线 C 阶段，默认搁置。
19. ~~上线时：Intence 代码推 GitHub、主机 pull + `ADMIN_PASSWORD`；qingsong 侧 `publishMode` 保持 `local`~~ —— 已并入顶部总路线 B 阶段。
20. ~~内容类型入口要加第三个 tab 时，`renderContentTypes` 补分支~~ —— 历史限制，已作废；最终内容类型只做 CPT 通用入口，按顶部总路线 A3 / A4 做。

## 第九轮：qingsong 后台按信息架构收尾（分类 → 外观 → 站点信息 → 页面 → 内容类型）

严格按开发指南的 qingsong 待办顺序做完，没碰 housescenery D1。

### 分类（一个菜单两个 tab）

- `lib/tsdata.mjs`：通用 TS 数据字面量读写（定位 const、跳过字符串/注释、TS key/尾逗号转 JSON、原子写）。只替换数据段，interface / 导出函数 / 注释不动。
- `lib/taxonomy.mjs`：读写 `src/data/categories.ts · TREE` 和 `src/data/tags.ts · TAGS`；path / parent 仍由 qingsong 的 flatten 派生，不在后台编辑。标签行沿用 `{ name: "…", slug: "…", count: N }` 单行格式，保证 `articles.mjs` 发布时新增标签的正则还能用。
- `/api/admin/taxonomy` GET/PUT；`/api/taxonomy` 改为优先直接读源，不再依赖 `data/categories.json` 副本（写回时仍同步副本）。校验 slug / 名称唯一、类目标识（slug/name/aliases）唯一、标签 slug 唯一。
- 前端一个「分类」菜单两个 tab：类目树（上级选择、上移/下移、加子类目、删子树）和标签（增删改，文章数只读）。

### 外观（页头 / 页脚 / 区块）

- `lib/appearance.mjs`：读写 `site.ts` 的 SITE / NAV / FOOTER_COLUMNS / SOCIALS 与 `promos.ts` 的 `sidebarBlocks` / `dealsBannerData`。
- 区块的具体种类写在清单 `appearance-blocks.blocks` 里（sourceKey 指向项目配置的文件路径），区块管理器按清单渲染，不硬编码两个菜单。当前 qingsong 两个：侧栏推广（list）、活动横幅（object）。
- 页脚只管 FOOTER_COLUMNS / SOCIALS；FRIEND_LINKS 属于首页，不在页脚项里，没碰。
- API：`/api/admin/site|nav|footer|blocks`。

### 站点信息 / 页面 / 内容类型

- `config-site` 启用：字段由清单定义，写回 SITE，保留文件里的注释与字段顺序。
- `lib/pages.mjs`：`src/content/pages/*.md`，沿用 articles.mjs 的 frontmatter 解析，只做本地模式（保存即写文件）。页面没有 pubDate / 分类；component 存在时允许空正文（tools-directory 就是这种）。前端源码 + 预览编辑器。
- 优惠活动、联盟合并为「内容类型」多 Tab 入口，只改入口组织，不动 deals.csv / store.json。旧 slug `content-deals` / `content-affiliate` 在入口代码里保留兼容，给还没归位的项目清单用。

### 验证

- 临时副本回环：分类原样写回语义一致、重复 slug 拦截、标签新增可解析；外观四段写入语义一致、SITE 注释保留。
- 真实数据写回测试（每次先备份、测完还原）：分类加测试标签 → 155 → 还原 154；外观四接口全量写回 → 语义一致 → 还原；页面新建测试 md → 读回 → 删除，4 篇原页面不变。qingsong 仓库除既有的 deals.csv 编码变化外无新增改动。
- Playwright 冒烟：分类 27 类目 / 154 标签、站点信息 7 字段、页头 5 项、页脚 3 栏、区块 2 个、页面 4 篇与编辑器，零控制台错误。
- README 同步：功能表覆盖全部已接通类型，删掉「规划中：文章」等过时描述；对外文档仍不写具体站点名。

## 第十轮：全量功能审计——确认没有「只做界面」的项

目标：逐个确认后台每个可编辑项都是「界面 → 接口 → 写回文件」闭环，不是只摆了个表单。

### 审计方法

- 临时副本：把 server.mjs / lib / public 复制到临时目录，`projects.local.json` 指向 qingsong 的 **副本**（site.ts、promos.ts、categories.ts、tags.ts、deals.csv、tools.ts、318 篇 md、4 个页面、store.json），全程不碰真实数据。
- 接口闭环：每项做 GET → 改 → PUT/POST → 再 GET，比对字段；新增 / 删除 / 排序 / 清空也各测一遍。
- 界面闭环：Playwright 点菜单 → 改字段 → 点保存 → 重新从服务端读，验证真的落盘（不是只改了内存）。
- 真实配置只读点检：12 个菜单逐个打开，记录行数、控件数、异常；无 4xx/5xx、无控制台错误。

### 结论

12 个启用项全部闭环：站点信息、评论、文章、页面、分类（类目 + 标签）、内容类型（优惠活动 / 联盟）、工具、页头、页脚、区块、跳转规则、404 记录。没有「只有界面、后端没接」的项。

### 审计中发现并修掉的问题

- **跳转规则改 from**：原先按 from 做 upsert，改来源路径会新增一条、旧规则留着。现在行上记 `_orig`，改过的先删旧再写新；新增但没保存过的行点删除不再报 400。
- **页面编辑器不标记未保存**：正文 / 字段改动不置 dirty，切走直接丢改动。现在任何输入都标记「有未保存的修改」，返回列表时弹确认。
- **类目 `legacyAliases` 不可编辑**：数据里有（如 Kadence 的旧路径），界面只保留了值。补一列「旧标识（迁移用）」，逗号分隔，写回 `categories.ts`。
- **上移 / 下移在边界静默无反应**：首行点 ↑ 什么也不发生。现在同级第一项 / 最后一项的按钮直接禁用。
- **区块列表模式忽略字段类型**：清单里声明 checkbox / number 的字段会被渲染成文本框。现在按 `type` 渲染并按类型取值（当前两个区块没用到，但区块是清单驱动的）。
- **`taxonomyFile` 相对路径解析错**：原先相对 Intence 目录解析，qingsong 的 `data/categories.json` 副本会写进 Intence 自己的 data 目录。现在相对项目 `dataDir` 解析；`projects.local.json` 里改成 `categories.json`（示例文件同步）。
- 后台页面缺 favicon，每次打开都有一条 404；补 `<link rel="icon" href="data:,">`。

### 已知限制（不是 bug，按定位保留）

- 内容类型入口目前认 `deals` / `products` / `affiliate` 三个 tab；再加新 tab 要在 `renderContentTypes` 补渲染分支。第一版不做自建内容类型，属实。
- 评论列表为空只是因为 qingsong 的 store.json 里确实没有评论；审核 / 回复 / 删除接口都已实测可用。
- D1 相关接口（housescenery 的评论 / 联盟链接 / 404）仍搁置，未用生产凭证做写操作。联盟产品是本地 JSON 文件，不涉及 D1。

## 第七轮：图片上传 / 导入 MD / 优惠活动 / 精选工具

### 文章编辑器：图片与 MD 导入（照搬老后台 managercenter 逻辑）

- 图片链路：本地压缩（1600px 内转 webp 0.82，gif/svg 原样）→ `![](占位符)` 插入光标处 → 批量 POST `articles/upload-local`（一次请求最多 60 张、单张 4MB）→ URL 回填。保存/发布前 `artWaitUploads()` 等所有上传完成，避免占位符写进 md。
- 入口：「插入图片」按钮、正文 Ctrl+V 粘贴截图、拖拽图片文件；封面字段旁「上传…」按钮。
- 粘贴整篇含 frontmatter 的 md：自动拆字段到表单，正文只留 body。
- 「导入 MD」按钮：选 .md 文件，slug 取文件名，字段填表单。
- 服务的项目须配 `uploadDir` 才显示图片按钮（`canUpload`）。

### 优惠活动 deals：直接读写 deals.csv

- `lib/deals.mjs`：解析/序列化/校验规则逐条照搬 qingsong `scripts/deals-csv2ts.mjs`（它是构建链的 CSV→deals.ts 转换器，CSV 是编辑源）。
- API：GET/PUT `/api/admin/deals`（PUT 全量覆盖，保存前整体校验）、POST `/api/admin/deals/import`（粘贴/文件 CSV 按 id 合并）。
- **编码**：qingsong 原 deals.csv 是 GB18030，已一次性转成 UTF-8 + BOM（Excel 直开不乱码，csv2ts 兼容）。Intence 读写一律 UTF-8。
- content 换行约定：CSV 单元格里 `|` = 换行（读时 `|`→`\n`，写回 `\n`→`|`）。
- 校验：id 必填唯一 `[A-Za-z0-9_-]`、title 必填、link 以 `/goto/` 或 `http(s)://` 开头、end ≥ start、日期多格式。

### 精选工具（工具目录）：解析/重生成 tools.ts

- 「精选工具」= 信息架构里的「工具 [JSON] 原『工具目录』」，即 tools.ts 的 90 条工具数据管理。
- tools.ts = 固定样板（interface/导出函数）+ 纯 JSON 数据（categoryTree / featuredSlugs / tools）。`lib/tools.mjs` 只动数据，样板按模板重生成，TS 语法永远正确。
- **首页精选 Tab 不做**：featuredTabs 硬编码在 qingsong index.astro 里，属于首页代码不属于工具目录数据，lib/tools.mjs 不读不写不生成（第一版曾误加「首页精选」菜单和 Tab 编辑器，已按用户纠正整体撤掉，qingsong index.astro/tools.ts 恢复原样）。
- API：GET/PUT `/api/admin/tools`（PUT 全量，校验 slug 非空唯一、hrefType 枚举、featuredSlugs 引用存在）。注意：真实数据里有 `litespeed cache` 带空格的 slug，校验只查非空+唯一，不要加字符集限制。
- 前端：工具表格（slug/名称/简介/起价/免费额度/分类/图标/主链接/hrefType 下拉/联盟短链），增删改搜索全量保存。

### 静态挂载：预览不再裂图

- server 把各项目 `uploadDir` 挂载为静态目录（默认前缀 `/wp-content/uploads/`，可配 `uploadPrefix`），后台预览文章时正文图/封面直接显示。MIME 补了 jpg/jpeg/gif/avif。

### 验证记录

- deals 读写回环、`|`↔换行、合并导入、坏 id/坏 link 拦截全过（临时副本上测）。
- tools 解析→生成→回读语义一致、esbuild TS 语法检查过（临时文件上测，真实 tools.ts 保持 git 原版）。
- API PUT 实测（真实文件先备份，测完还原）：原样写回、加测试条、非法数据 400 拦截。
- Playwright UI 冒烟（0 控制台错误）：deals 9 行、工具 90 行、菜单无首页精选、文章编辑器图片按钮/导入 MD、**图片上传端到端**（选文件→压缩上传→占位符回填真实 URL→HTTP 200 可访问）。
- 测试数据全部清理（deals 测试条、上传的测试图已删、qingsong index.astro/tools.ts 已 git 还原）。

## 第八轮：housescenery 接 D1 + 英文文案补全

> **顺序问题（用户纠偏）**：这一轮在 qingsong 的分类（类目 / 标签两个 tab）和整个外观分组都没做的情况下先接了 housescenery D1。用户原话「qingsong 都还没搞通就接通 housescenery 了，乱来」。代码既然接了就保留、**放一边**，不再投入；后续严格按「下一步」里的 qingsong 待办顺序做。别再从「下一步」的勾选顺序判断该干什么——先看上面的信息架构状态表。

### D1 数据源适配层

- `lib/d1.mjs`：Cloudflare D1 REST 客户端。`POST /accounts/{account}/d1/database/{db}/query`，单条用 `{sql, params}`，整表写回用 `{batch:[...]}`；凭证从项目配置的 `tokenEnv` 指的环境变量读，不写进文件、不进日志。
- `lib/d1store.mjs`：实现 `store.mjs` 被 `/api/admin/*` 用到的那部分接口，字段映射：
  - 评论：`comments`（key = `c_<id>`，`body`→`content`，`content_id`→`slug`，站长回复沿用原评论的 collection/content_id）。
  - 联盟：`manual_links` + `link_hits`。`target_url`→`url`、`notes`→`note`；`campaign` 和 `link_status` 界面不显示，保存时从原行取回保留，别当成没用字段删掉。slug 允许点号（`.`），不能用 qingsong 那套只准 `[A-Za-z0-9_-]` 的校验。
  - 404：`not_found` 按 path 聚合（`COUNT(*) AS count`、`MAX(created_at) AS last`），清理旧记录直接 DELETE。
  - 跳转规则在 D1 里没有对应表（housescenery `/go` 走 manual_links），API 返回 400，项目清单里也不显示。
- `server.mjs`：`source === 'd1'` 的项目用 `createD1Store(createD1(...))`；所有 store 调用统一 `await`（文件数据源是同步的，await 无影响）。骤降保护、列表渲染等沿用原逻辑。

### 项目配置

`projects.local.json` 新增 housescenery（本机文件，不进仓库）：

```json
{
  "id": "housescenery",
  "dataDir": "data",
  "source": "d1",
  "d1": {
    "accountId": "…",            // 来自 housescenery wrangler.jsonc，非密钥
    "databaseId": "…",           // 同上
    "tokenEnv": "CLOUDFLARE_API_TOKEN"
  },
  "manifest": "manifests/housescenery.json"
}
```

`manifests/housescenery.json` 只开放 D1 里真实存在的三项：评论、联盟、404。不开放文章 / 优惠活动 / 工具 / 跳转规则——那些不属于这个数据源。

### 验证（本地，未碰生产凭证）

- 本地假 D1 服务（node:sqlite 内存库）+ 测试专用环境变量 `INTENCE_TEST_D1_TOKEN`，直测适配层：评论列表/筛选/审核/回复/删除、链接读取/全量保存/带点 slug/campaign 保留/非法数据拦截/CSV 合并导入、404 聚合/删除/清理，全过。
- 临时项目配置 + 真实 Intence 服务（127.0.0.1:43912）端到端：session 列出项目、manifest 只有 3 项、三类 GET 返回正确字段、评论审核与回复写入、链接骤降 409 保护与 force 保存、404 清理；跳转规则 API 400。测试数据与临时配置已全部清理。
- 回归：qingsong 文件数据源 375 links / 15 notfounds / 30 redirects 不受影响。
- 已知限制：评论列表最多取 1000 条（D1 查询有 LIMIT，防止一次拉爆）；链接的 `campaign` / `link_status` 只能保留不能编辑，要改去 housescenery 自己的后台。
- **未做**：没有用生产 `CLOUDFLARE_API_TOKEN` 读过线上 D1——按约定，碰生产凭证前要先问用户。切到 housescenery 项目会真实读写线上 D1，需用户确认后再操作。

### 英文文案

硬编码在 `public/app.js` 里的中文提示（图片上传、文章发布、表单校验、确认弹窗、站长徽章等）全部改走 `t(key, vars)`，中英 key 各 154 个、一一对应；`api()` 的错误对象带上 `status`/`data`，链接骤降确认不再靠匹配中文错误文案。

## 第十一轮：菜单顺序纠偏 + 联盟拆分两个 tab（2026-12-03，历史记录）

> 本节为历史记录。其中“联盟两个 tab 放在 content-types 入口”等表述已被顶部「接手必读」覆盖：最终联盟是独立菜单，内容类型只保留为通用 CPT 入口。

用户纠偏：① 内容分组顺序没按信息架构图；② “联盟”只做了链接，漏了联盟产品；③ 接着又纠偏“青松两条也是的啊，怎么不是”——qingsong 的 `products.ts` 那两条主题产品同样是联盟产品，也要进联盟产品 tab。指南原文只写“优惠活动 / 联盟应归到这里”，没说联盟含两类数据、也没说两个项目的产品数据格式不同——这里写清楚。

### 菜单顺序
信息架构里内容组顺序是 **文章 → 页面 → 内容类型 → 工具 → 分类 → 评论**，原先是“评论→文章→页面→分类→内容类型→工具”。`public/manifest.json` 的 items 已按架构重排，浏览器实测菜单顺序一致。

### 联盟 = 一个入口两个 tab
- **联盟产品**（slug `products`）：两个项目都进这个 tab，数据格式不同——
  - housescenery：`src/data/products/*.json`（22 文件、2565 条，每个文件是一个产品数组，按品牌 / 联盟计划分文件），配 `productsDir`。
  - qingsong：`src/data/products.ts` 里的 `export const PRODUCTS: Product[] = [...]`（2 条 Shopify / Magento 主题产品），配 `productsFile`（可选 `productsVar`，默认 `PRODUCTS`）。字段不同，表格列由清单里该 tab 的 `fields` 决定。
- **联盟链接**（slug `affiliate`）：原来的 `/api/admin/links`，qingsong 走 store.json、housescenery 走 D1 `manual_links`。

实现：
- `lib/products.mjs`：`createProducts({ dir, file, varName, mainFile })`，两种模式——
  - 目录：`createProducts({ dir, mainFile })`，读时合并所有 `*.json`（跳 `*.dropped.json` / `dropped/`），每条带 `_file` 标来源；写时按 `_file` 分组写回原文件，未编辑字段原样保留；新增写进 `mainFile`。
  - 单 TS 文件：`createProducts({ file, varName })`，用 `tsdata.mjs` 的 `readLiteral/replaceLiteral/writeTextAtomic` 只替换 `PRODUCTS` 数组字面量，类型定义、注释、`getProduct` 等其他导出全部不动；新增写回该 TS 文件。
  - 共同约束：slug 必填唯一，文件名禁止带路径分隔符。
- `server.mjs`：`productsFor(projectId)` 懒创建（优先 `productsFile`，否则 `productsDir`；相对路径按 `dataDir` 解析）；`GET/PUT /api/admin/products`。
- `public/app.js`：`renderContentTypes` 加 `products` 分支并把 tab 的 `fields` 传给 `renderProducts`；表格只露清单配置的常用字段，其余字段（图库 / 详情 / 规格 / `legacySlugs` 等）原样保留；50 条分页 + 搜索，增删改全量保存；tab 数据源报错改成页面内提示，不再抛未捕获异常。
- `public/manifest.json`：qingsong 内容类型加 `products` tab（7 列：slug / 产品名 / 平台 / 价格 / 官网链接 / 图片 / 简介），原“联盟”tab 改名“联盟链接”。
- `manifests/housescenery.json`：原“联盟”独立项改成 `content-types` 多 Tab 入口（两 tab），并显式列出 9 列字段。
- `projects.local.json` + example：housescenery 配 `productsDir` 指向本地产品目录（本地文件，不碰 D1）；qingsong 配 `productsFile` 指向 `products.ts`。

### 验证
- 临时副本（只拷 2 个产品文件）：读写回环通过——改一条 / 回读字段数 25 保全 / 新增写进 products.json / 删除生效。
- TS 模式临时副本（拷 `products.ts`）：读写回环通过——改产品名 / 官网链接后回读，22 个字段全保留，类型定义 / 注释 / `getProduct` 仍在；新增写回、删除生效。
- 界面闭环：两个项目都用 Playwright 改产品名 → 保存 → 服务端回读一致；切到联盟链接 tab 正常；中英文字段名按清单切换。
- 真实配置只读打开：qingsong 联盟产品 2 条（7 列）、housescenery 联盟产品 2565 条（分页 50 行、11 列），无页面错误；**真实产品文件与 D1 均未写**。

## 第十六轮：后台一致性改造（2026-12-03 22:10 起）

用户列 7 条「同一个后台长得不一样」的问题，全部只改 `public/app.js` / `public/style.css` / `lib/tools.mjs`，没写真实数据。

### 统一交互口径

- **列表页一律「名称普通文字 + 行内编辑按钮」**：`.linklike` 不再是蓝字加下划线，默认正文色，只在 hover 时出下划线；工具、联盟产品、联盟链接、分类、页头、区块、跳转全部补了显式「编辑」。
- 列表与详情统一成 `detail-head`（返回 / 标题 / 右侧保存），详情表单用 `card + section-title + art-fields`，不再有的页面是宽表格、有的页面是详情页。

### 逐条改动

1. **页面编辑器**：标题 `input` 从右侧字段区移到正文框上方；右侧只留 slug / 摘要 / 导语 / 模板 / 面包屑 / 路径 / 组件。
2. **作者管理**：从「一行行内 input」改成列表 + 详情。列表显示头像 / 昵称 / slug / 简介 / 文章数；详情可改昵称、简介，slug 创建后只读。文章数把没有 author 字段的老文章算到默认作者（`SITE.author` 涛哥）名下。
3. **优惠活动**：从 10 列宽表格改成列表 + 详情。列表只显示标题（ID 作副标题）、活动方、优惠码、有效期、操作；详情里改全部字段，保存即 PUT 全量并返回列表；删除也即时写回。
4. **工具**：
   - 链接模型改成三条独立字段：`officialUrl` / `affiliateUrl` / `reviewUrl`；
   - 「链接性质」改成**前台生效链接**三选一（官方 / 联盟 / 本站点评）；
   - 保存时把选中的那条写进 `href`、把类型写进 `hrefType`（前台 `ToolCard` 继续只认这两个字段，不用改前台）；
   - `affiliateSlug` 不再让人手填：`affiliateUrl` 是 `/goto/<slug>/` 时自动派生，是外部完整链接时清掉；`withAffiliateLink` 改为只在 `hrefType === "affiliate"` 时才替换，避免覆盖后台选定的生效链接；
   - 打开旧数据时按原 `hrefType` + `href` 自动回填三条链接，不需要迁移脚本。
5. **联盟产品 / 联盟链接**：名称、slug 都改成普通文字；产品列表加「编辑」，详情按「内容 / 基本信息 / 链接与图片 / 更多字段」分区，所有字段都可编辑（长文本 textarea、数组一行一项、对象 / 对象数组用 JSON 编辑并校验），未显示的字段原样保留；链接列表的 slug 用 `code + 复制`，不再当链接点。
6. **分类**：改成 WordPress 简化版——左侧添加 / 编辑表单（名称 / slug / 上级 / 描述，旧地址与曾用名收进「高级」），右侧列表表格（名称带层级缩进、slug、文章数、编辑 / 加子类目 / ↑↓ / 删除）；标签同构。文章数从 `/api/admin/articles` 统计。
7. **页头 / 页脚 / 区块 / 跳转**：页头名称改普通文字并加编辑；新增菜单项直接进详情；页脚栏目与社交按钮改成两个清晰的 section，每条有编辑，栏目详情里的链接按行编辑并可保存；区块条目加编辑、加完直接进详情；跳转顶部改成带标题与字段标签的「新增跳转」卡片，来源路径不再当链接。

### 验证

- `node --check` 全部 JS/MJS 通过；`public/manifest.json` JSON.parse 通过。
- 临时装 `playwright-core` 做浏览器冒烟（用完已删）：10 个菜单逐个打开零控制台错误；页面标题在正文上方；工具详情三条链接 + 生效选择、产品详情三分区、分类左右布局、英文界面无中文 UI 文案残留。
- **写接口全部用 `page.route` 拦截**，验证工具 / 优惠 / 产品 / 作者 / 标签 / 页头 / 跳转七类保存 payload 正确，没有向真实文件写入任何测试数据。
- 临时副本验证 `tools.mjs` 写回 90 条并保留新字段、esbuild 编译通过；`deals.mjs` 内容换行回环通过。
- 真实 qingsong 数据未写；`.tmp-ui` 测试目录与误装到根目录的 playwright 依赖已清掉。

**未做**：没有改前台源码；B 阶段（qingsong 上线）仍未开始。本轮改动尚未 commit / push。

## 第十七轮：按第二轮反馈收口（2026-12-03 22:51 起）

用户对第十六轮又提 6 条。已完成 5 条 + 1 条待确认。

1. **作者接口 404**：`/api/admin/authors` 路由本来就在 `server.mjs`（约 607 行），代码没问题；用户看到 404 是因为浏览器连的是**改代码之前启动的旧 node 进程**。重启 `node server.mjs` 即可；前端现在遇到 `GET /api/admin/*` 的 404 会提示「接口不存在，服务可能还是旧进程」。
2. **联盟产品编辑器简化**：去掉「详情块 JSON」「更多字段」「短描述」这些重复/技术字段。改成和文章编辑器同构——左侧只放产品名、简介（short/summary）、详细描述（description）；右侧放 slug、平台/品牌、价格、分类、图片、官网链接、联盟链接、来源文件。详情块 / 图库 / 规格 / 原价等字段**原样保留、不在界面显示**，保存时不动。
3. **分类回到单列**：不再是 WordPress 那种左侧常驻表单。类目 / 标签都是「新增 + 搜索同一行」的工具栏 + 单列表格，点编辑进独立详情页；层级、上下移、加子类、文章数、旧地址/曾用名都保留。
4. **页脚链接样式**：栏目详情里的每条链接改成 `文字 / 链接 / 删除` 的 `link-edit-row` 网格，用站内统一的 `.art-field` 输入框，不再出现浏览器原生输入框。
5. **区块复选框**：`.art-field input` 的 `width:100%` 把 checkbox 拉满整行，导致「启用」在左、勾在极右。已加 `input[type=checkbox] { width:auto }`，勾回到文字旁边。
6. **每页条数**：所有列表页统一 `30 / 50 / 100`，默认 30，超过自动分页；分页条一直显示条数和每页选择器。已接入：文章、页面、优惠活动、工具、联盟产品、联盟链接、作者、分类（类目/标签）、评论、跳转规则、404。树形菜单（页头）不分页。

### 已定：首页 / 简介 / FAQ 的可变文案走「页面 → 模板页」，不做区块自动发现

2026-12-04 用户明确：**非 md 的模板页（首页、青松简介、常见问题和留言）放进「页面」列表里编辑，「区块」只管全站公共区块**。所以上面「区块自动发现」那条按不做了结：

- 只抽「会变的文案」，版式继续留在 Astro 模板里。数据落在项目 `data/systemPages.json`，构建时 `scripts/json2data.mjs` 生成 `src/data/systemPages.ts`，模板 import 后按字段渲染。
- 字段 schema 写在 `lib/systempages.mjs`（`QINGSONG_SCHEMA`，项目配置 `systemPages` 可覆盖），字段类型 `text / textarea / list / select`；`select` 支持 `optionsFrom` 从同文档的 list 取选项（FAQ 的问答条目选所属分组）。
- 接口：`GET /api/admin/pages` 多返回 `templatePages`（含字段定义）；`GET /api/admin/pages?template=<id>` 读值；`PUT /api/admin/pages/template` 写值（写前快照 `pages / template-<id>`，回滚写回 JSON）。
- 后台界面：模板页与 md 页面同列表（标「模板页」，不可删除，带「查看前台」），编辑器按 schema 渲染，列表字段可加/删/上下移。
- 新增一个模板页的完整链路：`lib/systempages.mjs` 加 schema → 模板页 import `SYSTEM_PAGES.<id>` → 项目 `dataFiles.systemPages` 指向 JSON。少任何一环都会退回「没有模板页」。

### 验证

- `node --check`、i18n 中英 key 332/332 对齐、零缺失。
- 浏览器冒烟：作者页正常加载、产品详情只剩三个内容字段、分类单列 + 详情、页脚输入框 36.8px 高统一圆角、checkbox 宽 13px 回到标签旁、工具 30→100 行切换、文章默认 30/切 50 生效，零控制台错误。
- 写接口用 `page.route` 拦截验证：产品改简介后 `detailBlocks` / `gallery` 仍在；新增标签进 taxonomy payload；页脚栏目改名后 4 条链接仍在。真实文件零写入。
- 临时 playwright 目录 `.tmp-ui2` 的用户拒绝删除，保留未动；服务已停。

## 第十七轮：侧栏 / 文章按钮 / 用户作者合并 / 媒体详情（2026-12-04）

用户明确指出 susilky 是**参考，不是照抄**，界面保持 Intence 自身风格。按纠正后的口径实现：

- **侧栏项目卡**：框外上方保留「当前项目」分组标签；框内第一项是站名，「概览」小字放站名右边；辅助行从冗长的 `note` 改为 `项目 id · 发布模式`（本地即时生效 / GitHub 提交发布 / D1 数据源）。打开后台默认进概览（统计卡 + 最近文章 + 快捷入口）。
- **菜单**：站点信息保持原位；原「作者管理」位置换成「用户」（紧跟站点信息）。作者资料统一在「用户」页维护，旧 `authors.json` 署名只读兼容。
- **文章编辑器**：右上角「存草稿 / 发布」；已发布文章变「存草稿 / 更新」。`pubDate` 改成日期时间选择器 + 定时发布开关。本地模式下「存草稿」和「定时发布」只写草稿 JSON，到点后由 `publish-due` 写 md；发布时清掉旧草稿。
- **用户与作者合并**：`users.json` 增加 `name` / `bio`；文章作者下拉与站点信息「管理」都从用户表取值，站点字段仍写展示名，前台 `SITE.author` 不用改。
- **媒体库**：grid / list 切换（默认 grid），两种视图都只有「查看」按钮；详情弹窗里编辑 title / alt / caption（sidecar `.intence-media-meta.json`），删除键放在弹窗内，引用检查保留。
- **侧栏交互**：侧栏 sticky 吸附（顶栏 60px 以下），导航区单独滚动、底部固定分割线 +「查看网站」+「退出」+ 版本号（读 `session.version`，当前 v0.3.1）；侧栏可折叠，折叠状态存 localStorage，折叠后顶栏出现展开按钮。「查看网站」地址来自 `/api/project` 新增的 `siteUrl`（读站点文件的 `url`），退出按钮从顶栏移到侧栏底部避免重复。

验证：临时副本 43221 + Edge 无头，默认概览、侧栏无「当前项目」、菜单顺序、站点下拉、按钮两态、媒体视图与元数据、用户改名联动全过；API 另测了存草稿 → 未到点不发布 → 到期发布并清草稿 → 发布清旧草稿，零控制台错误。真实数据未写，临时目录已清理。

## 参考代码

- susilky 后台：`D:/Tao/Documents/Cloudflare/SuSilky/src/worker/`（反代、鉴权、CSRF、cookie 处理可借）
- housescenery 后台：`D:/Tao/Documents/Cloudflare/HouseScenery_workerstatic/src/worker/`（D1 读写方式参考）
- qingsong 老后台：`D:/Tao/WorkBuddy/qingsong-astro/src/pages/managercenter.astro`（要搬的功能）
