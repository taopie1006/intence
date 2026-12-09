# 通用版能力基线与两站功能沉淀

> **范围原则（2026-12-09 用户明确）**：通用版是所有通用能力的超集。真实实例可以因站点自建类型（优惠 / 工具 / 联盟等）而菜单更多，但不能少于通用版；不能因为某站暂时没有对应数据源，就把通用能力判成「不适用」。
> 定稿：2026-12-09。目标：用仓库内的空白模板（`examples/minimal-astro/`）固定 Intence 通用版「必须具备什么」，
> 再把 qingsong / HouseScenery 已经跑通、且确实实用的功能按优先级沉淀进来。
> 这是**范围文档**，不是实施记录；具体改造一次只做一件，按 `NEXT-STEPS.md` 推进。

## 1. 数据剥离现状（已成立，不用再做）

三份数据互不相干，Intence 只是**通过配置读取**：

| 来源 | 位置 | 是否进 git |
|---|---|---|
| 通用代码 + 空白模板 | `D:/Tao/WorkBuddy/Intence`（仓库根 `data/` 为空；`examples/minimal-astro/data/` 是空结构） | 是 |
| qingsong 数据 | `D:/Tao/WorkBuddy/qingsong-astro/data/`、`src/content/articles/`、上传目录 | 否（前台仓库自己管） |
| HouseScenery 数据 | `D:/Tao/Documents/Cloudflare/HouseScenery_workerstatic/`（源码 JSON/MD）+ Cloudflare D1（运行时数据） | 否 |

本机 `projects.local.json`（已 ignore）把两个项目的 `dataDir` / `articlesDir` / `dataFiles` / `d1` 分别指向各自位置；
仓库 `projects.json` 只留一个 `demo` 项目指向空白模板。切项目读的是本机/主机文件系统路径，不是 HTTP 抓站；
令牌只从环境变量读。

## 2. 空白模板固定的通用能力基线

`examples/minimal-astro/manifest.json` 里 `enabled:true` 的 15 个面板，就是通用版的**必选项**：

| 分组 | 面板 | 说明 |
|---|---|---|
| 当前项目 | 站点信息 `config-site`、用户 `system-users` | 单例配置 + 自带用户表 |
| 内容 | 页面 `content-pages`、文章 `content-articles`、媒体库 `content-media`、分类 `content-taxonomy`、评论 `content-comments`、内容类型 `content-types` | 自带内容：长正文走 MD，其余走 JSON；分类含类目 + 标签两个 tab |
| 外观 | 样式 `appearance-style`、页头 `appearance-header`、页脚 `appearance-footer`、区块 `appearance-blocks` | 样式只给语义色 + 字体栈；区块由清单 `blocks[]` 声明，站点自己填 |
| 系统 | 跳转规则 `system-redirects`、404 记录 `system-notfounds`、代码统计 `system-codes` | 运行时数据落 `store.json` / `code.json` |

配套的代码能力（面板未必有独立菜单，但通用版要具备）：文章草稿 + 定时发布 + 修订回滚、多用户与审计、
媒体上传与引用统计、发布到前台（`POST /api/admin/publish`）、自升级、概览访客统计与统计排除 IP、项目切换与导入/关闭（见 2.0）、左上角按部署形态分两路（多项目/本地可写→项目下拉，单项目/线上不可写→图标+站点名直连前台首页）。

### 2.0 项目管理（导入 / 关闭项目）

项目是**指向外部目录的指针**，不是副本：导入只往 `projects.local.json` 写路径，数据目录、文章目录、
前台源码全部原地读写，不复制不搬动。

- 左上角项目下拉（自绘菜单，不再是原生 `select`）：切换项目、每项右侧 `✕` 关闭、底部「导入项目」、右上角 `✕` 关闭菜单。
- 「关闭项目」只从注册表删掉这条指针，磁盘上的东西一律不动；确认框里会显示数据目录路径，方便以后重新导入。
- `locked: true` 的项目（预览用的 `demo`）不给关闭按钮，服务端也拒绝删除；最后一个项目不许删。
- 导入流程：`GET /api/admin/projects/browse`（列子目录）→ `GET /api/admin/projects/scan?dir=`（扫结构，
  返回草稿 + 每项「看到了什么」的证据）→ 用户确认/改名改 id → `POST /api/admin/projects` 写注册表。
  扫描认 `data/`（运行时）与 `src/data`、`static/data`（内容 JSON）分开，内容文件不在 `dataDir` 里时写绝对路径。
- 写盘后热加载注册表并清掉该项目缓存，**新增项目不用重启**；默认项目被关掉时顺延到第一个剩余项目。
- 主机上 `shared/projects.local.json` 归 root，服务账号写不进去，接口会返回明确的不可写错误；
  且两个实例各只有一个项目，「至少保留一个」也会挡住关闭。这个能力实际是给本地通用版用的。


### 2.1 通用数据集（`kind: "dataset"`）

清单只能声明「有个面板」，声明不了「怎么画」，所以站点特有的只读表格以前只能靠打补丁。
现在清单项加 `kind: "dataset"` + `dataset`（数据集 id）即可，渲染走通用只读表格：

```json
{ "slug": "system-members", "name": "前台会员", "nameEn": "Members",
  "kind": "dataset", "dataset": "members", "parent": "system-users", "enabled": true }
```

- **`parent`：挂到已有面板里当一个内页 tab**。声明 `parent` 的项不进侧栏菜单，而是出现在父面板标题下方的
  tab 条里（第一个 tab 是父面板自己）。前台会员属于用户，就不该跟「用户」平级占一条菜单。
  父面板被禁用时子项一起不显示；父面板对编辑角色受限时，子项跟着受限。
  不写 `parent` 就是独立菜单项。

- **定义在服务端**：`lib/datasets.mjs` 里每个数据集给出 `id`、`columns`、`list()`；SQL 只写在代码里，
  清单里只有 id，不出现表名 / 字段 / 站点名。
- **列定义**：`{ key, label, labelEn, render? }`，`render` 是前端 `DATASET_CELLS` 的渲染器名
  （`text` / `number` / `date` / `member` / `favorites`），认不出就按纯文本画。
- **接口**：`GET /api/admin/dataset/<id>` 返回 `{ dataset, columns, items, total }`；项目不支持该数据源
  （文件源）或没声明这个 id 时返回 `{ items: [], total: 0 }`，不报 400 —— 面板靠清单开关，切项目不该变错误页。
- **界面**：`public/app.js` 的 `renderDataset` 在 `switch (item.slug)` 之前接管，通用表格 + 按 id / name
  子串搜索；站点相关读法一律留在服务端。
- **默认关**：通用清单不带任何数据集项，站点在自己的清单里开。

## 3. 三站功能对照

图例：✅ 在用｜⚠️ 有代码/能力但未作通用默认｜— 无／不适用

| 能力 | 通用基线（空白模板） | qingsong | HouseScenery | 判断 |
|---|---|---|---|---|
| 站点信息 / 页头 / 页脚 | ✅ | ✅ | ✅（`appearance.map` 映射字段名） | 通用必备，字段映射是配置，不是代码 |
| 样式（语义色 + 字体） | ✅ | ✅ | ✅ | 通用必备；具体色值由各站自己填，不预设 |
| 页面（MD） | ✅ | ✅ | ✅（`blockPages` 字段式编辑） | 通用必备；字段式编辑是增强项 |
| 文章（MD + 草稿 + 定时 + 修订） | ✅ | ✅ | ✅（`fields.article` 映射） | 通用必备；字段映射是配置 |
| 媒体库 | ✅ | ✅ | ✅ | 通用必备 |
| 分类（类目 + 标签） | ✅ | ✅ | ✅（文章分类 + 产品分类树两套） | 通用必备；第二套分类走 `taxonomy?scope=affiliate` |
| 评论 | ✅ | ✅ | ✅（D1） | 通用必备，数据源可切 |
| 用户 | ✅ | ✅ | —（`ADMIN_TOKEN`） | 通用必备；站点可选择不用 |
| 内容类型引擎 | ✅ | ✅ | —（未启用） | 通用必备；站点自定义内容都走这里 |
| 跳转规则 | ✅ | ✅ | ✅（`public/_redirects` 文件） | 通用必备，数据源可切 |
| 404 记录 | ✅ | ✅ | ✅（D1） | 通用必备，数据源可切 |
| 代码统计 | ✅ | ✅ | ✅ | 通用能力，实例默认都要有；具体接入状态记在站点自己的文档里 |
| 优惠活动 | — | ✅ 单 JSON | ✅ 多文件目录、CSV 为源、后台只读 | **站点自定义内容**，不进通用代码；引擎已支持三种存储 |
| 工具 | — | ✅ | — | 同上 |
| 联盟产品 / 链接 | — | ✅ 单 JSON + `store.json.links` | ✅ 多文件目录 + D1 + 点击统计 tab | 同上；点击统计是运行时数据的通用视图 |
| 留言 | — | — | ✅ D1 | **实用、建议沉淀**（见下） |
| 点击统计 | — | ⚠️ `store.json.clicks` 有数据无面板 | ✅ 联盟内第三个 tab | **实用、建议沉淀** |
| 字段式区块页编辑 | — | — | ✅ `blockPages` | **实用、建议沉淀** |
| 统计排除 IP / 访客统计 | ⚠️ 代码有 | ✅ | —（无埋点） | 通用能力，保留 |
| 一键升级 / 自动更新 | ⚠️ 代码有 | ✅ | ✅ | 通用能力，保留 |

## 4. 建议沉淀到通用版的实用功能（按优先级）

不改变「通用代码里不出现站点内容类型名」这条底线。以下都是**机制或视图**，不是具体栏目数据。

1. **留言（`messages`）面板通用化** — 高
   - 现状：只有 D1 项目能用（`store.listMessages`），文件源项目返回 400。
   - 建议：在 `lib/store.mjs` 增加 `messages` 一套（落 `store.json.messages`，结构对齐 D1 的 id/status/created），
     面板按数据源自动走 D1 或文件。HouseScenery 的留言继续按现状保留，不加邮件通知。
   - 空白模板默认不启用，站点按需在 manifest 里开。

2. **点击统计作为通用视图** — 高
   - 现状：qingsong 的 `store.json.clicks` / `redirectClicks` 有数据但无面板；HS 把 `link_hits` 放在联盟第三个 tab。
   - 建议：做成一个可配置的「点击统计」tab，读 `store.json.clicks` 或 D1 `link_hits`，列固定为标识 / 命中 / 最近。
     不做独立菜单（用户已明确不要独立点击面板），数据全表显示不截断。

3. **字段式区块页编辑（`blockPages`）进入通用能力** — 中
   - 现状：HS 用它编辑首页 / About / Picks by Room 的结构化 JSON 分节，代码在 `server.mjs` 与 `app.js` 里是通用的，
     只是数据来自项目配置。
   - 建议：抽成通用的「区块页」面板能力：站点在 `projects.local.json` 声明 `blockPages`（文件、section、字段表），
     后台自动渲染表单；空白模板默认给一个空声明示例。

4. **数据源适配继续收敛** — 中
   - `fields.article` / `fields.page` / `appearance.map` / `dealsFieldMap` / `redirectsFile` 已经是配置驱动，保持。
   - 内容类型引擎的三种存储（单 JSON / 多文件目录 / `store.json.links`）已覆盖两站差异，不再加专用模块。
   - 注意旧坑：绑定已有文件的类型创建时不能初始化空记录文件，否则清空原数据。

5. **发布、定时发布、修订、审计、访客统计、自升级** — 保持通用，不重复造
   - 这些已经是通用版代码能力，空白模板的 manifest 没有独立菜单，但概览与文章编辑里要用。

## 5. 明确**不**沉淀进通用版的东西

- 优惠活动 / 工具 / 联盟产品 / 联盟链接的**名字、字段、数据文件**：站点自己在「内容类型」里建，绑现有文件。
- HouseScenery 的品牌色 / logo / 会员 tab 补丁：只在主机 `shared/` 的定制脚本里，不进通用源码与 `site.json`。
- qingsong 的 GTM / 统计脚本内容：站点自建代码放 `data/code.json`，通用版只提供编辑框。
- D1 的具体表结构：通用版只认 `source: "d1"` 和 API，不把 HS 的表名写死到通用代码。

## 6. 下一步（一次一件）

1. 先做第 1 项「留言面板通用化」，本地空白模板 + 两站配置各验证一次。
2. 再做第 2 项「点击统计通用视图」。
3. 第 3 项「字段式区块页」改动较大，单独一个对话做。
4. 每完成一项回到本文档更新状态，并同步 `docs/NEXT-STEPS.md`。
