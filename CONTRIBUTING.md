# 贡献指南

感谢愿意帮忙改进 Intence。项目采用 **AGPL-3.0-or-later**，见 [LICENSE](LICENSE)。

## 先开 Issue 再动手

- 小修（错别字、明显 bug、小样式）可以直接提 PR。
- 新功能或较大的改动，请先开 Issue 说明想解决什么，维护者确认方向后再写代码，避免白做。

## 本地运行与验证

```bash
node server.mjs --port 43211
# 另开终端
curl -s http://127.0.0.1:43211/api/session
cd examples/minimal-astro && npm install && npm run build
```

完整验证命令见 [AGENTS.md](AGENTS.md) 第 6 节。

## 硬约定

- 不把 `deals` / `tools` / `products` / `affiliate-links` 写进通用代码或通用清单（它们是站点自建内容类型）。
- 不插件化；`extras/panels/` 不是 API。
- 改 `public/*.js` 或 `public/style.css` 时必须同时升 `package.json` 的 `version`（静态资源走 immutable 缓存）。
- 不修改 release 目录里的 `public/manifest.json`；站点清单单独维护。
- 不提交 `data/`、`projects.local.json`、`.env`、密钥或任何真实站点的用户数据。
- 数据字段以 [CONTRACT.md](CONTRACT.md) 为准，别凭印象造字段。

## 提 PR

1. fork 本仓库，在新分支上改动。
2. 按 PR 模板填写改动内容与验证结果。
3. 维护者审核并本地验证后合入；合入不等于发版，发版由维护者按 `CHANGELOG.md` 与 GitHub Release 节奏进行。

## 许可

提交 Pull Request 即表示同意你本次的改动以 **AGPL-3.0-or-later** 授权给本项目及所有使用者；你保留自己改动的版权。
不接受将本项目改为闭源或更换许可证的贡献。
