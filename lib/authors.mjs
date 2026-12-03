/**
 * authors.mjs —— 作者表（仿 susilky 的 src/data/authors.json）
 *
 * 作者数据放项目 dataDir/authors.json（Intence 管，不进前台仓库），结构：
 *   [{ "slug": "taogor", "name": "涛哥", "bio": "..." }]
 *
 * 文章 frontmatter 的 author 存**展示名**（name），不存 slug——和 susilky 一致。
 * 这样老文章的 author: "涛哥" 不用改；前台 /author/<slug>/ 归档若要接这张表，
 * 用 name → slug 映射即可（susilky 的 src/lib/authors.ts 就是这个做法）。
 *
 * 边界：
 * - slug 创建后不可改（归档 URL 依赖它）；name 可改，但改了要自己同步老文章。
 * - 至少保留一位作者，不允许删到空。
 * - 默认作者涛哥 / taogor：首次读取时若文件不存在就写入这一条。
 */

import fs from 'node:fs';
import path from 'node:path';
import { writeTextAtomic } from './tsdata.mjs';

const DEFAULT_AUTHORS = [{ slug: 'taogor', name: '涛哥', bio: '' }];
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

function normalize(input, { isNew }) {
  const slug = String(input?.slug || '').trim().toLowerCase();
  if (!SLUG_RE.test(slug)) throw new Error('slug 只能用小写字母 / 数字 / 短横线，且不能以短横线开头');
  const name = String(input?.name || '').trim();
  if (!name) throw new Error('昵称必填');
  return { slug, name, bio: String(input?.bio || '').trim() };
}

export function createAuthors({ dataDir }) {
  if (!dataDir) return null;
  const file = path.join(dataDir, 'authors.json');

  function read() {
    if (!fs.existsSync(file)) {
      writeTextAtomic(file, JSON.stringify(DEFAULT_AUTHORS, null, 2) + '\n');
      return DEFAULT_AUTHORS.map((a) => ({ ...a }));
    }
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!Array.isArray(data)) throw new Error('不是数组');
      return data.filter((x) => x && x.slug && x.name).map((x) => ({
        slug: String(x.slug), name: String(x.name), bio: String(x.bio || ''),
      }));
    } catch (e) {
      throw new Error(`读取 authors.json 失败：${e.message}`);
    }
  }
  function write(rows) {
    writeTextAtomic(file, JSON.stringify(rows, null, 2) + '\n');
    return rows;
  }
  function names() {
    let rows;
    try { rows = read(); } catch { rows = DEFAULT_AUTHORS; }
    return { authors: rows, names: rows.map((a) => a.name) };
  }
  function save(input, originalSlug = '') {
    const rows = read();
    const author = normalize(input, { isNew: !originalSlug });
    if (!originalSlug) {
      if (rows.some((a) => a.slug === author.slug)) throw new Error(`slug ${author.slug} 已存在`);
      rows.push(author);
    } else {
      const at = rows.findIndex((a) => a.slug === originalSlug);
      if (at < 0) throw new Error(`作者 ${originalSlug} 不存在`);
      if (author.slug !== originalSlug) throw new Error('slug 创建后不能修改');
      rows[at] = author;
    }
    write(rows);
    return { author, authors: rows };
  }
  function remove(slug) {
    const rows = read();
    if (rows.length <= 1) throw new Error('至少要保留一位作者');
    const at = rows.findIndex((a) => a.slug === slug);
    if (at < 0) throw new Error(`作者 ${slug} 不存在`);
    rows.splice(at, 1);
    write(rows);
    return { authors: rows };
  }
  return { file, read, names, save, remove };
}
