# AGENTS.md — Intence 维护者 / AI 接手说明

> v0.7 草案：2026-12-10 起草，随 v0.7.x 更新；2026-12-15 第 7a 步去站点痕迹后重写，7b 完成时同步进度（当前 v0.7.11）。
> 口径优先级：**`CONTRACT.md` > 本文 > `CHANGELOG.md`（历史条目不动）**。
> 用途：换模型、换会话还能接上。先读本文和 `CONTRACT.md`，再动代码。
> 版本口径：当前 v0.7.x 改后台；**不发 v1.0.0**，大致可用后从 v0.9 起做正式独立版并公开。
> 许可：AGPL-3.0-or-later；仓库已公开，贡献流程见 `CONTRIBUTING.md`。

## 1. 当前进度（第 7 步进行中，7a/7b 完成，待 7c）

- 第 0–6 步完成：数据剥离、发布链路、内容类型引擎、通用模板（主仓 `template/`，原独立模板仓并入）、`intence init` 脚手架、17 项基线清单与契约文档。
- **第 7 步：去站点痕迹（做成真正独立的项目）**
  - **7a 文档与样例：已完成（2026-12-15）**。有效口径已并入 `CONTRACT.md` 第 7 节与本文；网站相关的旧文档、旧开发记录一并清除，仓库只保留 `README.md`、`CONTRACT.md`、`AGENTS.md`、`docs/DEPLOY-PER-SITE.md`、`CONTRIBUTING.md`、`LICENSE`、`CHANGELOG.md`。
  - **7b 代码层抽象：已完成（2026-12-15，v0.7.11）**。`lib/adapters.mjs` 新增 `tsAdapter`（读 `(export) const X: T[] = [...]`，只替换数组字面量，类型定义 / 注释 / 其它导出原样保留；同文件其它 const 用 `sections` 一并读写）；`lib/contenttypes.mjs` 的 `STORAGE_KINDS` 放行 `ts`（`storage.file` + `storage.varName`）并支持可选树形视图 `type.tree = { section, format: 'nodes' | 'groups' }`（自动登记 `sections`，写入前校验重复 / 空值；`nodes` 键默认 slug / name / children，可用 `idKey` / `labelKey` / `childrenKey` 改名）；`lib/collections.mjs` 的 `rawToRow` 在无 `fieldMap` 时也带 `_group`，修正分组目录写回；`lib/store.mjs` 补 `listLinkHits()` 让 `/api/admin/clicks` 对文件源与 D1 同形可用；后台「内容类型」设置新增数据绑定（存储类型 / 文件 / 目录 / 变量名 / itemKey / groupKey / 只读）与树形视图配置，记录页支持树编辑并随记录通过 `patch` 一起保存。旧模块仍保留到 7c。
  - **7c 删除与收尾：未开工**（7b 已验证：临时目录测过 ts 存储/分组目录/树校验/clicks 接口，无头浏览器测过内容类型面板）。`lib/deals.mjs`、`lib/products.mjs`、`lib/tools.mjs` + `server.mjs` 路由 + `public/app.js` 面板 + `i18n` / constants 仍带站点类型名；**7c 前不许删这三个模块**：两站线上仍从本仓发版升级，删了会变成菜单在、点开 404。7c 要做：删 `lib/deals.mjs` / `lib/products.mjs` / `lib/tools.mjs` 及 `server.mjs` / `public/app.js` / `i18n` / constants 对应分支；`bin/strip-site-specific.mjs` 规则表退役；删 `scripts/` 下站点运维子目录（删前确认两站的补丁链另有落点）；**先定两站升级路径**（各冻结带这些模块的分支，或各站在清单里改成自建内容类型走本步通用能力）。
  - 验收（整步 7 完成后）：全文检索旧站点名、旧后台入口前缀与站点内容类型词，只剩 `CHANGELOG.md` 历史条目（若 7c 已删站点脚本则无其它残留）。
- **第 8 步：菜单顺序对齐核心（用户暂缓，未开工）**
  - 现象：站点清单里核心新增项总落在组末尾、站点专有项夹在中间，与 demo 基线顺序不一致。根因两条：① `public/app.js` 的 `renderNav()` 组内顺序直接照抄 `manifest.items` 数组顺序，只有 4 个组名按 `GROUP_ORDER` 排；② `withAppPanels()` 只补集合（缺则 push、禁用改启用、旧 slug 就地替换），从不移动已有项。
  - 候选方案（动手前先问用户）：**A** 在 `withAppPanels()` 做顺序收敛，基线项按基线顺序重排、站点项插到前一个最近基线项之后；**B** 清单加显式 `order` 权重；**C** 零代码，手工重写某站清单顺序。选 A/B 属于新增口径，先写进 `CONTRACT.md` 再动手。
- 待处理：主仓组装的 `_intence/` 仍靠 `bin/strip-site-specific.mjs` 在组装时剥离；CF Pages 上线路径归 v0.9 正式独立版。
- `public/manifest.json` 仍是历史线上站点在用的默认清单（带站点专有项），**别当成模板清单改**；模板与基线以 `examples/minimal-astro/manifest.json` 为准。

## 2. 目录职责

| 位置 | 职责 | 改它之前 |
|---|---|---|
| `server.mjs` | HTTP 路由、登录、会话、项目解析、首屏注入 | 先确认接口是否多站共用；改完本地临时副本验证 |
| `lib/*.mjs` | 每类数据的数据层与通用引擎 | 数据形状以 `CONTRACT.md` 为准；新增能力不能带站点类型名 |
| `public/app.js` / `style.css` / `i18n/index.js` | 后台前端，无构建 | 改静态资源必须同时升 `package.json` version（immutable 缓存） |
| `public/manifest.json` | 历史线上站点的默认清单 | 通用模板不要从它复制；基线清单是 `examples/minimal-astro/manifest.json` |
| `examples/minimal-astro/` | 通用能力基线的演示模板 | 只放示例内容与空运行时数据；真实站点数据不进仓库 |
| `template/` | 官方站点模板（薄前台 + 契约；`intence init` 复制它，原独立模板仓并入） | 改它后要重新验证 `intence init` 产物与 `npm run build` |
| `projects.json` / `projects.local.json.example` | 注册表与样例配置 | 本机真配置 `projects.local.json` 已 gitignore |
| `docs/DEPLOY-PER-SITE.md` | 按站点部署、升级、回滚 | 不写具体站点与主机信息 |
| `bin/intence.mjs` / `bin/strip-site-specific.mjs` | 脚手架与组装期剥离（7c 前保留） | 只改 `_intence/` 副本，不动主仓源码 |
| `scripts/` | 升级 / 主机脚本；其中站点运维子目录属待清理项 | 别复制进通用模板 |
| `data/`（仓库根） | 运行时数据，gitignore | 保持空 |

## 3. 数据契约

- 完整 schema 在 `CONTRACT.md`。**不要凭印象造字段**：先看 `lib/` 对应数据层，再改文档或模板。
- 内容 JSON 在 `src/data/`，运行时数据在 `data/` 且不进 git；文章 md 在 `src/content/articles/`；图片在 `public/uploads/`。
- 三处容易踩的坑：
  1. `dataFiles.<key>` 相对 `dataDir` 解析；要指 `src/data/` 就写 `../src/data/<file>.json`。
  2. 创建绑定已有文件的自建类型时**不能初始化空记录文件**，否则清空原数据。
  3. 后台自己的设置（语言 / 登录页 / 样式）存 `data/admin-ui.json`，面板是「系统 → 后台设置」`system-settings`（旧 slug `appearance-login` 指向同一面板）；不进 `site.json`；后台图标不回退站点 favicon。

## 4. 禁止改动的位置与做法

- 不在通用代码 / 通用清单里写回站点专有类型名；新内容类型由站点在「内容类型」里自建或由站点配置声明。
- 不插件化；`extras/panels/` 不是 API，坏了改自己的文件。
- 不改主机 release 目录里的 `public/manifest.json`：站点清单持久化在 `shared/<site>.manifest.json`，并在 `shared/projects.local.json` 里给该项目写 `"manifest": "<绝对路径>"`。
- 不改主仓发布的通用代码来适配单个站点：站点差异只放各自清单与 `projects.local.json` 配置。
- 不把密钥写进 `data/*.json` / `src/data/*.json`；令牌统一从环境变量读（SMTP 密码按 `CONTRACT.md` 规则加密存 `smtp.json`）。
- 不做独立「点击」「点赞」面板；点击统计是通用只读视图。
- 清理本轮临时文件用直接抹除（不进回收站）；站点数据与用户文件不动。

## 5. `public/app.js` 拆分顺序（尚未开始）

只做物理搬运、不改逻辑，每组拆完起服务验证再继续：

```
i18n → core/* → ui/* → codes → notfound → comments → users → redirects → media
→ contenttypes → （站点专有渲染，待 7c 删除）→ links → taxonomy → appearance → pages
→ articles（最后）→ registry 收尾
```

拆之前先确认没有站点类型名混进通用模块；拆完对照 `CONTRACT.md` 的 17 项 `enabled:true` 清单逐面板点一遍。

## 6. 验证命令（本地，不动线上）

```bash
cd D:/Tao/WorkBuddy/Intence
node server.mjs --port 43211
# 另开终端
curl -s http://127.0.0.1:43211/api/session
curl -s 'http://127.0.0.1:43211/api/project?project=demo'
curl -s 'http://127.0.0.1:43211/api/admin/site?project=demo'
curl -s 'http://127.0.0.1:43211/api/admin/blocks?project=demo'
node -e "const m=require('./examples/minimal-astro/manifest.json');console.log(m.items.filter(x=>x.enabled).length)"
```

模板侧：`cd examples/minimal-astro && npm install && npm run build`（若 safe-delete 挡住 `dist/.prerender`，先手动清该目录）。
最后 `git status` 确认没有数据文件或密钥被加进仓库。

## 7. 收尾纪律

- 一次只做一步，做完先更新本文第 1 节进度。
- 小改动不单独发版；改 `public/*.js` / `style.css` 必须升 `package.json` version；发布走 tag + GitHub Release（正文写变更）。
- 改动先在临时副本验证；两站线上数据与配置不动（除非用户明确要求）。
- 推送前先 `git fetch` 比对远端，禁止强推默认分支之外的特殊操作；`main` 已开分支保护，贡献者走 fork + PR。
