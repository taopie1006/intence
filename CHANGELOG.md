# 版本记录

版本号以 `package.json` 为准，发布时打 tag（`v0.2.0`）。0.x 阶段按「一批功能 = 一个次版本」走，修 bug 走修订号。

版本口径（2026-12-10 用户定）：当前仓库 **v0.7.0** 起步（契约草案），后台评审改动走 **v0.7.x**；
**不发 v1.0.0**，等大致可用后从 **v0.9** 起做正式独立版并公开。

## v0.7.12 — 2026-12-16（发布基线：只提交后台改过的文件）

- 发布器新增发布基线（`dataDir/.publish-baseline.json`，记录每个仓库路径上次同步时的本地 / 线上 blob sha）：发布只提交后台相对基线改过的文件，不再把所有与 GitHub 不一致的文件整批提交；本地直接 push 到 GitHub 造成的线上变化不再被陈旧工作副本覆盖。
- 首次发布只建立基线，不提交任何文件（`baselineCreated`）；`dryRun` 不创建 / 推进基线。
- 后台与线上都改过同一文件时拒绝发布并列出冲突文件；发布成功后把本次写入的 sha 推进基线。
- 兼容 GitHub 上历史 CRLF blob（本地归一化 / 原始哈希双比对，写回保持原字节）。
- 后台「发布到前台」识别建立基线提示（中英文案）；改 `public/` 静态资源故升版本到 0.7.12。

## v0.7.11 — 2026-12-15（7b：TS 字面量存储 + 内容类型树形视图）

- 内容类型新增内置存储 `ts`：`storage.file` 指向 TS 文件、`storage.varName` 指 `(export) const X: T[] = [...]`，读写只替换该数组字面量、保留类型定义与注释；同文件其余 const 用 `sections` 声明后可一并读写，后台类型设置里直接选「数据绑定」填写路径 / 变量名 / 只读，不再在 JSON 里写函数。
- 内容类型新增可选树形视图 `tree: { section, format }`：`nodes` 为 `slug/name/children` 节点数组，`groups` 为「组名 → 子项数组」；后台在类型记录页直接增删改节点 / 分组并随记录一起保存，区块自动登记进 `sections`。
- 文件数据源的 `store.mjs` 补 `listLinkHits()`（与 D1 同形），`/api/admin/clicks` 点击统计只读视图对 JSON 项目也可用。
- 后台类型设置新增数据绑定与树形视图配置（含中英文案）；改 `public/` 静态资源故升版本到 0.7.11。

## v0.7.10 — 2026-12-15（文章编辑器加「查看前台」按钮）

- 文章编辑器顶栏加「↗ 查看前台」按钮，点击新标签打开该文章前台页面（`siteUrl` + slug + `/`）；已发布文章（含带草稿的已发布文章）可点，新建/未发布文章置灰并提示「发布后才有前台页面」；发布成功后按钮即时变为可用。

## v0.7.9 — 2026-12-15（批量传本地图提速）

- 「批量传本地图」只对正文真正引用的文件名调用 `getFile()`：HelixNotes 的 `.helixnotes/attachments` 里还存有上千张历史/备份图片，之前会全部读成 File 再匹配，选中有几千文件的目录会卡数秒。现在遍历目录时先按文件名过滤，命中 4 张就停止遍历；读取阶段显示「正在读取所选文件夹…」。兜底 `webkitdirectory` 分支同样按引用名过滤。

## v0.7.8 — 2026-12-15（上传图片权限修正）

- 修复普通图床模式（`uploadDir`）上传图片被 `UMask=0007` 压成 `640`、OLS 的 nobody worker 读取返回 403 的问题：`lib/upload.mjs` 的 `writeImages()` 在 `fs.writeFileSync` 后补 `fs.chmodSync(abs, 0o644)`（与 `writeCdnImages()` 的 `writeAtomic` 保持一致）。上传接口返回成功但前台图片裂图即此因。

## v0.7.7 — 2026-12-15（列表标题旁徽标字号修正 + 文章编辑器批量传本地图）

- 文章编辑器新增「批量传本地图」：粘贴 md 后选一次本地图片文件夹（如 HelixNotes 的 `.helixnotes/attachments`），按正文中本地图片引用的文件名自动匹配、分批上传（每批 ≤60 张）并把引用替换为线上 URL；未匹配到的图会列出文件名提示。支持 Markdown `![]()` 与 HTML `<img>`，线上地址/站点绝对路径自动跳过；Chromium 用 `showDirectoryPicker`，其它浏览器退回 `webkitdirectory`。
- 修正页面列表标题旁 md / 组件页面 / 模板页徽标：基础 12px 被非概览面板的 14px 统一抬升覆盖，实际一直是 14px。用更高优先级选择器把标题旁徽标定回 12px。
- 因后台静态资源带 `?v=<版本>` 长缓存，改样式后必须随版本变更换 URL 才能破缓存，故升修订号到 0.7.7。

## v0.7.6 — 2026-12-11（模板组装剥离站点专有后端 + demo 迁契约布局）

- **`intence init` 组装 `_intence/` 时剥离四类站点专有后端**（deals / tools / products / affiliate-links）：
  新增 `bin/strip-site-specific.mjs`（规则表 + 命中校验 + 括号匹配，锚点失配即抛错、不静默产坏代码），由 `bin/intence.mjs` 的
  `assembleBackend()` 调用，**只改 `_intence/` 副本，主仓源码与两站线上零改动**。删三个专有 lib 模块、懒创建/路由/渲染函数/
  菜单与 tab 分发、constants 编辑器名单、i18n 专有文案。组装后逐文件 `node --check`。
  - 保留边界（勘误 `docs/SITE-SPECIFIC.md` §5）：`lib/store.mjs` / `lib/d1store.mjs` 的 links/clicks 数据方法与通用只读
    `/api/admin/clicks` 保留——它们是 store 共用数据层，与 redirects/comments/likes 共用同一份 store.json/D1 连接，删方法会伤通用能力。
  - 补齐漏剥：`content-likes` / `content-clicks` 菜单分发与 `renderD1Stats` 函数（做两站时的独立统计面板遗留，不在基线内）一并剥掉；
    剥后无死代码、无失效 i18n 引用。
- **demo 迁到契约布局**：`examples/minimal-astro/` 的 5 个内容 JSON（site/taxonomy/pages/promos/code）从 `data/` `git mv` 到 `src/data/`；
  运行时数据（store/articles/authors/admin-ui）留 `data/`。`projects.json` 的 demo `dataFiles` 改指 `../src/data/*.json`，
  补 `publishRepoDir` / `articleRepoDir` / `uploadRepoDir`；manifest `source` 标注与 README 目录契约同步。
- **`appBaseline()` 兼容独立站点**：读不到 `examples/minimal-astro/manifest.json` 时回退到站点根 `manifest.json`
  （`intence init` 组装出的站点没有 examples/ 目录，模板清单就是随版本发布的基线）。两站 release 仍读前者。
- **验证**：组装临时站点——17 项面板全在、deals/tools/products/links 四类 API 404、语法全过；本地 demo 接口读到 `src/data/` 示例值、
  Astro build 通过；独立站点删清单项后重启仍为删后状态（独立站点清单即自身基线，符合 WP 模式）。两站线上未动。

## v0.7.5 — 2026-12-11（app 级基线升级为完整 demo 清单：站点只能加不能减）

- **口径**：demo 清单（`examples/minimal-astro/manifest.json`）就是 Intence 实际拥有的 app 级能力面板；
  demo 只是查看后台 / 演示前台的通道，与某个具体站点无关。因此站点清单只能在这份基线上「做加法」（站点专有面板），
  **不能做减法**（删掉或禁用 app 级面板）。v0.7.4 只硬编码了 `system-settings` / `system-smtp` 两项，
  换用旧清单的站点仍会丢 `content-types` / `appearance-style` 等；本版改为以整份 demo 清单为基线统一注入。
- **实现**：`server.mjs` 的清单出口（`GET /api/manifest` + 首屏 `intence-boot` 注入）统一经 `withAppPanels()`：
  基线 17 项缺则补、被 `enabled:false` 禁用的纠正为启用、旧 slug `appearance-login` 就地升级为 `system-settings`；
  基线从随版本发布的 demo 清单读取（不会被站点的 apply-*-customizations 覆盖），以后 demo 加面板所有站点升级后自动拥有。
  站点专有的面板（如 `system-members` / `content-messages` / `content-deals` / `content-affiliate`）和实例级内容类型残渣
  （`content-tools` / `content-likes` / `content-clicks`，不在基线内）原样保留，不覆盖站点自定义的名字/提示。
- **层级澄清**：`content-types`（内容类型引擎/定义）是 app 级通用能力，必须保留；
  `content-tools` / `content-likes` / `content-clicks` 是用该引擎创建的**站点内容类型实例**，属另一层，是抽取遗留，保持禁用。
- **验证**：用真实 HS 清单（`shared/housescenery.manifest.json`）起隔离服务，两个清单出口均为 24 项 / enabled 21：
  demo 基线 17 项全部到位且启用，`system-settings` / `system-smtp` / `appearance-style` 补入，`content-types` 纠正为启用，
  旧 slug 清除无重复；站点专有 4 项保留、3 项实例残渣保持禁用。HS 实例上 `theme`/`types`/`admin-ui`/`smtp` 接口均存在（401 需登录，非 404）。两站线上未动。

## v0.7.4 — 2026-12-11（修复 app 级面板随站点清单丢失 + 模板阶段脚手架）

- **修复：升级后「后台设置」「邮件设置」面板消失**。根因是这两个面板是后台自身能力（app 级），却被当成普通清单项：
  清单输出只原样读文件，站点只要用自定义清单且缺这两项（如 HouseScenery 的 `shared/housescenery.manifest.json`），
  升级到新版本后菜单里就没有它们。改为服务端在两处清单出口（首屏注入 + `GET /api/manifest`）统一强制注入
  `system-settings` / `system-smtp`：缺则补、被 `enabled:false` 禁用的纠正为启用、旧 slug `appearance-login` 就地升级为
  `system-settings`（避免两个入口并存）。清单其余内容与站点自定义的名字/提示原样保留。升级到本版后，任何站点用任何清单都一定看得到这两项。
- 第 6 步模板阶段脚手架（此前未发布，随本版一起发出）：
  - 新增独立模板仓库 `intence-template`（私有远端 `taopie1006/intence-template` 已建并推送）：Astro 薄前台（首页 / 文章列表 / 详情 / 页面 / 关于 / 搜索 / 404）、
    `@theme` 默认令牌、17 项通用清单、内容 JSON 在 `src/data/`、运行时 `data/` 不进 git；`npm run build` 产出 7 页。
  - 新增 `intence init` 脚手架（`bin/intence.mjs`，`npm run intence -- init ...`）：从模板建站、把主仓后台组装到 `_intence/`、
    生成 `MANAGED` 标记，并可顺带跑 `start.mjs` 向导生成 `.env` / `projects.local.json`。模板缺失时从 GitHub clone。
  - 后台支持 `INTENCE_ROOT`（或在 `_intence/` 内自动取上级站点根），数据/project 注册表仍读站点根。
  - 过渡口径：模板仓库不含站点专有前台与清单；主仓组装的 `_intence/` 仍保留旧站点专有后端能力，清单不启用。v0.9 前再按 `docs/SITE-SPECIFIC.md` 剥离。
- 验证：临时副本用「HS 风格旧清单」（只有 `appearance-login`、无这两个面板）起服务，
  `/api/manifest` 与首屏注入都强制补出两项且 enabled、旧 slug 被替换、显式 `enabled:false` 被纠正、无重复项；两站线上未动。

## 旧记录 — 第 6 步模板阶段（2026-12-11，已并入 v0.7.4）

- 新增独立模板仓库 `intence-template`（私有远端 `taopie1006/intence-template` 已建并推送）：Astro 薄前台（首页 / 文章列表 / 详情 / 页面 / 关于 / 搜索 / 404）、
  `@theme` 默认令牌、17 项通用清单、内容 JSON 在 `src/data/`、运行时 `data/` 不进 git；`npm run build` 产出 7 页。
- 新增 `intence init` 脚手架（`bin/intence.mjs`，`npm run intence -- init ...`）：从模板建站、把主仓后台组装到 `_intence/`、
  生成 `MANAGED` 标记，并可顺带跑 `start.mjs` 向导生成 `.env` / `projects.local.json`。模板缺失时从 GitHub clone。
- 后台支持 `INTENCE_ROOT`（或在 `_intence/` 内自动取上级站点根），数据/project 注册表仍读站点根；不改静态资源，不单独发版。
- 过渡口径：模板仓库不含站点专有前台与清单；主仓组装的 `_intence/` 仍保留旧站点专有后端能力，清单不启用。v0.9 前再按 `docs/SITE-SPECIFIC.md` 剥离。

## v0.7.3 — 2026-12-11（首次建号改为先到先得 + 邮箱必填 + SMTP 邮件面板）

- **首次建号改为「先到先得」**：打开后台的第一个人填用户名 + 邮箱 + 强密码即可成为管理员，**不用看日志、不用记密钥、不用碰命令行**
  （给非开发人员用）。第一个账号建成后入口立刻关闭，并发下二次校验存在性兜底。
  想加固可设环境变量 `SETUP_KEY`，建号时多填一条密钥（会话下发 `setupKeyRequired` 决定是否显示密钥框）；
  旧的一次性随机密钥机制不再默认生成。
- **邮箱改为必填**：建管理员 / 邀请注册 / 用户面板新建都必须填合法邮箱（老用户缺邮箱时编辑不会被清空）；邮箱同时可作登录标识。
- **新增「系统 → 邮件设置」面板**（`kind: "smtp"`，清单项 `system-smtp`）：像 WordPress 的 SMTP 插件那样配主机 / 端口 /
  加密方式（STARTTLS / SSL / 不加密）/ 用户名 / 密码 / 发件邮箱与显示名，一键发测试邮件。
  密码用 `SESSION_SECRET` 加密存 `<dataDir>/smtp.json`，界面只显示掩码，编辑留空表示不改。
- **邀请码可发邮件**：管理员发邀请码时勾「同时发邮件」，系统把邀请码、角色、有效期和登录地址寄给对方（需先启用 SMTP）。
- **零依赖发信**：`lib/mailer.mjs` 用标准库 `net/tls` 实现 SMTP（EHLO / AUTH PLAIN/LOGIN / MAIL/RCPT/DATA，SSL 与 STARTTLS，
  中文主题与发件人名走 MIME base64，20 秒超时），主机直接 `node server.mjs` 即可，无需 npm install。
- **接口 / 清单**：新增 `GET|PUT /api/admin/smtp`、`POST /api/admin/smtp/test`；`POST /api/admin/invites` 增加 `sendEmail` 字段，
  返回 `emailed` / `emailError`；两个清单各加 1 项（通用面板 16 → 17）。
- 验证：临时副本用假 SMTP 跑通「先到先得建号 → 邮箱必填拦截 → 密码加密落盘 → 测试邮件 → 邀请邮件含邀请码 → 邀请注册 → editor 权限隔离 →
  SETUP_KEY 加固（错/缺密钥被拒）」，本机免登录实例未动。
- 版本 0.7.3（改了 `public/app.js` / `index.html` / `i18n/index.js` / `style.css`，静态资源 immutable，不升等于没改）。

## v0.7.2 — 2026-12-11（面向真实用户的登录体系：安装密钥 / 邀请码 / 两步验证）

- **首次建号不再依赖 `ADMIN_TOKEN`**：线上设 `AUTH_REQUIRED=1` + `SESSION_SECRET` 后，服务端启动生成一条
  **一次性安装密钥**（打印到日志，24 小时有效，只存哈希到 `<dataDir>/setup.json`），凭它在登录页设用户名密码创建第一个管理员；
  建完即抹掉密钥文件，重启不会换密钥，别人抢不到号。老 `ADMIN_TOKEN` 通道保留为应急兼容，登录页不再展示。
- **加人两条路，都有密码**：管理员在「系统 → 用户」直接建号（用户名 + 密码 + 角色），
  或生成**一次性邀请码**给对方自助注册（可限邮箱 / 角色 / 有效期 1–30 天，用完即失效）；不存在无密码登录路径。
  仍强制至少保留一位启用的 admin，改密码 / 关 2FA 必须验当前密码。
- **邀请码只存哈希**：`invites.json` 只留短 id 与哈希，明文仅在创建那一刻回显一次；列表按 id 撤销，库存库泄露不等于放开注册。
  可把邀请码绑定邮箱，注册时不一致直接拒绝（大小写不敏感）。
- **两步验证（TOTP）**：侧栏新增「账号安全」。验证器 App（Google Authenticator / 1Password 等）手动输入密钥绑定，
  启用时验一次 6 位动态码，回显 **10 个一次性恢复码**（只显示这一次，哈希落盘、用过即删）。
  密钥用 `SESSION_SECRET` 加密存 `users.json`，防重放计数器随校验推进；登录分两步：密码 → 动态码 / 恢复码。
  编辑器也能给自己开 2FA，但建号、邀请码管理仍限管理员。
- **防锁死**：恢复码防丢验证器、`ADMIN_TOKEN` 留作最后应急通道、至少一位启用 admin 不可删。
- **限流**：密码登录与 MFA 校验各自按 IP + 用户名计数，注册另计，暴力试错会被临时挡住；审计日志记 bootstrap / 2fa / register 事件。
- **本地开发不变**：不设 `AUTH_REQUIRED` / 密码 / token 时仍是免登录模式（仅本机），顶栏不显示退出与账号安全。
- **文档 / 接口**：`setupRequired` / `inviteOpen` 随首屏会话下发；新增 `POST /api/setup`、`POST /api/login/mfa`、
  `GET|POST /api/admin/2fa[/setup|enable|disable|recovery|reset]`、`GET|POST /api/admin/invites`、
  `POST /api/admin/invites/revoke`、`POST /api/register`。`users.json` 新增可选 `totp` 字段（老用户无感）。
- 验证：临时副本跑通「安装密钥 → 建管理员 → 密码登录 → TOTP 绑定 → 两步登录 → 恢复码（一次性）→ 邀请注册 editor → 权限隔离」，
  弱密码 / 错密钥 / 重放 / 邀请码复用全部按预期拒绝；本机免登录实例未动，仍 200。
- 版本 0.7.2（改了 `public/app.js` / `index.html` / `i18n/index.js`，静态资源按 `?v=` immutable，不升等于没改）。

## v0.7.1 — 2026-12-11（后台设置：语言 + 登录页 + 后台样式；demo 前台预览）

- **新增「系统 → 后台设置」面板**（`kind: "admin-ui"`，清单项 `system-settings`）：把原来散落的两件事收进一处 ——
  「外观 → 登录页」整块搬进来（登录模式 / logo / split 右侧图不变），并新增后台语言与后台样式两块。
  老清单里的 `appearance-login` 仍然指向同一个面板，站点清单不用改也不会丢功能。
- **后台语言**：存 `<dataDir>/admin-ui.json` 的 `lang`（`zh` / `en`），跟前台语言完全无关。
  保存后整个后台与登录页一起换；顶栏右侧不再是一对切换按钮，只显示当前语言（`#lang-pill`），切换入口只在设置面板。
  首屏由服务端随 `#intence-boot` 下发 `adminUi.lang`，打开就是设好的语言，不会先闪中文再跳 EN。
- **后台样式**：`adminUi.json` 的 `style` 与「外观 → 样式」同结构（8 个语义色 + 正文字体 / 标题字体 / Google 字体）。
  留空的项沿用前台那套配色，填了才覆盖；登录页与顶栏图标同样吃这一份。服务端 `brandStyleTag` 改成按变量名收敛，
  顺序是「项目 brand → 外观主题 → 后台样式」，后台样式最后落。
  `normalizeAdminStyle` 会先剥掉前台的 `color` / `font` 旧别名，否则「清空主色」会被回退逻辑又填回来。
- **接口**：`GET/PUT /api/admin/admin-ui` 改成按块返回 / 合并 `{ lang, login, style }`；
  旧形状（直接给 `{mode,logo,image}`）仍按 login 补丁处理，老调用不会把语言和样式抹掉。
- **demo 前台预览**：项目注册表新增 `previewDir`（demo = `examples/minimal-astro/dist`），后台把构建产物挂到
  `<BASE_PATH>/preview/`；「查看网站」与品牌块优先用 `siteUrl`，没有就落到内置预览，两者都没有才把入口藏起来
  （以前 demo 点了会打开后台自己的根路径）。没构建时给一张说明页，写清 `npm install` / `npm run build`；
  HTML 里的 `/_astro` 等站点根路径自动补上预览前缀，`/uploads`、`/api` 不动。构建产物已 gitignore，可随时重建。
- **清单**：仓库默认清单与 `examples/minimal-astro/manifest.json` 都换成 `system-settings`（系统组），
  `enabled:true` 仍是 **16 项**（15 前台数据面板 + 后台设置）；编辑角色在 `EDITOR_DENIED` 里一并加 `system-settings`。
- 版本 0.7.1（改了 `public/*.js` / `style.css`，静态资源按 `?v=` immutable，不升等于没改）。

## v0.7.0 — 2026-12-10（通用版契约草案：先定契约，再抽仓库）

- **第 6 步契约阶段落地**：新增 `CONTRACT.md`（通用版数据契约）与 `AGENTS.md`（维护者 / AI 接手说明）。
  `CONTRACT.md` 写清 `site.json` / `taxonomy.json` / `pages.json` / `promos.json` / `code.json` / `store.json` / `users.json`
  与文章 frontmatter 的字段形状、图片路径约定、16 个启用面板（15 前台数据面板 + `appearance-login`）、必需页面、
  `@theme` 规则、三条硬边界与发布链路；目标布局是「内容 JSON 放 `src/data/`，运行时数据放 `data/` 且不进 git」，
  现有 demo 的迁移留到抽仓库时做。`AGENTS.md` 写清目录职责、禁改位置、`app.js` 拆分顺序、验证命令与第 6 步剩余事项。
- **`deals-banner` 按决定剥离**：空白模板 `examples/minimal-astro/manifest.json` 删除该区块定义，
  `data/promos.json` 删除 `dealsBannerData`，只留 `sidebar-promos`；`block-manager` 机制本身不动。
  仓库根 `public/manifest.json` 是青松线上后台在用的清单，**故意没改**，抽仓库时再把横幅定义迁到青松站点清单。
- **文档同步**：`docs/SITE-SPECIFIC.md` 记录剥离决定；`docs/NEXT-STEPS.md`、`docs/DECISIONS.md`、`docs/CORE-ROADMAP.md`
  统一版本口径。顺带勘误：通用清单 `enabled:true` 实际是 **16 项**，旧文档写 15 是排除了登录页。
- **验收**：改动的 JSON 全部解析通过；临时副本启动后台抽查 9 个接口全 200，`/api/admin/blocks` 只返回 `sidebar-promos`。
- **本版不改运行时代码**：只动文档与模板示例，两站线上代码与数据未动，线上实例仍可停在 0.6.15，无需升级。
  版本 0.7.0（未改 `public/*.js` / `style.css`，静态资源缓存不受影响）。

## v0.6.15 — 2026-12-10（404 页的浏览不再算页面浏览量）

- **问题**：HouseScenery 概览的「页面」里还是混着 `/item/30-fluted-2-drawer-wide-smart-nightstand-set-of-2-50817.html` 这类地址。站点现在的商品页是 `/products/<slug>`，`/item/*.html` 是 WordPress 时代的老地址，**线上返回 404**；而 404 页自己带埋点，爬虫扫一条老地址就记一次浏览。12-08 → 12-10 三天 222 次浏览里 37 次落在 404 页上，`/lego/*`、`/pages/new-product-launch` 同理。
- **改法**：不写死路径名单。`lib/visit-filter.mjs` 新增 `visitDayKey` / `deadPathsByDay` / `isDeadPathOn`，把站点自己的 404 明细（D1 `not_found` 的 `path + created_at`）按 UTC+8 的「日」建成索引；`lib/d1store.mjs` 的 `listVisits` 在聚合页面时，把「当天这条路径 404 过」的浏览从浏览量里剔掉、从页面榜里移除。以后换任何老地址都自动覆盖，不用再补一条规则。
- **只比对同一天**：昨天 404、今天上线的地址照常算今天的浏览。两次查询并行发出；`not_found` 读不到（老项目没这张表 / 令牌不允许）就退回原口径，概览不会因此打挂。
- 实测（HS 线上数据）：浏览量 222 → 184，12-08 49→38、12-09 172→146、12-10 1→0；`/item/*`、`/lego/*`、`/pages/new-product-launch` 从页面榜消失。
- **没做的两件事**：① JSON 数据源（qingsong）未接同一规则——它的 `notfounds` 只有 path + 次数 + 最后时间，没有按天明细，粗略匹配会误伤 `/` 这类真页面，留作独立一步。② HS 的 404 页仍然自报浏览（`src/pages/404.astro`），从源头不记要改前台并重建部署，属站点侧改动。
- 版本 0.6.15（只改后端 `lib/*.mjs`，不涉及静态资源缓存）。

## v0.6.14 — 2026-12-09（「统计清理」不再跟清单走）

- **问题**：「统计排除 IP」又回到概览了（qingsong 实测）。它上次是从概览搬到「代码统计 → 统计清理」的，但搬家的判断写成了「清单的 `tabs` 里要显式声明 `visitsAdmin`」。站点清单是各自持久化的（`shared/<site>.manifest.json`），qingsong 那份只写了三个 Tab，于是判断失败：代码统计里没有「统计清理」，概览里又冒出一份。
- **改法**：这一栏是通用能力，不再依赖清单声明。`renderCodes()` 拿到清单的 tabs 后，没有 `visitsAdmin` 就补一个；`adminIpsManagedInPanel()` 改成「只要 `system-codes` 启用且 `kind: "codes"` 就算已接管」，概览不再重复渲染。清单写不写都一致，老站点不用改配置。
- 版本 0.6.14（改了 `public/*.js`，静态资源按 `?v=` immutable，不升等于没改）。

## v0.6.13 — 2026-12-09（登录页不再预填 admin）

- **登录框不再预填 `admin`**：`applyLoginChrome()` 每次都会把用户名框写成 `'admin'`，切换 Token / 密码模式时还会盖掉用户已经输入的内容。现在只在 bootstrap（创建首个管理员）时清空，其它情况不写值，输入框初始为空。
- **占位文案改「用户名/邮箱」**：与「邮箱也能当登录标识」的规则对齐，`i18n` 的 `loginId` 同步改，避免 JS 一跑就把静态占位符换回旧文案。
- **启动自检清单（只提示、不阻断）**：启动时为每个项目读一次清单，在项目行下面提示「没绑定独立清单，正在用公共默认清单」「配置的清单不存在，已回退」「清单站点名与项目名对不上」「清单里没有启用的菜单项」。起因是 qingsong 的清单曾被直接改在 release 的 `public/manifest.json` 里，0.6.4 换成通用示例清单后软链切版本即丢「联盟」「优惠活动」菜单。校验只是 `readFileSync` + `JSON.parse` 一个十几 KB 的文件，毫秒级，不影响启动，也不报错、不退出。
- 版本 0.6.13（改了 `public/*.js`，静态资源按 `?v=` immutable，不升等于没改）。小改动，随 main，不单独发版。

## v0.6.12 — 2026-12-09（修左上角两个图标叠在一起）

- **左上角同时出现两个图标**：v0.6.10 把 `#brand-mark` 从 `<img>` 改成了内联 `<svg>`，而 `hidden` 只是 `HTMLElement` 的属性——给 `<svg>` 赋值 `svg.hidden = true` 只会挂一个 expando，属性写不进去，CSS 的 `[hidden]` 也就永远匹配不到。于是「站点 logo 显示出来了」和「内置标记该藏起来」这两件事只有前一件生效，两个图标并排站着。
- **改法**：顶栏图标一律用 `setAttribute('hidden', '')` / `removeAttribute('hidden')` 切换；服务端注入的 `onerror` 兜底同样改成 `removeAttribute`。登录卡片的 `#login-mark` 是 `<span>`，不受影响，但一并统一。
- **相对路径按后台自己的源解析**：logo 是后台资源（媒体库选出来的 `/uploads/…`、站点 `favicon`），以前拿 `brand.siteUrl` 当基址，会被指到前台域名上，跨境时又是几百毫秒的额外请求甚至 404；现在统一 `location.origin`，与 `injectLoginUi` 注入的 `src` 完全一致。
- **同一个 `src` 不会重复触发 `load`**：服务端已把 logo 写进 HTML 时，前端再赋同样的 `src` 不会来一次 `load` 事件，靠 `onload` 才隐藏标记就永远等不到；现在先看 `complete` + `naturalWidth` 直接定状态。
- 版本 0.6.12（改了 `public/*.js`，静态资源按 `?v=` immutable，不升等于没改）。

## v0.6.11 — 2026-12-09（列表分页：后台不再一次拉全量）

- **列表接口统一支持 `offset` / `limit` / `q`**：`comments`（含 `status` / `source` 筛选）、`messages`、`likes`、`clicks`、`redirects`、`notfounds`、`dataset/<id>` 都按页返回，响应里带 `total`（`likes` / `clicks` 另有 `sum` 表示全站总数）。**服务端先过滤再分页**——`q` 在切片之前生效，不会出现「翻到第 2 页才看到第 1 页的命中项」。不带 `limit` 时仍返回全量形状，旧的调用方不受影响。
- **两个重列表交给数据库分页**：`link_hits`（HouseScenery 约 2700 行，改造前一次 324KB / 0.95s）用 `COUNT(*) + LIMIT/OFFSET` 直接取页，总数另用 `SUM(hits)` 出；`not_found`（改造前 335KB / 0.98s）按 `path` 分组后用 `COUNT(DISTINCT path)` 出总数再取页。文件数据源没有 `page*` 方法时回落到内存切片，形状一致。
- **面板共用一套远程分页骨架** `remoteListPager(KEY, box, fetchPage, draw)`：首屏只取第一页，浏览器空闲时预取下一页并缓存（复用 v0.6.4 的 `createPagePrefetch`），搜索/筛选/写入后 `reset()` 回第一页并作废旧缓存。评论、留言、点赞、点击、404、跳转、数据集全部接上；列表行不再按数组下标定位（改 slug / path / id），翻页后操作不会打错行。
- **每页条数切换会作废整批缓存**：缓存里存的是旧切片，只改 `pageSizeState` 不重置就会拿到 30 条那版（实测复现并修复）。
- **404 面板「清理 180 天前」不再拿当前页条数当预期值**：改成一次全量确认 + 由服务端返回删除数，翻页状态下提示也不会骗人。
- **联盟链接面板保持整表编辑**：它的保存是整表 `PUT`（含改名后删旧 slug、重复 slug 校验、CSV/JSON 导入导出），必须持有全表，375 条约 60KB，与上面两个重列表不是一个量级；要改成按页编辑需把保存语义换成单条 PUT，另起一步做。用户、工具、优惠这几张表条目很少，仍走内存分页。
- 版本 0.6.11（改了 `public/*.js`，静态资源按 `?v=` immutable，不升等于没改）。

## v0.6.10 — 2026-12-09（登录页两种模式 + 外观里的登录页面板）

- **登录页两种模式**：`center`（原来的居中卡片，默认）与 `split`（左登录框、右一张图）。窄屏自动退回单列，右侧图让位给登录框。`split` 没配图时用内置品牌色渐变 + 站点名垫底，不留空白。
- **「外观 → 登录页」面板**：设登录模式、登录页 logo、`split` 右侧图（都能从媒体库选、也能直接传）。隶属「外观」分组，不新开顶级菜单；编辑角色看不到。
- **配置落在 `<dataDir>/admin-ui.json`，按项目一套**：不放 `projects.local.json` 的 `brand`（主机 `shared/` 归 root，后台进程写不进去），也不放 `site.json`（那是前台数据）。登录页在选项目之前出现，所以用默认项目（或 `SITE_BRAND_PROJECT`）这一份。
- **图标不再等接口、也不再抓前台资源**：左上角原来要等 `/api/project` 才知道用哪张图，等待期间先闪一个紫方块，且默认指向站点 `favicon.ico`（实测跨域约 1.1s）。现在 Intence 自带标记用内联 SVG 直接写在 `index.html` 里，顶栏、登录卡片、标签页图标（同一图形转 data URI）都在 HTML 里就位，零请求、零闪烁；配了 logo 才由服务端把 `src` 填进 `<img>`。
- **`SITE_LOGO` 不再作用于后台图标**：它是前台资源，正是上面那 1.1s 的来源。要换后台图标请在「外观 → 登录页」里设 logo；`SITE_NAME` / `SITE_TAGLINE` 仍照旧用于登录页标题与标语。
- 面板说明改成清单可配：清单项支持 `hint` / `hintEn`，没写仍用原来那句通用提示（登录页这种面板不再显示「已接通的数据类型…」）。
- 登录页注入统一收在 `injectLoginUi()`：标签页图标 → 顶栏图标 → 登录卡片 logo → `split` 布局与右侧图，配置值一律转义，拼不出来就保留 HTML 里的内置标记。

## v0.6.9 — 2026-12-09（首屏直出：项目名 / 菜单 / 站点图标不再等接口）

- **为什么每次打开都要「加载一下」**：HTML 是静态骨架，项目名、侧栏菜单、顶栏图标全要等前端跑完再连打三次接口（`/api/session` → `/api/manifest` + `/api/project`），跨境链路上加起来一两秒，中间看到的就是「当前项目 + 加载中… + 空主区」。
- **首屏直出**：登录后请求 HTML 时，服务端把会话、清单、项目信息序列化进 `<script id="intence-boot" type="application/json">`，前端解析完直接画，这三样一个请求都不发。只注入 JSON 数据，菜单文案仍由前端按语言渲染，不做服务端拼 HTML。未登录时只注入会话，登录页逻辑不变；多项目本机切换时前端核对 `project.id`，对不上就退回原来的取数流程。
- **顶栏图标直接写进 HTML**：以前要等 `/api/project` 回来才知道用哪张图，中间先显示默认方块；现在单项目部署直接把 `brand.favicon` / 站点 `favicon` 写进 `<img src>`，浏览器解析 HTML 时就开始下载，不再出现「方块变图标」。多项目本机不注入，避免默认项目图标张冠李戴。
- **少一次请求**：文章面板复用首屏已取到的项目信息，不再单独 `/api/project`。
- 体积：HTML 多带约 20 KB 未压缩 JSON（CF brotli 后约 5 KB），换掉的是 3 次往返。
- 顺带：`/api/session` 与 `/api/project` 的返回体抽成服务端函数，首屏注入与接口共用同一份结构，不会出现字段漂移。


## v0.6.8 — 2026-12-09（修：线上后台首屏只剩空壳）

- **现象**：线上打开 `/managercenter/` 只看到静态骨架——左上角还是「示例站点」占位、侧栏项目卡有字、导航与主区全空，刷新也不恢复。实测线上接口与清单全正常（16 个导航项、`#system-users` 正常落在用户面板），问题在前端模块没加载完。
- **根因（一句话）**：后台程序下载不下来。`app.js` 292 KB，服务端对所有静态资源发 `Cache-Control: no-store`/`max-age=0`，每次打开都回源重下；跨境链路一抖模块图就整块不执行，页面只留静态 HTML。实测同一文件：主机本地 0.001 s、主机走公网 0.13 s，而远端直连 6 次里 5 次 20 秒没下完或连接超时。
- **修法（通用，不掺站点名）**：
  - 静态资源版本化：`index.html` 的 `app.js` / `style.css` 与 JS 内部的相对 `import` 统一注入 `?v=<版本>`，带版本号的请求返回 `public, max-age=31536000, immutable`，没带版本的仍每次校验。发版换版本号即换 URL，既让 CDN/浏览器长缓存，也不会拿到旧界面。HTML 本身改 `no-store`。
  - 首屏自检：`index.html` 内联一层「后台正在加载…」，12 秒没就位自动重试两次（带 `boot=` 破缓存参数），仍失败才给明确提示 + 重试按钮；`app.js` 执行成功即撤掉，`script` 加 `onerror` 让模块下载失败时立刻触发重试。
  - 请求超时与错误界面：`api()` 默认 30 秒超时（原来连接半死会一直 pending）；首屏 `session` / `manifest` / `project` 失败时主区显示「后台没能启动 + 原因 + 重新加载」，不再只往侧栏塞一行小字。
  - `index.html` 占位文案改成中性（「加载中…」/「—」），失败状态一眼可辨。
- 注意：`apply-housescenery-customizations.sh` 仍会把项目名/路径写回 HouseScenery，锚点按结构匹配、不受影响；启动失败时那层遮罩会盖住整页，所以不影响「一眼看出没加载成功」。


## v0.6.7 — 2026-12-09（修：用户面板布局回退到页内 tab 之前的样子）

- 0.6.6 把「前台会员」收进「用户」面板做页内 tab 时，把面板说明块摆到了 tab 条和搜索框之间，「已接通的数据类型可以在这里直接增删改」压在了搜索昵称上方；tab 也从「后台用户」改叫「用户」，与「前台会员」分不清。本版恢复原样：
  - 顺序回到「标题 → 面板说明（含来源）→ tab 条 → 内容」，说明块不再紧贴搜索框。
  - 面板自身的 tab 名称可由清单 `tabName` / `tabNameEn` 指定（HouseScenery 的 `system-users` 设为「后台用户」/`Backend users`），代码里不写站点名。
  - 数据集 tab 的内容区保持「搜索 + 只读说明 + 表格」，与改造前的补丁版一致。
- 说明：搜索框仍是输入即筛（不要求点「搜索」按钮），这点与旧补丁不同。


## v0.6.6 — 2026-12-09（项目指针管理 + 会员并回用户面板 + 左上角分两路）

- **左上角分两路，同一份代码自适应**：新增会话字段 `projectSwitcher`，由服务端按注册表判定——多项目、或注册表所在目录对服务账号可写（本地）→ 显示项目下拉；单项目且不可写（线上两个实例）→ 不显示下拉，直接「图标 + 站点名」，整块点一下去前台首页（地址取项目 `siteUrl` / `brand.siteUrl`，没配就只当标题、不指向后台自己）。判定可用注册表顶层 `projectSwitcher` 字段显式覆盖，本地想看线上形态不必改代码。**不开分支，本地和线上同一套源码。**
- **「前台会员」并回「用户」面板**：清单项新增 `parent`，表示挂在哪个面板里面，不再单列侧栏菜单。用户面板标题下方出现 `[用户] [前台会员]` 胶囊 tab，上方说明里的接口路径跟着切；`#system-members` 直达时自动转到用户面板并切到该 tab。父面板被禁用或对编辑角色禁止时，子项一起隐藏/禁止，不会留孤立入口。0.6.5 里单列菜单的做法作废。
- **项目下拉换成自绘菜单**：原生 `select` 放不下菜单里的动作，改成按钮 + 菜单：切换项目、每项右侧 `✕` 关闭项目、底部「导入项目」、面板右上角 `✕` 关闭菜单；点外面或按 Esc 也收起。

- **导入项目 = 注册一个目录指针**：选一个已有站点的文件夹，Intence 扫一遍结构（`data/`、`src/data`、`static/data`、`manifest.json`、文章/页面/上传/产品/优惠目录、`public/_redirects`），把识别结果和「看到了什么、没看到什么」一起摆出来，确认后只往 `projects.local.json` 写路径。数据仍在原目录，不复制、不搬动、不写用户数据。
- **关闭项目只摘指针**：确认框里显示该项目的绝对数据目录，删的只是注册表里那一条；`locked: true` 的预览项目（`demo`）不给关闭按钮、服务端也拒绝，最后一个项目不许删。默认项目被关掉时顺延到第一个剩余项目，并重建用户表。
- 新增 `lib/projects.mjs`（`scanFolder` / `browseFolders` / 注册表读写增删，均为纯函数，可脱离 HTTP 单测）；`server.mjs` 新增 `GET /api/admin/projects/browse`、`GET /api/admin/projects/scan`、`POST /api/admin/projects`、`DELETE /api/admin/projects/<id>`，全部仅管理员可用。写盘后热加载注册表并清掉该项目缓存，**新增项目不用重启服务**。

## v0.6.5 — 2026-12-09（通用数据集面板 + 访客统计应用层清洗）

- **通用数据集面板（清单 `kind: "dataset"`）**：以前清单只能声明菜单、名字、api、kind，声明不了「怎么画」，站点特有的只读表格（如 HouseScenery 的前台会员）只能靠主机 `shared/` 补丁实现，升级一次断一次。现在清单项加 `kind: "dataset"` + `dataset`（数据集 id），后台自动用通用只读表格渲染：
  - 数据集在服务端 `lib/datasets.mjs` 声明（`id` / `columns` / `list()`），SQL 只写在代码里，清单里只有 id，不出现表名与站点名。
  - 列定义 `{ key, label, labelEn, render? }`，`render` 指向前端 `DATASET_CELLS` 的渲染器（`text` / `number` / `date` / `member` / `favorites`），认不出按纯文本画；界面按 id / name 子串搜索。
  - `GET /api/admin/dataset/<id>` 沿用现有 admin 鉴权与 `json()` 输出，返回 `{ dataset, columns, items, total }`；项目不支持（文件源）或未声明该 id 时返回 `{ items: [], total: 0 }` 而不是 400，切项目不会出现错误页。
  - `public/app.js` 的 `renderDataset` 在 `switch (item.slug)` 之前接管，原有 slug 分支一行未动。
- **HouseScenery 前台会员数据化**：`members` 数据集搬用原补丁的查询（`users` + `favorites` 计数 + 未过期 `sessions`），收藏预览读站点 `/index-data.json`（域名从项目配置 `siteUrl` / `brand.siteUrl` 注入，进程内缓存 1 小时，拉不到就只显示计数）；只读，不写 `users` / `sessions` / `favorites`。
- **补丁兜底**：`scripts/housescenery/` 收录 `apply-members-patch.py`、`apply-members-preview-patch.py` 并加进 `install.sh` 的 FILES，`shared/` 被 install.sh 覆盖后旧版本仍能重打；0.6.5 上线后这两个补丁与两行调用一起删除。
- 通用版默认不带数据集面板，站点在自己的清单里用 `enabled` 开启；`public/manifest.json` 与示例模板均未加，不影响 qingsongb2c。
- **概览访客统计新增应用层过滤**：维护 / 接口 / WordPress 遗留路径（`/__hscleanup/run`、`/wp-json/*`、`/wp-admin/*`、`/go/*`、`/feed` 等）不再计为页面浏览量；本站域名、登录回调域名、IP / localhost 来源不再进「来源站点」榜，原「其他网站」计数等量回归「直接访问」。
- 规则收敛到通用 `lib/visit-filter.mjs`，不写死任何站点名：站点域名从项目配置 `siteUrl` / `brand.siteUrl` 注入，额外垃圾来源从 `blockedReferrers` 注入。JSON 数据源写入时拦截、读取时按明细重算；D1 数据源的 `listVisits` 移入通用 `lib/d1store.mjs`，读取时按同一套规则重算（D1 令牌只读，旧数据不删表，只清洗展示）。两实例同一份代码，均已同步并重启，线上脏数据即时从概览消失。
- **代码统计面板补内边距**：`public/app.js` 的两个卡片补 `codes-card` 类、`public/style.css` 给该类加 `padding: 16px 18px` 且说明文字与输入框留 8px；此前 `.art-field` 直接放进无 padding 的 `.card`，导致 label / 输入框 / 说明贴边。两实例已同步（精确 patch，未整文件覆盖以保留 HS 定制与未发布改动）。
- **内容类型面板的跳转按钮带类型名**：内置类型的「前往专用面板」改为「前往文章 / 前往页面」（英文 `Open Articles / Open Pages`），按 `BUILTIN_TYPES.label()` 自动拼接，以后新增内置类型同样生效。文案走 `t('typeOpenPanel', { name })` 占位符。
- 上面这些未发布改动（清洗规则、代码统计内边距、跳转按钮）随本版一起发布。

## v0.6.4 — 2026-12-09（内容类型引擎 + 列表服务端分页 + 一键升级修复）

- **文章 / 产品列表改服务端分页**：打开面板只请求第一页，随后浏览器在空闲时按页序顺序预取并缓存，翻页命中缓存直接显示；搜索、改每页条数、保存 / 删除 / 导入后清缓存重取，离开面板自动停止预取。本地实测产品首屏载荷从 **4.27MB 降到约 50KB**，慢不再来自全量传输和浏览器解析。
  - 接口 `GET /api/admin/articles`、`/api/admin/products` 支持 `offset/limit/q`，返回 `count/page`；不带 `limit` 的旧调用（分类计数、评论标题等）仍拿全量，调用方不受影响。
  - 产品 `PUT` 改为**按 key 合并 + 显式删除列表**：分页后只提交本页改动也不会清空未加载记录。产品读取加按文件签名的进程内缓存，二次读取 30ms → 1ms。
- **内容类型引擎**：新增类型定义、三种存储适配器（单 JSON / 多文件目录 / `store.json.links`）与记录引擎，类型绑定站点原文件、数据默认不迁移。通用版自带的页面 / 文章 / 媒体库 / 分类标签 / 评论 / 用户仍走专用面板，不进引擎；站点自定义类型由用户在「内容类型」里建或由清单声明。
- **前端模块化**：`app.js` 拆出 `core/`、`ui/`、`i18n/` 模块；清单示例改为通用数据，站点清单移出仓库（HouseScenery 清单由主机 `shared/` 维护）。
- **一键升级修复**：升级请求被拒绝或执行失败时不再把 systemd 单元标记为 failed，状态文件始终带时间戳，弹窗轮询能正确结束。
- **HouseScenery 定制脚本入库**：`scripts/housescenery/` 收录品牌 / 快捷入口 / 访客统计补丁与幂等编排、安装脚本；升级时自动重打。本次同步修正会员补丁的 i18n 锚点以适配文案拆分到 `public/i18n/index.js`。

## v0.6.3 — 2026-12-08（后台一键升级 + 概览访客区改版 + 区块页编辑器等）

- **后台「检查更新」里可以直接升级**：点「立即升级」→ 后台只写请求文件，主机 root 侧的 systemd path 单元执行 `self-update.sh`，结果回写状态，弹窗轮询显示排队 / 执行中 / 服务重启中 / 成功 / 失败（含日志尾部与回滚提示）。后台进程不需要 sudo、也不需要能改自己的代码；服务重启那几秒前端按「重启中」等待而不是报错。
  - 新增 `lib/updates.mjs` 的 `createUpdateChannel`、`GET /api/admin/update/status`、`POST /api/admin/update/apply`（仅管理员；只接受比当前新的语义化版本，拒绝降级与非法版本号）。
  - 新增 `scripts/apply-update-request.sh`（root 执行器，校验请求、调 self-update、回写 `update-status.json`）与 `scripts/install-update-channel.sh`（安装执行器、预建请求/状态文件、装 `intence-update@.service` + `intence-update-request@.path` 并 enable）。
  - 主机没装通道时按钮不出现，仍可用下面的命令行升级。
- **概览访客区改成两张卡（1:2）**：左「来源」把来源分类与来源站点上下合并（分隔线区分，不再重复小标题），右「页面浏览量」；窄屏自动单列。来源卡右上新增「清空」，只清本项目访客数据、保留排除 IP 名单（`POST /api/admin/visits/clear`）。
- **「统计排除 IP」从概览挪到「系统 → 代码统计 → 统计清理」**标签页，卡片补齐内边距；清单没启用该栏的项目仍保留概览卡片。
- **左侧「当前项目」整块可点回概览**；类型徽章（md / 区块页 / 模板页）放宽内边距、加字重，视觉与左侧标题齐平。
- 随行带上 v0.6.2 之后未发布的提交：
  - **CDN 图床上传**（媒体库直传主机 CDN）、**区块页面编辑器**（字段化编辑首页/着陆页区块）、**联盟条款与 CSV/JSON 导入**。
  - 文章分类与商品分类拆开；联盟分类/标签复用树形编辑器；「分类」菜单改回 Categories。
  - D1 数据源支持清空 `visits` 表（HouseScenery 定制补丁会合并该方法；令牌只读或没有该表时返回不支持）。

## v0.6.2 — 2026-12-08（统计排除 bot / 管理员 IP：只算真人浏览）

- **统计排除名单**：登录后台时自动记下客户端 IP 写入排除名单（qingsong 写共享 `store.json` 的 `adminIps`，HouseScenery 写 D1 `admin_ips` 表）；概览新增「统计排除 IP」卡片，仅管理员可手动增删。新增 `/api/admin/admin-ips` 增删查接口。
- **规则格式**：精确 IP、CIDR（`43.172.0.0/16`、`2400:8d60:2::/48`）、前缀（`43.172.`），IPv4 / IPv6 均支持；公共模块 `lib/admin-ips.mjs` 两站共用，避免规则漂移。
- **云端抓取器过滤**：qingsong 前台埋点跳过 `navigator.webdriver` 与 Headless UA；`/api/track` 过滤已知 bot/无头浏览器 UA，并按排除名单跳过后台访问 IP。名单由后台写入、前台只读（mtime 感知实时生效，无需重启前台）。判断不了的按真人处理，宁可少挡不误伤。
- 随行带上 v0.6.1 的变更（该版本未建 GitHub Release，在此补记）：概览访客数/浏览量改为当天口径，页面浏览量支持今天/昨天/近 7 天/近 14 天/本月时段筛选，`visits.details` 按天明细保留 90 天。

## v0.6.1 — 2026-12-07（访客统计：概览改当天口径，页面浏览量按时段筛选）

- 概览的访客数/浏览量卡改为显示**当天**（UTC+8）数据，不再显示历史累计；来源分类、来源站点也默认当天。
- 「页面浏览量」卡片新增**今天 / 昨天 / 近 7 天 / 近 14 天 / 本月**时段选择器，切换只刷新该卡片，接口 `/api/admin/visits?period=` 支持同样时段。
- `store.json` 的 `visits` 新增 `details` 按天明细（页面/来源分类/来源域名），与原有累计字段并存，老数据照常读取；只保留最近 90 天，每天榜单与累计口径一致。升级前的浏览只有日总量、没有逐日明细，界面会提示这一点，明细从升级后开始记录。

## v0.6.0 — 2026-12-07（外观 → 独立「样式」菜单：语义色 + 字体）

- 外观下新增独立**「样式」**菜单（`/api/admin/theme`）：**8 个语义色**（主色/强调色、页面背景、正文、次要文字、标题、链接、按钮文字、边框/分隔线）用颜色选择器 + hex 输入，改动实时预览后台界面；字体支持 **Google Fonts 预设**（在线加载，不下载自托管）与正文/标题自定义字体栈。
- 配置保存到项目的 `site.json` `theme` 分区（兼容旧的 `themeColor`/`themeFont`，也支持 `appearance.map.theme` 自定义路径）；**留空 = 完全保持现有外观**，不预置任何实际颜色/字体值。
- 前台配套（青松、HouseScenery 源码已提交，随各自 CI 上线）：从 `theme` 读取语义色与字体，注入 CSS 变量覆盖主题令牌并加载 Google 字体。HouseScenery 硬编码的 `emerald-*` 类不在本版替换范围，其主题色目前只影响 accent 变量与少数位置，字体完整生效。
- 后台界面令牌化：新增 `--heading` / `--link` / `--on-accent` / `--admin-heading-font` 等变量，标题、链接、主按钮文字、品牌标记改用语义色；登录页也应用「样式」里的配色与字体（服务端注入）。
- 登录页与浏览器标签图标跟随当前项目 favicon：项目 `brand.favicon` 优先，其次站点 `site.favicon`，相对路径按站点 URL 解析；登录页在选项目前即生效，加载失败回退空白图标。
- 顶栏吸顶：`.topbar` 改 `position: sticky`，与左侧菜单同时固定；右栏字号定档**正文 14px / 面板标题 20px**，最小文字 12px 保底（此前小字可低至 10px）。
- 随行修复：发布到前台时 `publishRepoDir` 解析错误导致发布失败的问题。

## v0.5.10 — 2026-12-06（后台入口默认 /admin、登录修复随行）

- 后台入口路径默认改为 **`/admin/`**；`BASE_PATH` 仍可在安装时自定义（显式留空表示根路径，供本地开发），启动时会校验路径合法性。`GET /api/session` 新增 `basePath` 字段。
- 版本/更新弹窗显示当前入口路径，并说明改入口必须同时改安装目录 `.env` 的 `BASE_PATH` 与反向代理规则、重启后生效；不提供在线改路径的伪开关。
- 随行带上 v0.5.9 之后未发版的修复：管理 Token 登录改签 `users.json` 里第一个启用的管理员（原来签不存在的 `admin` 导致 cookie 无效）；登录框支持**用户名或邮箱**（邮箱忽略大小写，重复邮箱拒绝登录）；`docs/DECISIONS.md` 6.1 记录邮件能力为通用版预留口子。
- 部署说明更新：反代规则需与 `BASE_PATH` 一致，且 `/admin` 的反代规则要放在 LiteSpeed 的 `/admin` 403 拒绝规则之前；旧 `/managercenter/` 建议 301 到新入口，避免落回旧 Astro 后台。

## v0.5.9 — 2026-12-06（修复自动更新开关在主机无法保存）

- 修复 `PUT /api/admin/update/settings`：原先写 `updates.json.tmp` 再 rename，主机 `shared/` 目录对运行用户 `intence` 不可写，保存「自动更新」开关必然失败；改为原地写文件。主机升级前需预建 `shared/updates.json`（属主 `intence:nogroup`，644）。
- 主机侧补齐自动更新闭环：安装 `/etc/cron.d/intence-self-update`（每天 04:30 调用 `self-update.sh --auto`），开关默认关闭，打开后定时任务才会检查并升级。

## v0.5.8 — 2026-12-06（后台字号、免统计登录态、HouseScenery 面板整理）

- 后台左侧菜单以外的右侧内容区字号整体加大一号（约 +2px）；顶栏、侧栏、登录页与全局弹窗不变。想再调大小只改 `--main-fs-bump`。
- 通用免统计登录态：登录后台成功即写 `intence_nocount=1`（`Path=/`、与会话同寿命，退出清除）；前台埋点命中该 cookie 直接跳过，不计数、不消耗限流。老会话刷新一次后台会自动补写，不用重新登录。青松前台已接入；其他同域站点照抄常量 + 判断即可。
- 概览的「页面浏览量」卡片补上内边距，列表最多显示 10 条。
- 后台新增版本检查：侧栏版本号可点击，概览在有新版本时顶部显示提示条；详情弹窗展示当前/最新版本、发布时间、Release 说明、可复制的升级命令，以及只管理员可见的自动更新开关（**默认关闭**）。
- 后端 `GET /api/admin/update/check`（GitHub Releases，内存缓存 10 分钟，`force=1` 强制刷新，令牌只从环境变量读）与 `GET/PUT /api/admin/update/settings`；设置存安装目录 `updates.json`，升级版本不覆盖。editor 访问 403。
- 新增 `scripts/self-update.sh`：主机 cron 调用，只有开关打开才升级；下载 Release tarball、按 `2755 root:nogroup` 布置版本目录、备份 `store.json`、原子切 `current`、重启并做健康检查，失败自动回滚；不触碰 `data/` 与前台目录。脚本是交付物，尚未装到主机。
- HouseScenery：联盟链接页新增「点击统计」tab，`link_hits` 全表返回，不再截断 1000 行；独立「点赞 / 点击」面板从 manifest 关闭，代码与路由保留；「留言」面板按现状保留，不加邮件通知。
- 通用化配置：项目 `brand` 块驱动登录页配色与 logo（`SITE_BRAND_PROJECT` 可指定）；新增 `redirectsFile` 直接读写站点 `public/_redirects`；`dealsDir` / `dealsFieldMap` / `dealsReadOnly` 支持品牌文件只读；`taxonomy.treePath/tagsPath` 与 `fields.article/page` 字段映射通用化。
- 补充 HouseScenery 数据可达性文档与通用版决策文档；`.gitignore` 忽略 `.local/`。

## v0.5.7 — 2026-12-05（概览精简、页面浏览量排行、媒体详情 URL）

- 概览去掉「页面」「媒体库」两个统计卡；概览接口不再为这两个数遍历页面目录与整个上传目录。
- 概览新增「页面浏览量」排行：前台埋点本来就会上报 `path`，之前被丢弃；现在 `store.json` 的 `visits.pages` 按路径累计浏览量（保留 Top 200，接口返回 Top 20），和来源分类/来源站点一起展示。仅管理员可见。
- 媒体库图片详情弹窗把原来的一行纯文本 URL 换成只读输入框 + 「复制链接」按钮，点击即可复制图片 URL。

## v0.5.6 — 2026-12-05（代码配置收敛到「代码统计」，访客数据并入概览）

- 「系统 → 访客统计」改为「代码统计」，不再显示访客数据，改用 Tab 编辑站点代码：统计脚本、头部代码（meta/link 等）、底部脚本；数据源独立为 `data/code.json`，站点信息里不再有「统计代码」输入框。
- 新增 `GET/PUT /api/admin/codes`，并把 `code.json` 纳入发布清单，改完代码点「发布到前台」即可随 CI 上线。
- 概览直接显示访客数、浏览量、来源分类与来源站点，数据由 `/api/admin/overview` 顺带返回，不增加请求；editor 仍看不到访客数据。
- 青松前台改为从 `data/code.json` 输出代码（统计脚本 / 头部进 `<head>`，底部脚本在 `</body>` 前），保留自建页面浏览埋点；GA 代码从 `site.json` 迁走。

## v0.5.5 — 2026-12-05（首屏概览提速）

- `GET /api/admin/overview` 不再把 318 篇文章读两遍：预约数与最近文章共用同一次 `articles.list()` 结果。
- `/api/project` 的文章总数改为只列目录的轻量计数，不再为拿一个总数解析全部正文。
- 媒体总数改用 `media.count()`，只递归列文件，不再对 2146 张图片逐张 `stat`、拼 URL、排序。
- 首屏概览请求与 `manifest` / `project` 并行发出，登录后的等待由串行变成重叠；带 hash 直达面板时不预取，避免浪费请求。
- 静态资源（后台 JS/CSS、上传图片）带 ETag 条件缓存，命中返回 304，不再每次刷新重下 250KB 的 `app.js`；API 仍 `no-store`，升级后不会拿到旧界面。界面与数据口径不变。
- 文章列表加进程内缓存（按文件名/大小/mtime 签名，写操作显式失效）：概览已经读过的 318 篇文章，切到文章面板直接命中，不再重读重解析。
- 文章面板先渲染列表：项目信息与文章列表并行取；类目 / 作者这些只有编辑器才用的数据改为打开文章时并行加载，并在列表显示后后台预热，不再让列表空等。
- 「站点信息」新增「统计代码」文本框（写入 `site.json` 的 `SITE.analyticsCode`），保存并发布后由前台原样输出到 `<head>`；青松原有 GA 代码已迁到该字段，并补上 `gtag('config', ...)`。
- 新增自建轻量访客统计：`store.json` 记 `visits`（总数、按天、来源分类、来源域名），`store/ops` 接受 `trackVisit`，新增管理员只读接口 `GET /api/admin/visits`；「系统」分组新增「访客统计」面板。只统计前台页面，后台不计入。
- 青松前台同步：站点统计代码由 `data/site.json` 输出到 `<head>`，新增轻量访客埋点与 `/api/track`，写操作经 Intence 桥接队列进入同一个 `store.json`。

## v0.5.4 — 2026-12-04（去掉列表里的「查看前台」按钮）

- 页面列表操作列不再放「查看前台 ↗」：标题本身就是前台链接，重复入口反而让操作列变宽。md 页只剩「编辑 / 删除」，模板页只剩「编辑」。
- 页面编辑界面头部的「查看前台」按钮保留（编辑时不用退回列表）。

## v0.5.3 — 2026-12-04（页面类型徽标统一放到标题旁）

- 页面列表的类型标签全部收到标题后面：md 页面加「md」，正文由组件渲染的页面（精选建站资源）在「md」后再加「组件页面」，模板页仍是「模板页」。三类页面在标题处一眼可分。
- 「模板」列不再混排蓝色徽标，只留 `standard` / `narrow` 等模板名（模板页显示「模板页面」）。
- 徽标与标题之间改由 `.col-title .badge` 统一留 5px，不再依赖 HTML 里的空格，窄窗口下也不会和标题挤在一起。

## v0.5.2 — 2026-12-04（标题链接只包文字）

- 页面列表的标题链接从 `display: block` 改成 `inline-block`：之前链接铺满整个标题列（最小 280px），标题右侧的空白也能点进前台，看起来像整行可点；现在只有标题文字本身是链接（实测「首页」26px、「隐私政策」52px），徽标与留白不再触发跳转。

## v0.5.1 — 2026-12-04（长文本框默认 2 行，FAQ 答案去掉 <p> 壳，侧栏底部统一）

- **长文本框默认 2 行**：模板页所有 `textarea` 默认 `rows="2"`（原来固定 4 行），字段可在 schema 里用 `rows` 单独加高；md 页面编辑器的描述 / 导语也从 3 行降到 2 行。内容多的框仍可手动拖高，框内滚动。
- **列表字段可跨列**：schema 新增 `span`（数字 / `full`），FAQ 的「问题」跨两列、「答案」占满一整行，不再被挤在 220px 的窄列里。
- **答案不再露出 `<p>` 标签**：字段加 `unwrapP`，编辑时剥掉外层单层 `<p>…</p>` 显示纯文本，保存时自动把壳补回（用户自己写了 `<p>` 或原本没有壳则不处理），前台 HTML 结构不变。
- **简介正文框加高**：`about.intro` 设 `rows: 12`，一屏能看完整段简介，不用在框里滚动。
- **侧栏底部统一**：「查看网站」与「退出」用同一套 `nav-item` 样式（13px，比上面菜单项小一号，同样的 hover 底色与内边距）；「退出」不带箭头，箭头颜色降为次要色。

## v0.5.0 — 2026-12-04（页面面板按类型分别对待，列表可折叠）

- **列表标题全部可点**：md 页面（隐私政策 / 使用条款 / 流行的建站方式…）以前只有 slug，没有前台入口；现在标题本身就是前台链接（`frontmatter.path` 覆盖文件名时以 path 为准，如精选建站资源），操作列也补了「查看前台」，模板页标题同样可点。有自定义路径的页面在标题下显示实际 URL。
- **组件页不再给空编辑器**：正文由前台组件渲染的页面（精选建站资源 = `tools-directory`）改成「页面头信息」表单，只编辑标题 / 描述 / 导语 / 面包屑，去掉空的 Markdown 正文框；提示条保留「去工具面板」「查看前台」入口。`component` 字段在已有页面上只读，避免误清空后正文校验失败。
- **列表行折叠**：模板页的列表字段（首页建站方式卡片、FAQ 分组与问答）改为 `details` 折叠行，默认只露标题 + 操作按钮，点标题展开；行内按钮 `stopPropagation`（↑↓删除不会顺手展开这一行）。新增「全部展开 / 全部收起」与条数角标；FAQ 问答的折叠行还会带出所属分组。展开/收起状态记在内存里，增删排序后不丢（新增行自动展开）。
- **列表行字段双列排布**：展开后字段按 220px 最小宽自适应多列，不再一条占满整屏。
- **简介页图片可改**：`about` 模板页新增 `image` / `imageAlt` / `wechatQr` / `zhihuQr` 字段（顶部配图 + 公众号二维码 + 知乎二维码），带「从媒体库」选图按钮，留空回退到原来的本地默认图；`about.astro` 改为读这四个字段。
- 模板页编辑器把非列表字段收进一张卡片、列表字段各占一张卡片，顶部文案区不再被列表一起包住。
- 字段 schema 支持 `media: true`：单行图片地址自动挂选图按钮，模板页字段也能用媒体库。

## v0.4.9 — 2026-12-04（发布补齐模板页、自动读 .env）

- 修 `lib/publish.mjs` 的 `CONTENT_KEYS` 漏了 `systemPages`：模板页（首页 / 简介 / 常见问题）改完点「发布到前台」不会提交 `data/systemPages.json`，线上一直不更新。现在 9 类内容 JSON 全在发布清单里（327 个文件：9 个数据文件 + 318 篇文章）。
- `server.mjs` 启动时自动读 `.env`（`KEY=VALUE`，支持注释与引号），已存在的环境变量优先、不被覆盖。之前只认 shell 里 export 的变量，`.env` 写了也不生效。
- `.env` 查找顺序：本目录 `.env` 全量 → 向上最多 4 层遇到的第一个 `.env` 只补缺失键（线上即 `Qingsongb2c/.env` 这类站点根配置，token 只维护一份）。向上层**跳过监听类变量**（`PORT` / `HOST` / `SOCKET` / `BASE_PATH` / `NODE_*`）与 `PUBLIC_*`，避免继承站点 Astro 的端口把后台顶到同一个口上；命中时打印一行来源日志（不打印值）。
- `.env.example` 补 GitHub 发布令牌说明：细粒度 PAT，仓库只需 `Contents: Read and write`；变量名由项目 `github.tokenEnv` 指定（青松用 `GITHUB_TOKEN`）。

## v0.4.8 — 2026-12-04（模板页可编辑、用户邮箱、界面细节）

- 系统页面（首页 / 青松简介 / 常见问题和留言）从「只读卡片」改为并入「页面」列表，标「模板页」，可点开编辑：版式仍在 Astro 模板里，只把会变的文案抽到项目 `data/systemPages.json`，后台按字段编辑（含列表增删排序、下拉选分组），保存后构建 / 发布才在线上生效。
- 新增 `lib/systempages.mjs`（字段 schema + 读写）与 `GET/PUT /api/admin/pages?template=` / `PUT /api/admin/pages/template`；`GET /api/admin/pages` 增加 `templatePages`。模板页保存前写修订快照（`pages / template-<id>`），回滚同样写回 JSON。
- 「区块」面板只放全站公共区块（侧栏推广、促销横幅），面板内加说明指向「页面」，避免和单页文案混在一起。
- 侧栏菜单滚动条平时隐藏，滚动或悬停时才淡入一条浅色细条（`#nav` scrollbar + `is-scrolling`）。
- 登录页用户名与密码输入框之间补间距（Token 模式隐藏输入框时不占位）。
- 用户增加邮箱字段：`users.json` 存 `email`（选填，格式校验），用户列表新增邮箱列并可点击发信，编辑表单加邮箱输入。
- 青松站：`data/systemPages.json` → `scripts/json2data.mjs` 生成 `src/data/systemPages.ts`，`index.astro` / `about.astro` / `faq-leave-message.astro` 改为读数据；三页渲染文本与改动前逐字一致（FAQ 20 条问答、首条默认展开不变）。

## v0.4.7 — 2026-12-04（后台界面调整）

- 顶栏左上角品牌图标改用当前项目的 favicon（读站点文件 `favicon`，按 `url` 解析相对路径，取不到时退回抽象标记）；项目切换下拉移到原品牌文字位置。
- 侧栏底部版本行改为 `Intence vX.Y.Z`，版本号前带产品名。
- 「内容」分组菜单重排为：页面、文章、媒体库、分类、评论、工具、联盟、优惠活动、内容类型；四类内容仍留在内容分组下，不并入内容类型面板。
- 文章列表标题改为链接：仅已发布文章可点，新窗口打开前台对应页面（`siteUrl + slug/`），草稿仍是纯文本。
- 页面列表增加数据来源字段 `path` / `component`；组件页面在列表标「组件页面」，编辑页给出说明与「去工具面板」「查看前台」入口，正文为空时提示由组件渲染。
- 页面面板新增「系统页面（只读）」卡片：首页、青松简介、常见问题和留言（写在 Astro 模板里，后台不可编辑，可点开前台）；项目配置提供 `systemPages` 时以配置为准，非青松项目默认不显示。
- 评论 / 留言里的站长评论显示当前启用的管理员展示名（如「涛哥」），旁保留「站长」小字；后台回复的默认署名同步为该显示名。
- `GET /api/project` 增加 `siteFavicon` 字段。
- 表格样式：标题列最小宽度、状态徽标不换行、数据表单元格内边距收紧、slug 允许断行，修复文章列表右侧操作列被裁切、状态徽标竖排换行。

## v0.4.6 — 2026-12-04（修上传目录递归扫描）

- `lib/publish.mjs` 的递归路径拼接修正：原逻辑在 `uploads/2026/12` 这类多层目录下会拼成 `uploads/2026/2026/12` 并静默跳过，导致上传图片没有被纳入发布比对。
- 上传图片现在正确映射到 `public/wp-content/uploads/<年>/<月>/<文件>`；内容 JSON 与已发布文章不受影响。

## v0.4.5 — 2026-12-04（修发布链路的 LF 归一化）

- `lib/publish.mjs` 计算 blob sha 与生成 commit 内容时，按项目 `.gitattributes` 的 `text=auto` 规则把 CRLF 归一化为 LF；上传图片仍按二进制处理。
- 修复 Windows 工作区 / 主机镜像带 CRLF 时，318 篇文章全部被误判为“待发布”的问题。
- 主机已发布文章镜像同步归一化为 LF，发布预览恢复为 0 个差异。

## v0.4.4 — 2026-12-04（发布链路：后台内容一次提交 GitHub 触发 CI）

按 `docs/NEXT-STEPS.md` 第 3 步实现：

- 新增 `POST /api/admin/publish`（仅管理员）：以 Git tree 的 blob sha 比对主机内容与 GitHub main，把差异文件一次 commit，触发现有 Astro CI；支持 `dryRun` 预览，不提交运行时数据。
- 发布范围：项目 `dataFiles` 指定的内容 JSON、已发布文章 md 镜像，以及按配置纳入的上传图片；草稿 JSON、`store.json`、`users.json`、审计/修订日志不提交。
- `lib/github.mjs` 增加递归 tree 读取；新增 `lib/publish.mjs`，设置单次提交的文件数与体积安全上限。
- 后台概览页新增「发布到前台」按钮，显示提交数量与 commit；仅项目配置 GitHub 发布仓库与令牌时显示。
- 修文章只显示 1 篇的问题：已发布文章从 `src/content/articles/*.md` 同步到主机 `data/published-articles/`，后台 `articlesDir` 指向该镜像，`articlesRepoDir` 恢复为仓库路径；草稿仍留在 `data/articles/`。
- 青松 CI / `deploy.sh` 同步已发布文章镜像到主机，避免下次部署覆盖后台编辑。

## v0.4.3 — 2026-12-04（内容数据 JSON 化，后台不再依赖 Astro 源码）

按 `docs/NEXT-STEPS.md` 第 2 步落地：

- 项目配置新增 `dataFiles` 映射，优先指向项目 `data/` 下的内容 JSON；旧 `siteFile` / `dealsFile` 等字段仍兼容。
- 专用数据层改为按文件后缀自动切换：站点信息 / 页头 / 页脚 / 外观区块读写 `site.json` / `promos.json`，分类标签读写 `categories.json` / `tags.json`，优惠 / 工具 / 产品 / 页面分别读写 `deals.json` / `tools.json` / `products.json` / `pages.json`；面板和接口结构不变。
- qingsong 侧新增 `scripts/data2json.mjs`（TS/CSV/md → JSON 一次性迁移）与 `scripts/json2data.mjs`（构建前 JSON → TS/md 回写），`pnpm build` 改为从 JSON 生成源码再构建；CI 把内容 JSON 一并放进 `deploy` 分支，主机端由部署脚本同步到站点 `data/`。
- 本地临时副本验证：16 个接口全部 200，站点 / 导航 / 页脚 / 区块 / 分类 / 优惠 / 工具 / 产品 / 页面写入后结构不变；线上推送与部署待确认。

## v0.4.2 — 2026-12-04（用户体系 bootstrap / tokenVersion / 限流）

按 `docs/DEPLOY-PER-SITE.md` 第 9 节第五步落地：

- **bootstrap 链**：`users.json` 不存在时仍是 token 登录页；token 通过后强制创建第一个管理员（`POST /api/bootstrap`），之后默认用户名密码登录，token 入口收成一行「使用管理 Token 登录」。
- **会话失效**：cookie 带 `tokenVersion`（`v`），改密 / 降级 / 停用时 `v++`，旧 cookie 立即失效；签名密钥不再只依赖 `ADMIN_PASSWORD`（token 模式下它为空）。
- **限流**：密码登录按 IP + 用户名在内存计数，5 次失败锁 15 分钟；token 熵高不限流。
- **硬约束**：不允许删除 / 降级 / 停用最后一个启用的 admin。
- 首屏 token 请求修正：本地有 token 就带 `x-admin-token`，15 天免登录真正生效；bootstrap 完成前即使 token 已认证也会强制弹出创建管理员表单。

## v0.4.1 — 2026-12-04（修 store.json 双写）

按 `docs/DEPLOY-PER-SITE.md` 第 9 节第一步落地「后台唯一写者」：

- 新增内部桥接接口 `POST /api/store/ops`（`x-store-secret` 共享密钥 + 常量时间比对，白名单逐条重放并立即落盘）。Astro 侧 `src/lib/store.ts` 不再写 `store.json`，所有写操作排队投递；队列同时落 `store-ops.json` journal，后台重启期间保留、恢复后 5 秒重试，投递成功清空。
- Astro 读侧改为 mtime 感知，Intence 写盘后自动重载，不再持有永不刷新的进程内快照。
- 部署配置：Intence `.env` 增加 `STORE_SECRET`，Astro `.env` 增加 `INTENCE_STORE_SECRET`、`INTENCE_STORE_URL`（子路径挂载带 `/managercenter` 前缀）。
- 本地临时副本验证双写不再互相覆盖、读侧刷新正常；线上已部署，桥接鉴权 401/200 与积压重试均通过。

## v0.4.0 — 2026-12-04（主机上线：token 鉴权 + 子路径挂载 + 品牌配置）

把 qingsong 主机 `/managercenter/` 线上跑的那份改动**回灌仓库**（此前只存在于部署副本，仓库里没有），并改成不依赖硬编码的形式，本地多项目与线上单实例共用同一份代码。

- **登录方式按环境切换**：服务端 `authMode()` 决定 `token`（配了 `ADMIN_TOKEN`）/ `password`（`ADMIN_PASSWORD` 或 `users.json`）/ `none`（本机开发）。token 模式走 `x-admin-token` 请求头，常量时间比对，与 qingsong 老后台一致；`/api/session` 新增 `authMode` 字段。
- **子路径挂载**：新增 `BASE_PATH`（如 `/managercenter`）。反代原样转发时服务端剥前缀；访问 `BASE_PATH` 不带尾斜杠时 301 补上，避免相对路径资源解析到站点根。
- **前端改相对路径**：`index.html` 的 `style.css` / `app.js` 与 `app.js` 内所有请求（`api/login`、`api/logout`、`api()` 封装）都改成相对路径，从 `/` 打开落到 `/api/*`，从 `/managercenter/` 打开自动落到 `/managercenter/api/*`，**不再硬编码前缀**。
- **登录页**：按鉴权方式切换单 token 输入框 / 用户名密码输入；文案与图标由 `SITE_NAME` / `SITE_TAGLINE` / `SITE_LOGO` 配置（一个站一份 `.env`），不配则用中性文案与抽象标记；token 模式底部有 15 天免登录说明。
- **Unix socket**：新增 `SOCKET`，设置后优先于 `HOST:PORT`；启动前清理残留 socket 文件，监听失败打印明确错误而不是抛栈。
- 部署形态与后续升级方案见 `docs/DEPLOY-PER-SITE.md`（生产一项目一实例、`releases/` + `current`、`intence@.service` 模板）。

## v0.3.1 — 2026-12-04（B0 推送后的界面与数据模型修正）

- **概览与侧栏**：打开后台默认进概览（统计卡 / 最近文章 / 快捷入口）；侧栏项目卡上方保留「当前项目」分组标签，卡内第一项是站名、「概览」小字在站名右边；辅助行显示「项目 id · 发布模式」，顶栏与导航中的「当前项目」文字去掉。
- **菜单**：「用户」移到原「作者管理」的位置（站点信息下面）；作者管理页移除，作者资料在用户页维护。
- **文章编辑器**：右上角「存草稿 / 发布」，已发布变「存草稿 / 更新」；发布日期改为日期时间选择器 + 定时发布开关。本地模式存草稿与预约都只写草稿 JSON，到点由 `publish-due` 写盘，发布时清旧草稿。
- **用户与作者合并**：用户表新增 `name` / `bio`；作者下拉与站点信息「管理」均取用户表，历史 `authors.json` 署名只读兼容。
- **媒体库**：grid / list 切换，默认 grid；列表不再裸放删除键，改「查看」进详情弹窗编辑 title / alt / caption，删除键在弹窗内，引用检查保留。
- **侧栏**：sticky 吸附、可点击折叠（状态持久化，折叠后顶栏展开）；底部固定分割线、查看网站、退出与版本号 v0.3.1；导航区独立滚动。退出从顶栏移到底部，查看网站读取站点配置的 url。

## v0.3.0 — 2026-12-04（B0 上线前补齐四项）

- **媒体库**：新菜单「媒体库」，服务端分页列上传目录、搜索；上传与文章编辑器共用 `lib/upload.mjs`；删前扫描文章 / 页面 / 产品 / 优惠 / 站点信息引用，有引用默认拒绝，`force=1` 才删；文章封面、页面 / 产品 / 优惠图片、站点 logo/favicon 均可「从媒体库选」。
- **SEO**：文章 frontmatter 新增 `noindex` 与 `canonical`，页面新增 `seoTitle`；qingsong 前台 `BaseLayout` 支持 canonical 覆盖，文章布局传 `robots` / `canonicalUrl`，静态页用 `seoTitle` 作 SEO 标题；内容集合 schema 同步放开这些字段。
- **定时发布**：`pubDate` 未来且非草稿 = 已预约，列表有徽标；`GET /api/admin/articles/scheduled` 按时间升序；`POST /api/admin/articles/publish-due` 用 `X-Intence-Cron` 令牌（`INTENCE_CRON_TOKEN` 环境变量），只推到期草稿；主机 cron 与构建触发留到 B 阶段。
- **修订 + 多用户**：文章 / 页面 / 产品 / 优惠保存前快照到 `dataDir/revisions/`（每 slug 留 20 份），历史弹窗带行级 diff 与回滚，回滚前也留快照；`users.json` scrypt 用户表（admin / editor），editor 禁止站点信息 / 外观 / 工具 / 联盟 / 内容类型 / 跳转 / 用户管理并禁止删媒体；写操作记入 `dataDir/audit.log`。

## v0.2.0 — 2026-12-03

从「单个 qingsong 后台」扩成一个工具管多个项目，补齐多数据源与整套内容编辑能力。

**多项目与数据源**
- 项目注册表：`projects.local.json`（本机，不进仓库）/ `projects.json`（示例），顶栏切换项目，每个项目独立数据层。
- Cloudflare D1 适配层（`lib/d1.mjs`、`lib/d1store.mjs`）：评论、404 记录、联盟链接（`manual_links` + `link_hits`）。凭证只从 `tokenEnv` 指定的环境变量读取，不落文件、不进日志。
- 项目清单 `manifests/*.json`：菜单、分组、字段、数据源由清单描述，界面按清单渲染。

**内容编辑**
- 文章：草稿 / 发布两模式（`local` 直接写盘、`github` 走提交），图片上传、导入 MD。
- 优惠活动读写 `deals.csv`；工具目录解析并重生成 `tools.ts`。
- 分类与标签直读站点源文件（`categories.ts` / `tags.ts`），不再依赖 JSON 副本。
- 外观（页头 / 页脚 / 区块）、站点信息、页面、内容类型（CPT 类型管理与记录表）、作者。
- 联盟拆成一个入口两个 tab：联盟产品（本地 `products/*.json`）+ 联盟链接（D1）。

**界面**
- 中英切换全量补全，术语统一为「类目」。
- 类目改点选控件：主类目单选、附加类目多选。
- 统一各菜单的交互口径与空状态。

**安全与稳健**
- 联盟链接全量保存加骤降保护，防止误操作清空线上数据。
- 启动日志与会话接口带上版本号，便于核对线上跑的是哪一版。

**文档**
- `README.md` 改为对外介绍；内部开发过程、站点对接细节拆到 `DEVELOPMENT.md`。

**本版未包含（已在 v0.3.0 / B0 补齐）**
- 媒体库（图片可见 / 可搜 / 可复用 / 删前查引用）。
- SEO 补齐（文章 `noindex`、自定义 `canonical`、页面 SEO 字段打通）。
- 定时发布（`publish-due`，只推 `pubDate <= now` 的草稿）。
- 多用户与版本修订（`users.json`、文章历史与恢复）。

## v0.1.0

首个可用版本：登录、单项目（qingsong）数据层、分类 / 文章 / 页面的基本增删改，浏览器保存写回文件。
