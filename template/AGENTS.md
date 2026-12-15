# AGENTS.md — 用 AI 改这个模板时先看这里

## 三条硬边界

1. `_intence/` 是组装产物（带 `MANAGED`），**不要手改**；它有更新时整体覆盖。
2. `_intence/` 绝不能挪进 `public/`，否则会被 Astro 打进 `dist/` 公开出去。
3. 运行时 `data/`、`.env`、`projects.local.json` 不进 git。

## 数据与页面

- 内容 JSON 在 `src/data/`：site / taxonomy / pages / promos / code。字段名只能加，不能改名或删语义。
- 文章在 `src/content/articles/*.md`，文件名就是 slug；草稿由后台另存。
- 页面：`index`、`articles/index`、`articles/[slug]`、`pages/[slug]`、`about`、`search`、`404`。
- 404 页用 `track={false}`，不放统计脚本。

## 外观

- `@theme` 别名在 `astro.config.mjs`，默认指 `src/theme/default`。
- 后台「样式」面板写 `src/data/site.json` 的 `theme`，布局把它转成 CSS 变量覆盖默认令牌。
- 后台不生成布局；布局永远是 `src/` 的事。

## 部署

- 模板不预置任何自动部署工作流；`npm run build` 产出 `dist/`，部署到哪、怎么触发由使用者自己决定。
- 后台「发布到前台」只提交内容文件；运行时 `data/` 永不发布。
- Cloudflare Pages 等云端一键上线路径属于 v0.9 正式独立版，当前模板不涉及。

## 验证

```bash
npm install
npm run build
node start.mjs --yes --skip-start --no-auth
```
