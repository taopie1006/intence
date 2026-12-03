/**
 * pages.mjs —— 独立页面（src/content/pages/*.md）数据层。
 *
 * 与文章不同：页面没有 pubDate / 分类 / 草稿，frontmatter 里是 template / crumb /
 * path / component 这类字段。沿用 articles.mjs 的 frontmatter 解析器，保存时原样写回 md。
 * 第一版只做本地模式（保存即写项目文件，前台 pnpm dev 即时生效），不走 GitHub。
 */

import fs from 'node:fs';
import path from 'node:path';
import { parseArticle, validateSlug } from './articles.mjs';

export function createPages({ pagesDir }) {
  const dir = path.resolve(pagesDir);

  function list() {
    const out = [];
    try {
      for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.md'))) {
        try {
          const md = fs.readFileSync(path.join(dir, name), 'utf8');
          const { data } = parseArticle(md);
          out.push({
            slug: name.replace(/\.md$/, ''),
            title: String(data.title || name),
            description: String(data.description || ''),
            template: String(data.template || ''),
            crumb: String(data.crumb || ''),
          });
        } catch {
          out.push({ slug: name.replace(/\.md$/, ''), title: name, error: '解析失败' });
        }
      }
    } catch { /* 目录不存在时返回空列表 */ }
    return out.sort((a, b) => a.slug.localeCompare(b.slug));
  }

  function read(slug) {
    const file = path.join(dir, validateSlug(slug) + '.md');
    if (!fs.existsSync(file)) return null;
    return { md: fs.readFileSync(file, 'utf8'), source: 'repo' };
  }

  function save(slug, md) {
    const safe = validateSlug(slug);
    const text = String(md || '');
    const { data, body } = parseArticle(text);
    const errors = [];
    if (!String(data.title || '').trim()) errors.push('标题必填');
    if (!body.trim() && !data.component) errors.push('正文不能为空（除非配置了 component）');
    if (errors.length) throw new Error('校验失败：' + errors.join('；'));
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, safe + '.md');
    const tmp = `${file}.intence-${process.pid}.tmp`;
    try {
      fs.writeFileSync(tmp, text, 'utf8');
      fs.renameSync(tmp, file);
    } finally {
      try { fs.unlinkSync(tmp); } catch { /* 已 rename */ }
    }
    return { ok: true, slug: safe, bytes: Buffer.byteLength(text, 'utf8') };
  }

  function remove(slug) {
    const file = path.join(dir, validateSlug(slug) + '.md');
    if (fs.existsSync(file)) { fs.unlinkSync(file); return 'repo'; }
    return null;
  }

  function describe() { return { dir, total: list().length }; }

  return { list, read, save, remove, describe };
}
