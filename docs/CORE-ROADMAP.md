# Intence 通用化路线图（已废弃）

> **⚠️ 本文档已废弃（2026-12-04）**：其「插件化」方案已被明确否定。
> 请改用 [`docs/NEXT-STEPS.md`](NEXT-STEPS.md)：先让青松站后台数据齐全并投入生产，
> 业务内容收敛到统一「内容类型」引擎，不写插件。本文仅作历史记录保留。

> 原目标：在**不影响青松站线上运行**的前提下，把 Intence 从「青松专用后台」拆成「通用核心 + 站点插件」。
> 原则：青松主线（main）永远保持可上线状态；所有通用化改造在 `core` 分支进行，验证通过再谈合并/发布。

## 为什么这样排

「先让青松上线」和「把项目独立出来」不冲突，但必须**物理隔离**：

- 上线逼出真正需要的能力，是目前所有设计的验证来源；
- 独立要求剔除站点专有内容，两者同时在一个分支做会互相破坏。

所以：main 冻结为青松生产分支，core 分支做减法，青松专有能力最后以插件形式回挂。

## 现状盘点（2026-12-04）

### 通用核心（保留）
- `lib/users.mjs` 用户/鉴权/tokenVersion
- `lib/appearance.mjs` 站点外观/导航/页脚
- `lib/taxonomy.mjs` 分类体系
- `lib/contenttypes.mjs` 内容类型
- `lib/articles.mjs` / `lib/pages.mjs` / `lib/revisions.mjs` / `lib/audit.mjs`
- `lib/media.mjs` / `lib/upload.mjs` 媒体
- `lib/store.mjs` 评论 / 链接 / 跳转 / 404（JSON 唯一写者）
- `lib/github.mjs` 发布

### 青松 / 站点专有（剔除或插件化）
| 能力 | 代码 | 数据依赖 | 去向 |
|---|---|---|---|
| 优惠活动 | `lib/deals.mjs` | `dealsFile`（deals.csv） | 插件 |
| 工具目录 | `lib/tools.mjs` | `toolsFile`（tools.ts） | 插件 |
| 联盟产品 | `lib/products.mjs` | `productsFile` / `productsDir` | 插件 |
| 联盟链接 | `lib/store.mjs` 的 links + D1 | `projects.local.json` 的 d1 配置 | 插件 |

### 已具备的扩展点
- `manifests/housescenery.json` 已验证 manifest 思路可行（菜单项 + API + 数据源声明）
- `projects.local.json` 已支持 per-site 数据源与 `manifest` 字段
- `core` 的第一阶段就是**纯减法**，不引入新架构，风险最低

---

## 阶段 1 · 做减法（core 分支）

**目标**：得到一个只含通用能力的后台，能独立启动、核心 CRUD 正常。

**动作**
1. 从 `main` 建 `core` 分支；线上 main / v0.4.2 不动。
2. 删除 `lib/deals.mjs`、`lib/tools.mjs`、`lib/products.mjs`。
   - `lib/tsdata.mjs` 先保留（可能被其他 TS 数据层复用），阶段 3 再评估。
3. `server.mjs` 移除 `deals`、`tools`、`products` 三组子路由。
4. `public/app.js` 移除对应导航项、面板、i18n 文案。
5. `projects.local.json` 模板去掉 `dealsFile` / `toolsFile` / `productsFile` / `productsDir`。
6. README / CHANGELOG 注明 core 分支定位。

**验收**
- `node --check server.mjs` 通过；
- 本地起临时实例：登录、文章、页面、媒体、用户、评论、链接、跳转、404 全部可用；
- 无任何 deals/tools/products 菜单或接口残留。

---

## 阶段 2 · init 脚手架

**目标**：别人拿到项目，一条命令得到可运行的最小站，不用猜数据格式。

**动作**
1. 新增 `bin/init.mjs`（或 `npm run init`）。
2. 生成最小目录：
   - `.env`（HOST/PORT/ADMIN_TOKEN 占位）
   - `projects.local.json`（单项目默认配置）
   - `data/store.json`（空但结构完整）
   - `data/contenttypes/`（默认 article）
   - `data/taxonomy/`（空分类）
   - `data/site.json`（站点外观）
   - 一篇示例文章草稿
   - `.gitignore`
3. 命令末尾打印「下一步：启动服务 / 打开后台 / 创建管理员」。

**验收**
- 在全新空目录运行 init，然后能直接启动服务并用 token 登录；
- 示例文章在后台可见。

---

## 阶段 3 · 插件化

**目标**：青松专有能力以插件形式回挂，core 本身保持纯净。

**动作**
1. 定义插件 manifest schema（复用 `manifests/*.json` 的 `items` 结构）：
   - 插件名 / 版本
   - 菜单项（含 group、api、source）
   - 数据文件声明
   - 需要的额外路由模块
2. `server.mjs` 启动时扫描 `plugins/`，登记路由与菜单。
3. 把 deals / tools / products / affiliate 抽成 `plugins/qingsong/`。
4. 青松部署 = core + qingsong 插件；通用部署 = core 裸跑。

**验收**
- 裸 core：后台没有联盟/优惠/工具菜单；
- 装 qingsong 插件：菜单与数据读写恢复到当前线上水平。

---

## 阶段 4 · 契约工具化

**目标**：让「懂原理才易用」变成「工具引导就能用对」，尤其方便 AI 生成数据。

**动作**
1. 为每个 JSON 数据文件提供 schema（contenttypes / site / taxonomy / store）。
2. 新增 `intence validate`：逐文件校验，报错定位到「文件 + 字段 + 期望格式」。
3. 写 `CONTRACT.md` / `AGENTS.md`：给 AI 看的简明数据契约与示例。
4. 后台表单尽量由 contenttype schema 生成，减少硬编码字段。

**验收**
- 故意写坏一个 JSON 字段，validate 能指出具体位置和修复建议；
- AI 依 CONTRACT.md 生成的内容能通过 validate。

---

## 阶段 5 · 双轨发布

**目标**：通用版独立发布，青松继续稳定。

**动作**
1. 当前仓库先打 `v0.7.0`（2026-12-10 已发，契约草案），后台评审改动走 `v0.7.x`；
   不发 `v1.0.0`，从 `v0.9` 起做正式独立版并公开。
2. README 写两条路径：
   - 开发者：init → 扩 contenttype/theme → 本地预览 → 部署
   - 普通用户 + AI：AI 生成 JSON → validate → 预览 → 部署 → 需要互动再启用后台
3. 青松主线保持 main，通过插件机制消费 core 更新，不强制升级。

**验收**
- 通用版从零部署成功；
- 青松线上无回归。

---

## 执行纪律

- 每个阶段单独提交、单独验证，不跨阶段混改；
- 青松线上版本只在 main 发布，core 分支的改动**不直接上线**；
- 阶段 3 之前不碰线上配置；
- 每阶段结束更新本文档的验收勾选状态。
