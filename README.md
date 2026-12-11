# Intence 模板

一个 Astro 薄前台 + Intence 文件级后台的起始仓库。内容在后台改，前台构建时读取；不需要数据库，也不需要把后台放进 `public/`。

## 三步开始

```bash
# 1. 用脚手架创建站点（会复制本模板并组装 _intence/ 后台）
node /path/to/intence/bin/intence.mjs init my-site --name "我的站点"

# 2. 进目录，首次向导（生成 .env / projects.local.json）
cd my-site && node start.mjs

# 3. 构建前台
npm install && npm run build
```

后台默认在 `http://127.0.0.1:43210/admin/`。首次访问由第一个人创建管理员（用户名 + 邮箱 + 密码），之后关闭注册入口。后台「查看网站」直接看 `dist/` 的构建预览。

## 目录

| 路径 | 用途 | 进 git |
|---|---|---|
| `src/` | Astro 页面、主题、内容 JSON | 是 |
| `src/content/articles/*.md` | 文章正文 | 是 |
| `data/` | 运行时数据：评论 / 404 / 跳转 / 访客 / 用户 / 后台设置 | 否 |
| `_intence/` | 后台，由 `intence init` 组装，带 `MANAGED` 标记 | 否 |
| `manifest.json` | 站点后台面板清单（17 项通用面板） | 是 |

后台数据文件相对 `data/` 解析：`dataFiles.site` 写 `../src/data/site.json`，所以后台改的就是 `src/data/site.json`。

## 改外观

`src/theme/default/index.css` 是默认令牌，`astro.config.mjs` 里 `@theme` 指向它。复制一份目录、改别名即可换整套外观，不用改后台字段。后台「样式」面板写入的颜色/字体会覆盖同名变量。

## 发布

后台「发布到前台」会把 `src/data/`、文章 md 与上传图片提交到站点 GitHub 仓库（需要 `GITHUB_TOKEN`），由 CI 构建静态产物。运行时 `data/` 永不发布。

## 边界

- 不要手改 `_intence/`，升级会覆盖；改后台功能去 Intence 主仓。
- 404 页不注入统计脚本，也不上报浏览。
- 完整数据契约见 `CONTRACT.md`（随模板附带）。
