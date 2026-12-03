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
5. 打通 qingsong 真实数据：复制 `projects.local.json`，切到真实 dataDir，浏览器改一条链接确认写回。
6. 接通文章（MD 源码+预览，草稿/发布）——老后台 `articles-store.ts` + `github-api.ts` 还没搬。
7. 接通优惠活动（deals.csv → JSON，改构建链）。
8. housescenery 接 D1 数据源（之后）。
9. 英文文案补全（i18n 结构已就位）。

## 参考代码

- susilky 后台：`D:/Tao/Documents/Cloudflare/SuSilky/src/worker/`（反代、鉴权、CSRF、cookie 处理可借）
- housescenery 后台：`D:/Tao/Documents/Cloudflare/HouseScenery_workerstatic/src/worker/`（D1 读写方式参考）
- qingsong 老后台：`D:/Tao/WorkBuddy/qingsong-astro/src/pages/managercenter.astro`（要搬的功能）
