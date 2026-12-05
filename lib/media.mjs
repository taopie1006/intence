/**
 * media.mjs —— 媒体库：递归列上传目录、引用检查、安全删除。
 *
 * 上传本身不在这里，统一走 lib/upload.mjs（文章编辑器与媒体库共用）。
 * 所有接口都按项目的 uploadDir / uploadPrefix 定位，不碰项目其他目录。
 */

import fs from 'node:fs';
import path from 'node:path';

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.avif', '.bmp']);
const MAX_SCAN = 40000;

function walk(dir, out = [], depth = 0) {
  if (depth > 12 || out.length >= MAX_SCAN) return out;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, out, depth + 1);
    else if (e.isFile() && IMAGE_EXT.has(path.extname(e.name).toLowerCase())) out.push(abs);
    if (out.length >= MAX_SCAN) break;
  }
  return out;
}

/** CSV 行解析（deals.csv 用 | 表示单元格内换行，逗号用双引号包裹） */
function csvRows(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function entriesFromFile(file, type) {
  const text = fs.readFileSync(file, 'utf8');
  const slug = path.basename(file).replace(/\.[^.]+$/, '');
  const ext = path.extname(file).toLowerCase();
  if (ext === '.md') {
    const title = String(text.match(/^title:\s*"?([^\n"\r]+)"?/m)?.[1] || slug);
    return [{ type, slug, title, file }];
  }
  if (ext === '.csv') {
    const [head = [], ...lines] = csvRows(text);
    const ti = head.findIndex((x) => /title/i.test(x));
    const si = head.findIndex((x) => /^(id|slug)$/i.test(x));
    return lines.filter((r) => r.some(Boolean)).map((r, i) => ({
      type, slug: r[si] || String(i + 1), title: r[ti] || r[si] || `第 ${i + 1} 行`, file,
    }));
  }
  if (ext === '.json') {
    let data;
    try { data = JSON.parse(text); } catch { return [{ type, slug, title: slug, file }]; }
    const arr = Array.isArray(data) ? data : (data.articles || data.pages || data.links || data.products || data.items || []);
    if (Array.isArray(arr)) {
      return arr.map((x, i) => ({
        type, slug: String(x?.slug || x?.id || x?.key || i + 1),
        title: String(x?.title || x?.name || x?.slug || `第 ${i + 1} 条`), file,
      }));
    }
    return [{ type, slug, title: slug, file }];
  }
  // .ts / 草稿 json：按出现位置粗略定位条目
  const names = [...text.matchAll(/(?:title|name)\s*:\s*"([^"\n]+)"/g)].map((m) => m[1]);
  return names.length
    ? names.map((title, i) => ({ type, slug: `${slug}#${i + 1}`, title, file }))
    : [{ type, slug, title: slug, file }];
}

export function createMedia({ uploadDir, uploadPrefix = '/wp-content/uploads/', sources = [] }) {
  const root = path.resolve(uploadDir || '');
  const prefix = uploadPrefix.endsWith('/') ? uploadPrefix : uploadPrefix + '/';
  const metaFile = path.join(root, '.intence-media-meta.json');

  function readMeta() {
    try {
      const d = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
      return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
    } catch { return {}; }
  }
  function writeMeta(all) {
    fs.mkdirSync(root, { recursive: true, mode: 0o755 });
    const tmp = metaFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(all, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, metaFile);
  }

  function urlToFile(url) {
    const clean = String(url || '').split('?')[0].split('#')[0].replace(/^\/+/, '');
    if (!clean.startsWith(prefix.replace(/^\/+/, ''))) throw new Error('路径不在上传目录内');
    const rel = clean.slice(prefix.replace(/^\/+/, '').length);
    const abs = path.resolve(root, rel);
    if (abs !== root && !abs.startsWith(root + path.sep)) throw new Error('路径不在上传目录内');
    return abs;
  }
  function fileToUrl(abs) {
    return prefix + path.relative(root, abs).split(path.sep).join('/');
  }

  /** 概览页只要总数：列目录即可，不逐张 stat、不拼 URL、不排序 */
  function count() {
    return walk(root).length;
  }

  function list({ offset = 0, limit = 30, q = '' } = {}) {
    const needle = String(q || '').trim().toLowerCase();
    const meta = readMeta();
    let all = walk(root).map((abs) => {
      let st;
      try { st = fs.statSync(abs); } catch { return null; }
      const url = fileToUrl(abs);
      const m = meta[url] || {};
      return { url, name: path.basename(abs), bytes: st.size, mtime: st.mtime.toISOString(),
        title: m.title || '', alt: m.alt || '', caption: m.caption || '' };
    }).filter(Boolean);
    if (needle) all = all.filter((x) => x.name.toLowerCase().includes(needle) || x.url.toLowerCase().includes(needle)
      || (x.title || '').toLowerCase().includes(needle) || (x.alt || '').toLowerCase().includes(needle));
    all.sort((a, b) => b.mtime.localeCompare(a.mtime));
    const start = Math.max(0, Number(offset) || 0);
    const size = Math.min(200, Math.max(1, Number(limit) || 30));
    return { items: all.slice(start, start + size), total: all.length, offset: start, limit: size };
  }

  /** 删前引用检查：只在指定的内容文件里查字面 URL，返回可展示的引用条目 */
  function usage(url) {
    const needle = String(url || '').split('?')[0].trim();
    if (!needle) return [];
    const hits = [];
    for (const s of sources) {
      let text;
      try { text = fs.readFileSync(s.file, 'utf8'); } catch { continue; }
      if (!text.includes(needle)) continue;
      try {
        for (const entry of entriesFromFile(s.file, s.type)) {
          try {
            const entryText = fs.readFileSync(entry.file, 'utf8');
            if (entryText.includes(needle)) hits.push({ type: s.type, slug: entry.slug, title: entry.title });
          } catch { /* 条目文件读不到就跳过 */ }
        }
      } catch { hits.push({ type: s.type, slug: path.basename(s.file), title: path.basename(s.file) }); }
    }
    const seen = new Set();
    return hits.filter((x) => {
      const key = `${x.type}|${x.slug}|${x.title}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function meta(url) {
    urlToFile(url); // 路径校验
    const m = readMeta()[url] || {};
    return { url, title: m.title || '', alt: m.alt || '', caption: m.caption || '' };
  }
  function saveMeta(url, fields) {
    urlToFile(url);
    const all = readMeta();
    const cur = all[url] || {};
    all[url] = {
      title: String(fields?.title ?? cur.title ?? '').trim(),
      alt: String(fields?.alt ?? cur.alt ?? '').trim(),
      caption: String(fields?.caption ?? cur.caption ?? '').trim(),
      updatedAt: new Date().toISOString(),
    };
    writeMeta(all);
    return { ok: true, meta: all[url] };
  }
  function remove(url, { force = false } = {}) {
    const abs = urlToFile(url);
    if (!fs.existsSync(abs)) return { ok: true, removed: false };
    const refs = usage(url);
    if (refs.length && !force) {
      const e = new Error('图片仍被引用');
      e.status = 409;
      e.refs = refs;
      throw e;
    }
    fs.unlinkSync(abs);
    const all = readMeta();
    if (all[url]) { delete all[url]; writeMeta(all); }
    return { ok: true, removed: true, url, refs };
  }

  return { list, count, usage, meta, saveMeta, remove, urlToFile, fileToUrl, dir: root, prefix };
}
