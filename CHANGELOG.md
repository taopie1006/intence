# 版本记录

版本号以 `package.json` 为准，发布时同步打 tag（`v0.2.0`）。0.x 阶段按「一批功能 = 一个次版本」走，修 bug 走修订号。

## v0.3.0 — 2026-12-04（B0 上线前补齐四项，尚未提交 / 发布）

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
