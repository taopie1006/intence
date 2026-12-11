# Intence 演示模板（minimal-astro）

这是放在 Intence 仓库里的**通用演示模板**：一个最小的 Astro 静态站 + 一份清单 + 一套示例数据。
它的用途是**固定通用版必须具备的功能**，不是任何真实站点的数据副本。

## 数据剥离口径

- **内容 JSON 在 `src/data/`**（站点 / 分类标签 / 页面 / 区块 / 代码），文章 md 在 `src/content/articles/`；
  只放**一页示例页面、一篇示例文章、示例页头/页脚**用于点选，示例内容可随时删除，不影响通用能力。
- **运行时数据在 `data/`**（评论 / 访问 / 点击 / 用户 / 后台设置等，为空）；`public/uploads/` 为空目录。
  运行时数据不发布、不进前台构建。
- 真实的 qingsong / HouseScenery 数据**不在仓库里**，各自通过本机 `projects.local.json`（进 `.gitignore`）的 `dataDir` / `articlesDir` / `dataFiles` 指向自己的目录，Intence 启动时读取。仓库根的 `data/` 也是空目录。
- 本机 `projects.local.json` 存在时优先于仓库的 `projects.json`。两个注册表里都已登记本模板（id = `demo`，名称「基础模板 Demo」）：启动后台后，在左上角项目下拉里选「基础模板 Demo」即可点进来查看通用版真实具备的 17 个面板，全程不碰真实站点数据。

## 目录契约（后台读写的位置）

| 面板 | 数据文件 | 类型 |
|---|---|---|
| 站点信息 / 页头 / 页脚 / 样式 | `src/data/site.json`（`SITE` / `NAV` / `FOOTER_COLUMNS` / `SOCIALS` / `theme`） | 内容 |
| 文章 | `src/content/articles/*.md`；草稿在 `data/articles/` | 内容 / 运行时 |
| 页面 | `src/data/pages.json`（`[{slug, md}]`） | 内容 |
| 分类 / 标签 | `src/data/taxonomy.json`（`categories` / `tags`） | 内容 |
| 代码统计 | `src/data/code.json` | 内容 |
| 区块 | `src/data/promos.json`（区块名由 `manifest.json` 的 `blocks[].varName` 决定） | 内容 |
| 评论 / 跳转 / 404 / 点击 / 访客 | `data/store.json` | 运行时 |
| 媒体库 | `public/uploads/` | 运行时 |
| 用户 / 后台设置 / 邮件 | `data/users.json` / `data/admin-ui.json` / `data/smtp.json` | 运行时 |
| 内容类型 | `dataDir/content-types.json` + `dataDir/content-types/`（缺省文件时返回空表） |
| 用户 | `dataDir/users.json`（缺省时空表） |

`manifest.json` 只启用通用面板，不含优惠 / 工具 / 联盟产品 / 联盟链接等站点自定义栏目；
这些由使用方在「内容类型」里自建类型、绑自己的数据文件，通用代码里不预置。

## 本模板固定的通用能力基线

共 17 个面板，按分组：

- 当前项目：站点信息、用户
- 内容：页面、文章、媒体库、分类（类目 + 标签）、评论、内容类型
- 外观：样式、页头、页脚、区块
- 系统：后台设置、邮件设置、跳转规则、404 记录、代码统计

能力定义与两站差异对照见 [`docs/GENERIC-CAPABILITIES.md`](../../docs/GENERIC-CAPABILITIES.md)。

## 跑起来

```bash
# 在 Intence 根目录（无 projects.local.json 或 defaultProject=demo 时）
node server.mjs
# 打开 http://127.0.0.1:43210/admin/ （默认无登录，见 .env.example）

# 前端最小站：构建一次，后台就能直接预览
cd examples/minimal-astro && npm install && npm run build
```

**后台里的「查看网站」直接看这个模板站**：注册表里 demo 配了 `previewDir`（`examples/minimal-astro/dist`），
后台把构建产物挂在 `<BASE_PATH>/preview/` 下，不用另起 dev server。
改完内容再跑一次 `npm run build` 刷新预览即可（`dist/` 不进仓库，可随时重建）。
还没构建时打开预览会给一张说明页，写着上面这两条命令。

想边改边看（热更新）也行：`npm run dev`，那是 Astro 自己的开发服务器，跟后台的 `/preview/` 是两条路。

`src/pages/index.astro` 从 `src/data/site.json` 读站点信息、从 `data/articles.json`（运行时镜像）读文章列表，
`articles/[slug].astro` 按 slug 渲染。内容 JSON 由后台写进 `src/data/`，运行时数据留在 `data/`；
要发布到前台时按你的站点流程构建即可。
