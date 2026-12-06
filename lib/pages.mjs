/**
 * pages.mjs —— 独立页面（src/content/pages/*.md）数据层。
 *
 * 与文章不同：页面没有 pubDate / 分类 / 草稿，frontmatter 里是 template / crumb /
 * path / component 这类字段。沿用 articles.mjs 的 frontmatter 解析器；配置了 fields.page
 * 时按项目字段表翻译键名（HouseScenery 的 status 等），未配置的键与键序原样保留。
 * 第一版只做本地模式（保存即写项目文件，前台 pnpm dev 即时生效），不走 GitHub。
 */

import fs from 'node:fs';
import path from 'node:path';
import { parseArticle, translateMarkdownFields, validateSlug } from './articles.mjs';

export function createPages({ pagesDir, pagesFile, fields = null }) {
  const dir = pagesDir ? path.resolve(pagesDir) : '';
  const jsonFile = pagesFile ? path.resolve(pagesFile) : '';
  const jsonMode = Boolean(jsonFile);
  const pageFields = fields && Object.keys(fields).length ? fields : null;
  const parse = (md) => parseArticle(md, pageFields);
  const toEditor = (md) => translateMarkdownFields(md, pageFields, 'editor');

  /** 编辑器提交的 md 换回项目原键名；未编辑的键沿用原文件的键序与引号风格 */
  function toSource(slug, submittedMd) {
    if (!pageFields) return String(submittedMd || '');
    const safe = validateSlug(slug);
    let original = null;
    try {
      if (jsonMode) {
        const row = readAll().find((p) => p?.slug === safe);
        if (row) original = String(row.md ?? '');
      } else {
        const file = path.join(dir, safe + '.md');
        if (fs.existsSync(file)) original = fs.readFileSync(file, 'utf8');
      }
    } catch { /* 读不到原文就按新文件处理 */ }
    return translateMarkdownFields(submittedMd, pageFields, 'source', original);
  }

  function readAll() {
    if (!fs.existsSync(jsonFile)) return [];
    try {
      const data = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
      if (!Array.isArray(data)) throw new Error('pages.json 必须是数组');
      return data;
    } catch (e) { throw new Error(`读取页面数据失败：${e.message}`); }
  }
  function writeAll(rows) {
    fs.mkdirSync(path.dirname(jsonFile), { recursive: true });
    const tmp = `${jsonFile}.intence-${process.pid}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(rows, null, 2) + '\n', 'utf8');
      fs.renameSync(tmp, jsonFile);
    } finally {
      try { fs.unlinkSync(tmp); } catch { /* 已 rename */ }
    }
  }
  function mdFor(slug) {
    const row = readAll().find((p) => p?.slug === slug);
    return row ? String(row.md ?? '') : null;
  }

  function list() {
    if (jsonMode) {
      return readAll().map((p) => {
        const slug = String(p?.slug || '');
        const md = String(p?.md || '');
        try {
          const { data } = parse(md);
          return {
            slug,
            title: String(data.title || slug),
            description: String(data.description || ''),
            template: String(data.template || ''),
            crumb: String(data.crumb || ''),
            path: String(data.path || ''),
            component: String(data.component || ''),
          };
        } catch { return { slug, title: slug, error: '解析失败' }; }
      }).sort((a, b) => a.slug.localeCompare(b.slug));
    }
    const out = [];
    try {
      for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.md'))) {
        try {
          const md = fs.readFileSync(path.join(dir, name), 'utf8');
          const { data } = parse(md);
          out.push({
            slug: name.replace(/\.md$/, ''),
            title: String(data.title || name),
            description: String(data.description || ''),
            template: String(data.template || ''),
            crumb: String(data.crumb || ''),
            path: String(data.path || ''),
            component: String(data.component || ''),
          });
        } catch {
          out.push({ slug: name.replace(/\.md$/, ''), title: name, error: '解析失败' });
        }
      }
    } catch { /* 目录不存在时返回空列表 */ }
    return out.sort((a, b) => a.slug.localeCompare(b.slug));
  }

  function read(slug) {
    const safe = validateSlug(slug);
    if (jsonMode) {
      const md = mdFor(safe);
      return md === null ? null : { md: toEditor(md), source: 'repo' };
    }
    const file = path.join(dir, safe + '.md');
    if (!fs.existsSync(file)) return null;
    return { md: toEditor(fs.readFileSync(file, 'utf8')), source: 'repo' };
  }

  function save(slug, md) {
    const safe = validateSlug(slug);
    const text = toSource(safe, md);
    const { data, body } = parse(text);
    const errors = [];
    if (!String(data.title || '').trim()) errors.push('标题必填');
    if (!body.trim() && !data.component) errors.push('正文不能为空（除非配置了 component）');
    if (errors.length) throw new Error('校验失败：' + errors.join('；'));
    if (jsonMode) {
      const rows = readAll();
      const at = rows.findIndex((p) => p?.slug === safe);
      const row = { slug: safe, md: text };
      if (at >= 0) rows[at] = row;
      else rows.push(row);
      writeAll(rows);
      return { ok: true, slug: safe, bytes: Buffer.byteLength(text, 'utf8') };
    }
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
    const safe = validateSlug(slug);
    if (jsonMode) {
      const rows = readAll();
      const next = rows.filter((p) => p?.slug !== safe);
      if (next.length === rows.length) return null;
      writeAll(next);
      return 'repo';
    }
    const file = path.join(dir, safe + '.md');
    if (fs.existsSync(file)) { fs.unlinkSync(file); return 'repo'; }
    return null;
  }

  function describe() { return { dir, file: jsonFile, total: list().length }; }

  return { list, read, save, remove, describe };
}
