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

---

## 第 1 步：盘点后台 18 个面板，逐项标注数据可达性（只读诊断）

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

**产出**：一张 `docs/DATA-AVAILABILITY.md` 表格，18 行，每行标注数据源、配置字段、本机/线上状态、修复方向。

---

## 第 2 步：确定「数据放哪」——把源码数据导出为 JSON（关键决策）

**目的**：解决第 1 步暴露的根本问题——数据在 Astro 源码里，主机读不到。

**推荐方案**：在 `qingsong-astro/src/data/` 旁边建一个 `data/` 目录作为**唯一数据源**，把这些 TS 里的数据导出成 JSON：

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
4. 部署脚本：`deploy.sh` 增加把 `data/*.json` 同步到主机 `data/` 的步骤

**为什么这样**：后台和 Astro 读同一份 JSON，主机上就有数据了；Astro 源码不用上主机，符合「通用版不需要源码」的共识。

**产出**：JSON 数据文件 + 双向转换脚本 + 部署同步。

---

## 第 3 步：打通「后台改数据 → 前台生效」的链路

**目的**：让线上改内容后能真正上线，否则后台只是摆设。

**三种方式，按推荐排序**
1. **GitHub Actions（推荐）**：后台提供「发布」按钮 → 触发 workflow → 拉取最新 JSON → build → deploy。用户不碰服务器。
2. **本机 build + deploy**：后台在本机跑，改完本地 build 再 deploy（现有流程，最简单）
3. **主机自构建**：主机装 Node + 源码，后台改完直接 build（要求最高，与共识冲突，不推荐）

**要做**
1. 在 Intence 加一个 `POST /api/admin/publish` 接口：接受项目 id，触发构建（webhook 或本地命令）
2. 前端加「发布」按钮，显示构建状态
3. 验证：改一条站点信息 → 发布 → 前台看到新内容

**产出**：可用的发布链路。

---

## 第 4 步：把内容类型收敛到统一引擎

**目的**：实现你的核心想法——优惠/工具/产品/联盟链接都是内容类型，一套 CRUD。

**要做**
1. 用现有 `lib/contenttypes.mjs` 定义 4 个内容类型：
   - `deals`（字段：id, title, campaign, coupon, link, start_date, end_date, content, image）
   - `tools`（字段：slug, name, category, url, description, tags...）
   - `products`（字段：slug, name, brand, price, affiliate_url, image_url...）
   - `affiliate-links`（字段：slug, title, url, note；点击计数单独存）
2. 后台 `manifest.json` 把这些面板的 `kind` 改成 `content-type`，统一用 `renderContentTypes`
3. 删除独立模块 `lib/deals.mjs`、`lib/tools.mjs`、`lib/products.mjs` 及对应路由
4. 数据迁移：现有 TS/CSV 数据 → content-types JSON

**验收**：后台不再有 deals/tools/products 独立面板，全部在「内容类型」下；增删改查都能写回 JSON 并反映到前台。

---

## 第 5 步：站点信息 / 分类 / 标签也纳入内容类型

**目的**：让所有内容数据都用同一套机制，彻底告别 `site.ts` 这种源码依赖。

**要做**
1. `site.json` 拆成内容类型：`site`（单例）、`nav`（数组）、`footer`（数组）、`socials`（数组）
2. `categories.json` / `tags.json` 也注册为内容类型
3. Astro 组件全面改为从 JSON 读
4. 删除 `lib/appearance.mjs`、`lib/taxonomy.mjs` 等专用模块

**验收**：关掉所有专用模块，后台靠 `contenttypes` 一个引擎管全部内容数据。

---

## 第 6 步：抽通用模板（这时才做通用版）

**前提**：第 1-5 步在青松站跑通，后台能完整管理本站数据并投入生产。

**要做**
1. 建 `intence-template` 仓库：Astro 静态站 + Intence 后台 + JSON 数据 + schema + 一键部署脚本
2. 提供 `intence init` 脚手架
3. 写 `CONTRACT.md` / `AGENTS.md`：给 AI 看的简明数据契约
4. 发布 v1.0.0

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

- [ ] 第 1 步：盘点 18 个面板数据可达性
- [ ] 第 2 步：源码数据导出为 JSON
- [ ] 第 3 步：打通发布链路
- [ ] 第 4 步：业务内容收敛到内容类型
- [ ] 第 5 步：站点信息/分类/标签也纳入
- [ ] 第 6 步：抽通用模板
