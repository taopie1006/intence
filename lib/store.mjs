import crypto from 'node:crypto';
/**
 * 本地数据层 —— 从 qingsong-astro/src/lib/store.ts 原样搬成 JS。
 *
 * 所有动态数据落在一个 JSON 文件：data/store.json（DATA_DIR 可改目录）。
 * 单进程 + 原子写就够，不引数据库。写入策略：内存改完标脏，800ms 后合并写盘
 * （tmp + rename 原子替换），进程退出时刷盘。
 *
 * 与老站唯一差异：SITE.author 改成配置项，避免 Intence 依赖 qingsong 源码。
 */

import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data');
const FILE = path.join(DATA_DIR, 'store.json');
const MAX_NOTFOUNDS = 3000;
const FLUSH_DELAY = 800;
const SITE_AUTHOR = process.env.SITE_AUTHOR || '青松';

let db = null;
let timer = null;

const empty = () => ({
  comments: {},
  likes: {},
  links: {},
  clicks: {},
  redirects: {},
  redirectClicks: {},
  deletedRedirects: [],
  notfounds: {},
  rate: {},
});

function asRecord(v, fallback) {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : fallback;
}

/** 首次访问时才读盘 */
function get() {
  if (db) return db;
  try {
    const raw = fs.readFileSync(FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const base = empty();
    db = {
      comments: asRecord(parsed?.comments, base.comments),
      likes: asRecord(parsed?.likes, base.likes),
      links: asRecord(parsed?.links, base.links),
      clicks: asRecord(parsed?.clicks, base.clicks),
      redirects: asRecord(parsed?.redirects, base.redirects),
      redirectClicks: asRecord(parsed?.redirectClicks, base.redirectClicks),
      deletedRedirects: Array.isArray(parsed?.deletedRedirects) ? parsed.deletedRedirects : base.deletedRedirects,
      notfounds: asRecord(parsed?.notfounds, base.notfounds),
      rate: asRecord(parsed?.rate, base.rate),
    };
  } catch {
    db = empty();
  }
  return db;
}

function flush() {
  if (!db) return;
  if (timer) { clearTimeout(timer); timer = null; }
  const nowMinute = Math.floor(Date.now() / 60000);
  for (const [k, v] of Object.entries(db.rate)) {
    if (!v || nowMinute - Number(v.m) > 60) delete db.rate[k];
  }
  const nf = Object.entries(db.notfounds);
  if (nf.length > MAX_NOTFOUNDS) {
    nf.sort((a, b) => (a[1].last < b[1].last ? -1 : 1));
    for (const [k] of nf.slice(0, nf.length - MAX_NOTFOUNDS)) delete db.notfounds[k];
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db), 'utf8');
    fs.renameSync(tmp, FILE);
  } catch (e) {
    console.error('[store] 写盘失败:', e);
  }
}

function touch() {
  if (!timer) {
    timer = setTimeout(flush, FLUSH_DELAY);
    timer.unref?.();
  }
}

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.once(sig, () => { flush(); process.exit(0); });
}

/** 供启动自检用：确认数据文件可读、可写 */
export function describeStore() {
  return { dataDir: DATA_DIR, file: FILE, exists: fs.existsSync(FILE) };
}

const hex = (s) =>
  [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, '0')).join('');

// ---------------- 评论 ----------------

export const commentKey = (slug, id) => `c_${hex(slug)}_${id}`;

export function addComment(rec) {
  get().comments[commentKey(rec.slug, rec.id)] = rec;
  touch();
}

export function listComments(status = 'all') {
  const items = Object.entries(get().comments)
    .filter(([, v]) => status === 'all' || v.status === status)
    .map(([key, v]) => ({ key, ...v }));
  items.sort((a, b) => (a.created < b.created ? 1 : -1));
  return items;
}

export function approvedComments(slug) {
  return Object.values(get().comments)
    .filter((v) => v.slug === slug && v.status === 'approved')
    .sort((a, b) => (a.created < b.created ? 1 : -1));
}

const __ownerEmailHash = (v) => crypto.createHash('sha256').update(String(v || '').trim().toLowerCase()).digest('hex');
const OWNER_LEGACY_EMAIL = 'cbbf7bf5344fa5fde4b23fa2c16c2990ce966d28dae589c16c85d22695c51f4b';
export function isOwnerComment(c) {
  if (c.ip === 'admin') return true;
  return c.name === 'Taogor' && __ownerEmailHash(c.email) === OWNER_LEGACY_EMAIL;
}
export function displayName(c) {
  return isOwnerComment(c) ? SITE_AUTHOR : c.name;
}

export function setCommentStatus(key, status) {
  const v = get().comments[key];
  if (!v) return false;
  v.status = status;
  touch();
  return true;
}

export function deleteComment(key) {
  delete get().comments[key];
  touch();
}

// ---------------- 点赞 ----------------

export function getLikes(slugs) {
  const likes = get().likes;
  return Object.fromEntries(slugs.map((s) => [s, Number(likes[s]) || 0]));
}

export function bumpLike(slug, action) {
  const likes = get().likes;
  const cur = Number(likes[slug]) || 0;
  likes[slug] = action === 'like' ? cur + 1 : Math.max(0, cur - 1);
  touch();
  return likes[slug];
}

// ---------------- goto 链接 ----------------

const titleFromSlug = (slug) =>
  slug.replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());

function normalizeEntry(slug, v) {
  if (typeof v === 'string') {
    return { title: titleFromSlug(slug), note: '', url: v };
  }
  if (v && typeof v === 'object' && typeof v.url === 'string') {
    return {
      title: String(v.title || '').trim() || titleFromSlug(slug),
      note: String(v.note || '').trim(),
      url: String(v.url),
    };
  }
  return null;
}

function linkTable() {
  const base = {};
  for (const [slug, v] of Object.entries(get().links)) {
    const e = normalizeEntry(slug, v);
    if (e) base[slug] = e;
  }
  return base;
}

export function getGotoTarget(slug) {
  return linkTable()[slug]?.url || null;
}

export function bumpClick(slug) {
  const d = get();
  d.clicks[slug] = (Number(d.clicks[slug]) || 0) + 1;
  touch();
}

export function getLinkTable() {
  return { links: linkTable(), clicks: get().clicks };
}

export function saveLinks(links) {
  const clean = {};
  for (const [slug, v] of Object.entries(links)) {
    if (!/^[a-zA-Z0-9_-]+$/.test(slug)) throw new Error('非法 slug: ' + slug);
    const e = normalizeEntry(slug, v);
    if (!e || !e.url) throw new Error('缺少目标链接: ' + slug);
    if (!/^https?:\/\//.test(e.url)) throw new Error('非法目标链接: ' + e.url);
    clean[slug] = e;
  }
  const d = get();
  d.links = clean;
  touch();
  return Object.keys(clean).length;
}

function splitCsvLine(line) {
  const out = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { out.push(cell); cell = ''; }
    else cell += c;
  }
  out.push(cell);
  return out;
}

const cleanSlug = (s) => String(s || '').trim().replace(/^goto\//, '').replace(/\/+$/, '');

export function parseCsv(text) {
  const lines = String(text)
    .split(/\r?\n/)
    .map((l) => l.replace(/^\uFEFF/, '').trim())
    .filter((l) => l && !l.startsWith('#'));
  if (!lines.length) return {};

  let col = { slug: 0, url: 1, title: 2, note: 3 };
  const head = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  if (head.includes('slug') && head.includes('url')) {
    lines.shift();
    const at = (n) => head.indexOf(n);
    col = { slug: at('slug'), url: at('url'), title: at('title'), note: at('note') };
  }

  const links = {};
  for (const line of lines) {
    const cells = splitCsvLine(line);
    const slug = cleanSlug(cells[col.slug] ?? '');
    const url = String(cells[col.url] ?? '').trim().replace(/%20$/, '');
    if (!slug || !/^https?:\/\//.test(url)) continue;
    links[slug] = {
      title: col.title >= 0 ? String(cells[col.title] ?? '').trim() : '',
      note: col.note >= 0 ? String(cells[col.note] ?? '').trim() : '',
      url,
    };
  }
  return links;
}

export function importLinks(text, format) {
  let incoming = {};
  try {
    incoming = format === 'csv' ? parseCsv(text) : JSON.parse(text);
  } catch (e) {
    throw new Error('解析失败：' + e.message);
  }
  const norm = {};
  for (const [slug, v] of Object.entries(incoming || {})) {
    const e = normalizeEntry(slug, v);
    if (e && e.url) norm[slug] = e;
  }
  const merged = { ...linkTable(), ...norm };
  const d = get();
  d.links = merged;
  touch();
  return { imported: Object.keys(norm).length, total: Object.keys(merged).length };
}

// ---------------- 动态 301 ----------------

export function bumpRedirectClick(from) {
  const d = get();
  d.redirectClicks[from] = (Number(d.redirectClicks[from]) || 0) + 1;
  touch();
}

export function listRedirects() {
  const d = get();
  const rules = Object.values(d.redirects).map((r) => ({ ...r, hits: Number(d.redirectClicks[r.from]) || 0 }));
  rules.sort((a, b) => (a.from < b.from ? -1 : 1));
  return rules;
}

export function putRedirect(rule) {
  const d = get();
  d.redirects[rule.from] = rule;
  d.deletedRedirects = d.deletedRedirects.filter((f) => f !== rule.from);
  touch();
  return rule;
}

export function deleteRedirect(from) {
  const d = get();
  delete d.redirects[from];
  if (!d.deletedRedirects.includes(from)) d.deletedRedirects.push(from);
  touch();
}

export function lookupRedirect(pathname) {
  const rules = get().redirects;
  const hit = rules[pathname];
  if (hit) return hit;
  const alt = pathname.endsWith('/') ? pathname.slice(0, -1) : pathname + '/';
  return rules[alt] || null;
}

// ---------------- 404 记录 ----------------

export function recordNotFound(p) {
  const d = get();
  const rec = d.notfounds[p] || { path: p, count: 0, last: '' };
  rec.count += 1;
  rec.last = new Date().toISOString();
  d.notfounds[p] = rec;
  touch();
}

export function listNotFounds() {
  return Object.values(get().notfounds).sort((a, b) => b.count - a.count);
}

export function deleteNotFound(p) {
  delete get().notfounds[p];
  touch();
}

export function clearOldNotFounds(days) {
  const d = get();
  const cutoff = Date.now() - days * 86400000;
  let removed = 0;
  for (const [k, v] of Object.entries(d.notfounds)) {
    const t = new Date(v.last).getTime();
    if (Number.isFinite(t) && t < cutoff) { delete d.notfounds[k]; removed++; }
  }
  if (removed) touch();
  return removed;
}

// ---------------- 限流 ----------------

export function hitRate(bucket, limit, windowMinutes = 1) {
  const d = get();
  const nowMinute = Math.floor(Date.now() / 60000);
  const slot = Math.floor(nowMinute / windowMinutes);
  const prev = d.rate[bucket];
  const prevSlot = prev ? (prev.w ?? prev.m) : -1;
  const used = prev && prevSlot === slot ? Number(prev.n) || 0 : 0;
  if (used >= limit) return false;
  d.rate[bucket] = { m: nowMinute, n: used + 1, w: slot };
  touch();
  return true;
}
