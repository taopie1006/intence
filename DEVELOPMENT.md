# 营务司 · 开发指南（内部）

这是 Intence 的**内部开发文档**，记录开发过程、具体站点的对接细节、参考代码位置、待办清单。对外文档见 `README.md`。

名称对外只用 **Intence**，「营务司」仅内部称呼。本文件是内部文档，所以沿用「营务司」。

## 一句话

一个本地/自托管的网页后台，浏览器打开，填表改内容，点保存直接写回项目文件。不接入数据库（除非站点本身用数据库），不部署到公网 CDN，不照搬 CMS 的多级结构。

## 定位与边界

> **优先级：先让自己两个站用起来，通用化以后迭代。** 不为了通用提前做"创建内容类型 / 创建区块"这类配置界面，先把清单写死跑通。工具结构上保持零站点知识，通用能力自然保留，但不额外投入。

| 站 | 前台 | 后台 | 本轮范围 |
|---|---|---|---|
| qingsong | 自有主机（国内访问需要） | 主机，复用 `/managercenter/` 路径 | **先跑通** |
| housescenery | Cloudflare Worker（不搬回主机） | 同一台主机，数据源走 Cloudflare 接口 | 之后接 |
| susilky | CF Worker + 商店 | 已有完整后台 | **不并入**，只做参考 |

- 三个站的**差异靠清单补**，共用同一份工具代码。
- qingsong 现有 `managercenter` 后台**停用**，功能全部搬进 Intence。
- susilky 不迁移：其商店逻辑与系统不共用，工作量不划算。只借用能用的代码与界面思路。

## 一个工具，多个项目

Intence 不塞进任何站点项目里，独立运行。顶栏下拉切换"当前项目"，切到哪个项目，就读写那个项目的数据文件——**一个代码管多个站**。

- 项目注册表：`projects.json`（进仓库的示例）+ `projects.local.json`（本机真实路径，不进仓库，优先）。
- 每个项目配 `id` / `name` / `dataDir`（该项目的 store.json 所在目录）/ 可选 `manifest`（项目自己的清单）。`enabled:false` 的项目菜单里不显示。
- 数据层 `lib/store.mjs` 是工厂模式，每个项目一个实例，互不串数据。
- 加新项目：在注册表里加一项即可，不用改代码。

**职责边界**：Intence 只管把数据写回项目目录，**不碰部署**。写好之后各项目自己 push / 构建 / 部署（qingsong 走 GitHub → 主机定时 pull → 自动构建）。注意 qingsong 的 `data/store.json` 含评论邮箱 IP，本来就不进 git、不走 GitHub 部署；Intence 写的是主机本地数据，跟代码部署是两条路。

## 信息架构（已定，不再改）

```text
当前项目
  概览              ← 回欢迎页
  站点信息          ← 站名 / 作者 / 网址 / logo 等

内容
  文章        [MD]   文章信息 + 正文；字段含分类 / 标签 / 日期 / 状态（draft）
  页面        [MD]
  内容类型    [多 Tab]  自定义内容类型入口
    ├ 优惠活动
    └ 联盟             参考 susilky 的链接管理
  工具        [JSON]  原「工具目录」
  分类        [JSON 树]
  标签        [JSON]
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

- **分类**是统称（taxonomy），下面两种：**类目**（category，树形）和**标签**（tag，平铺）。菜单叫「分类」，进去两个 tab。以后加品牌、系列也是加 tab。
- **内容类型**是自定义内容（相当于 WordPress 的 CPT）的统一入口，优惠活动和联盟先放进去，用 tab 分。工具暂时独立，后面看情况是否并入。要留出自建内容类型的能力，但**第一版不做创建界面**——先在自己站上把清单写死跑通。
- **区块**不是固定的一两个。外观下的「区块」是站点的区块管理器，所有区块都在这里管，具体有哪些区块按站点需求由清单决定。侧栏推广、活动横幅只是 qingsong 当前的两个例子。
- 取消原「设置」分组和「文章默认值」独立项。默认值在文章编辑里处理。
- slug 一律短横线：`config-site`、`data-deals`、`block-header`。菜单只显示名称 + 类型标签，slug 只在详情页显示，用于定位和直达链接。

## 技术约定

- Node 24 + 普通 HTML / CSS / JS，本地服务只绑 `127.0.0.1`。
- 不引入框架、不引入数据库。长正文用 MD，其余一切用 JSON，config 也用 JSON。
- 数据源做成可切换：`file`（qingsong）/ `d1` 或 `api`（housescenery）。换数据源只改配置，不重写后台。
- MD 编辑器 = **源码 + 预览**，不做所见即所得，避免表格 / `|` 换行 / CTA 链接被改坏。
- 界面：现代、清晰；三组菜单用浅灰小标题、不折叠；中英切换只影响后台界面语言，与站点语言无关。

## 部署

- 代码推 GitHub，主机 pull；本地不必常驻服务。
- qingsong 复用现有 `/managercenter/` 路径，不新开子域名。
- 公网访问要加登录：一个密码存环境变量，输一次 cookie 记住，不做用户系统。
- qingsong 的 `data/store.json` 含评论邮箱与 IP，**不进 GitHub 仓库**。主机 pull 的是工具代码，数据文件本来就在主机项目目录里。

## 当前状态（2026-12-03）

第一步已完成：老后台能用的部分已搬进 Intence，独立跑起来，浏览器里能增删改、保存写回文件。

- `server.mjs`：静态服务 + 登录（密码 cookie）+ `/api/admin/*` 接口，逻辑搬自老后台 `[...path].ts`。
- `lib/store.mjs`：数据层，从 `store.ts` 逐行搬成 JS，数据格式完全一致。
- `public/`：清单驱动的菜单 + 四种数据类型的编辑界面，中英切换。
- `data/store.json`：**本地副本**，从 qingsong 复制，不进仓库。
- **多项目**：项目注册表 + 顶栏切换，每项目独立数据层。`projects.local.json` 指向真实项目目录（不进仓库）。

界面默认中文；i18n 结构已就位（中英 key 都在），英文文案留到之后补全。

已接通（菜单里可见）：

| 项 | 接口 | 能做什么 |
|---|---|---|
| 评论 | `/api/admin/comments` | 按状态筛选、通过 / 标垃圾 / 站长回复 / 删除 |
| 联盟 | `/api/admin/links` | 表格编辑、增删行、搜索、JSON/CSV 导入、全量保存 |
| 跳转规则 | `/api/admin/redirects` | 增删改，显示命中次数 |
| 404 记录 | `/api/admin/notfounds` | 查看、删除、批量清理 |

未接通（清单里 `enabled:false`，菜单不显示）：站点信息、文章、优惠活动。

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

## 主机部署

1. 代码推 GitHub；主机 `git pull` 到部署目录（如 `/var/www/Intence`）。
2. 主机上放 `.env`（不进仓库），至少设 `ADMIN_PASSWORD`。`DATA_DIR` 指向 qingsong 真实的 `data/` 目录。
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
4. 复用 qingsong 的 `/managercenter/` 路径：在 OLS/Nginx 把该路径反代到 `127.0.0.1:43210`。`HOST` 保持 `127.0.0.1`，不新开子域名。
5. pull 只更新工具代码，`data/store.json` 是主机本地文件，不会被覆盖。

## 下一步（开工顺序）

1. ~~主机可跑：登录、启动脚本、数据源适配层~~ ✅
2. ~~按新架构重写清单~~ ✅
3. ~~接通评论、联盟、跳转、404~~ ✅
4. ~~一个工具多个项目：项目注册表 + 顶栏切换~~ ✅
5. ~~打通 qingsong 真实数据~~ ✅
6. ~~接通文章（MD 源码+预览，草稿/发布）~~ ✅
7. ~~文章编辑器图片上传 + 导入 MD~~ ✅
8. ~~接通优惠活动（直接读写 deals.csv）~~ ✅
9. ~~接通精选工具（工具目录 tools.ts）~~ ✅
10. housescenery 接 D1 数据源（之后）。
11. 英文文案补全（i18n 结构已就位）。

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

## 参考代码

- susilky 后台：`D:/Tao/Documents/Cloudflare/SuSilky/src/worker/`（反代、鉴权、CSRF、cookie 处理可借）
- housescenery 后台：`D:/Tao/Documents/Cloudflare/HouseScenery_workerstatic/src/worker/`（D1 读写方式参考）
- qingsong 老后台：`D:/Tao/WorkBuddy/qingsong-astro/src/pages/managercenter.astro`（要搬的功能）
