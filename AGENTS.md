# AGENTS.md — Intence 维护者 / AI 接手说明

> v0.7 草案：2026-12-10，在 `CONTRACT.md` 之后写，随仓库 v0.7.0 发布。后台仍在评审，本文可随反馈修订、随 v0.7.x 更新。
> 版本口径（2026-12-10 用户定）：当前仓库 v0.7.0 → v0.7.x 小版本改后台；**不发 v1.0.0**，从 v0.9 起做正式独立版并公开。
> 用途：换模型、换会话还能接上。先读本文和 `CONTRACT.md`，再动代码。
> 口径优先级：`docs/DECISIONS.md` > `CONTRACT.md` > `docs/NEXT-STEPS.md` > `docs/SITE-SPECIFIC.md` > 散落日志。

## 1. 当前进度（第 6 步已完成，第 7 步待开工）

- 已完成：第 0–5 步；四类站点专有内容（deals / tools / products / affiliate-links）已列剥离清单；
  `deals-banner` 已按用户 2026-12-10 决定归为站点专有（`docs/SITE-SPECIFIC.md` 第 4 节）。
- 本轮完成：契约阶段并随 **v0.7.0** 发布。`CONTRACT.md` 先出 v0.7 草案，空白模板删掉 `deals-banner` 区块及其数据字段；后台评审后可能继续修订，走 v0.7.x。
- 2026-12-11 已完成：独立仓库 `intence-template`（私有远端 `taopie1006/intence-template`，本地首提交 `924ee48`）、17 项清单 + Astro 薄页面 7 页、
  `intence init` 脚手架（`bin/intence.mjs`，复制模板并从主仓组装 `_intence/`）、`start.mjs` 向导、后台 `INTENCE_ROOT` 支持。
- **第 6 步（抽通用模板）2026-12-11 用户确认完成**。
- **第 7 步（去站点痕迹，做成真正独立的项目）2026-12-11 立，尚未开工**，全部条目写在 `docs/NEXT-STEPS.md` 第 7 步：7a 文档与样例、7b 代码层抽象（TS 字面量写回 / 类目树视图）、7c 删除与两站升级路径。
  **在 7b 完成前不许删 `lib/deals.mjs` / `lib/products.mjs` / `lib/tools.mjs`**：两站仍从本仓发版升级，删了会变成「菜单在、点开 404」。
- 待处理：主仓组装的 `_intence/` 仍靠 `bin/strip-site-specific.mjs` 组装时剥离；`examples/minimal-astro/` 已迁 `src/data/`；
  CF Pages 上线路径仍归 v0.9 正式独立版。
- **两站线上代码与数据本轮未动**；`public/manifest.json` 仍是青松线上清单，带四个专有名与横幅区块，别当成模板清单改。

## 2. 目录职责

| 位置 | 职责 | 改它之前 |
|---|---|---|
| `server.mjs` | HTTP 路由、登录、会话、项目解析、首屏注入 | 先确认接口是否两站共用；改完本地临时副本验证 |
| `lib/*.mjs` | 每类数据的数据层与通用引擎 | 数据形状以 `CONTRACT.md` 为准；新增能力不能带站点类型名 |
| `public/app.js` / `style.css` / `i18n/index.js` | 后台前端，无构建 | 改静态资源必须同时升 `package.json` version（immutable 缓存） |
| `public/manifest.json` | 当前后台默认清单（青松线上在用） | 通用模板不要从它复制；模板清单是 `examples/minimal-astro/manifest.json` |
| `examples/minimal-astro/` | 通用能力基线的演示模板 | 这里只放一页/一文/页头页脚示例与空运行时数据；真实站点数据一律不进仓库 |
| `projects.json` / `projects.local.json.example` | 注册表与样例配置 | 本机真配置 `projects.local.json` 已 gitignore |
| `docs/DECISIONS.md` | 定稿口径与勘误 | 冲突时它说了算 |
| `docs/NEXT-STEPS.md` | 一次一步的进度 | 做完一步立刻勾选，别跨步 |
| `docs/SITE-SPECIFIC.md` | 剥离清单 | 抽模板时照单删，不再临场判断 |
| `scripts/` | 升级 / 主机定制脚本 | `scripts/housescenery/` 是 HS 专属，别复制进通用模板 |
| `data/`（仓库根） | 运行时数据，gitignore | 保持空；不要往里放站点数据 |

## 3. 数据契约

- 完整 schema 在 `CONTRACT.md`。**不要凭印象造字段**：先看 `lib/` 对应数据层，再改文档或模板。
- 内容 JSON 的目标位置是 `src/data/`，运行时数据在 `data/` 且不进 git；文章 md 在 `src/content/articles/`；图片在 `public/uploads/`。
- 三处容易踩的坑：
  1. `dataFiles.<key>` 是相对 `dataDir` 解析的；要指 `src/data/` 就写 `../src/data/<file>.json`。
  2. 创建绑定已有文件的自建类型时**不能初始化空记录文件**，否则清空原数据。
  3. 后台自己的设置（语言 / 登录页 / 样式）存 `data/admin-ui.json`，面板是「系统 → 后台设置」`system-settings`
     （v0.7.1 前叫 `appearance-login`，两个 slug 指向同一个面板）；不进 `site.json`；后台图标不回退站点 favicon。

## 4. 禁止改动的位置与做法

- 不在通用代码 / 通用清单里写回 `deals` / `tools` / `products` / `affiliate-links` 这四个名字；它们是站点自建类型。
- 不插件化；`extras/panels/` 不是 API，坏了改自己的文件。
- 不改主机 release 目录里的 `public/manifest.json`：站点清单必须持久化在 `shared/<site>.manifest.json`，
  并在 `shared/projects.local.json` 里给该项目写 `"manifest": "<绝对路径>"`。
- 不把密钥写进 `data/*.json` / `src/data/*.json`；令牌统一从环境变量读。
- 不做独立「点击」「点赞」面板；点击统计是联盟 / 统计里的通用视图。
- 清理本轮临时文件用 `rm -rf` 直接抹除，不走回收站；两站数据与用户文件不动。

## 5. `public/app.js` 拆分顺序（DECISIONS 第 9 节，尚未开始）

只做物理搬运、不改逻辑，每组拆完起服务验证再继续：

```
i18n → core/* → ui/* → codes → notfound → comments → users → redirects → media
→ contenttypes → deals/tools/products → links → taxonomy → appearance → pages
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

- 一次只做一步，做完先更新 `docs/NEXT-STEPS.md` 进度与本文件第 1 节。
- 小改动不单独发版；改 `public/*.js` / `style.css` 必须升 `package.json` version。
- 青松线上只在 main 发布；改动先在临时副本验证。备份留 `shared/backup/`，旧目录 `/var/www/Intence` 不删。
