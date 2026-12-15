import crypto from 'node:crypto';
/**
 * 本地数据层 —— 从 qingsong-astro/src/lib/store.ts 搬成 JS。
 *
 * 工厂模式：createStore(dataDir) 给每个项目一个独立实例，各读写自己的 store.json。
 * 写入策略：内存改完标脏，800ms 后合并写盘（tmp + rename 原子替换），进程退出时刷盘。
 *
 * 与老站唯一差异：SITE.author 改成配置项，避免 Intence 依赖 qingsong 源码。
 */

import fs from 'node:fs';
import path from 'node:path';
import { isExcluded, normalizeRules, validRule, cleanRule } from './admin-ips.mjs';
import { isTrackablePath, isJunkReferrer } from './visit-filter.mjs';

const MAX_NOTFOUNDS = 3000;
const FLUSH_DELAY = 800;
const SITE_AUTHOR = process.env.SITE_AUTHOR || '站长';
const __ownerEmailHash = (v) => crypto.createHash('sha256').update(String(v || '').trim().toLowerCase()).digest('hex');
const OWNER_LEGACY_EMAIL = 'cbbf7bf5344fa5fde4b23fa2c16c2990ce966d28dae589c16c85d22695c51f4b';

const emptyVisits = () => ({
  total: { visitors: 0, views: 0 },
  days: {}, sources: {}, referrers: {}, pages: {},
  // 按天拆开的明细，供概览按时段筛选；老数据没有这个字段，升级后从零开始记
  details: {},
});

const empty = () => ({
  comments: {}, likes: {}, links: {}, clicks: {}, redirects: {},
  redirectClicks: {}, deletedRedirects: [], notfounds: {}, rate: {},
  visits: emptyVisits(),
  adminIps: [],
});

function asRecord(v, fallback) {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : fallback;
}

function normalizeVisits(v) {
  const src = asRecord(v, {});
  const total = asRecord(src.total, {});
  return {
    total: {
      visitors: Math.max(0, Number(total.visitors) || 0),
      views: Math.max(0, Number(total.views) || 0),
    },
    days: asRecord(src.days, {}),
    sources: asRecord(src.sources, {}),
    referrers: asRecord(src.referrers, {}),
    pages: asRecord(src.pages, {}),
    details: asRecord(src.details, {}),
  };
}

/** UTC+8 的日期键；offsetDays 为相对今天的天数（-1 = 昨天） */
function visitDay(offsetDays = 0) {
  return new Date(Date.now() + 8 * 3600000 + offsetDays * 86400000).toISOString().slice(0, 10);
}

/** 时段 -> UTC+8 日期区间（含首尾） */
function visitPeriodRange(period) {
  const today = visitDay(0);
  switch (period) {
    case 'yesterday': {
      const d = visitDay(-1);
      return { from: d, to: d };
    }
    case '7d': return { from: visitDay(-6), to: today };
    case '14d': return { from: visitDay(-13), to: today };
    case 'month': return { from: today.slice(0, 7) + '-01', to: today };
    case 'today':
    default: return { from: today, to: today };
  }
}

const SEARCH_PARTS = new Set(['google', 'bing', 'baidu', 'yandex', 'duckduckgo', 'sogou', 'so', 'ecosia', 'brave', 'startpage']);
const SOCIAL_PARTS = new Set(['facebook', 'twitter', 'x', 'linkedin', 'instagram', 'youtube', 'zhihu', 'weibo', 'bilibili', 'reddit', 'pinterest', 'tiktok', 'quora']);

function referrerHost(ref) {
  try { return new URL(String(ref || '')).hostname.toLowerCase().replace(/^www\./, ''); }
  catch { return ''; }
}
function visitPath(p) {
  let s = String(p || '').split('?')[0].split('#')[0].trim();
  if (!s.startsWith('/')) s = '/' + s;
  return s.slice(0, 200);
}
function classifySource(ref) {
  const host = referrerHost(ref);
  if (!host) return 'direct';
  const parts = host.split('.');
  if ([...parts].some((p) => SEARCH_PARTS.has(p))) return 'search';
  if ([...parts].some((p) => SOCIAL_PARTS.has(p))) return 'social';
  return 'other';
}

const hex = (s) =>
  [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, '0')).join('');

const titleFromSlug = (slug) =>
  slug.replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** 按逗号切一行，支持双引号包裹与 "" 转义 */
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

function normalizeEntry(slug, v) {
  if (typeof v === 'string') return { title: titleFromSlug(slug), note: '', url: v };
  if (v && typeof v === 'object' && typeof v.url === 'string') {
    return {
      title: String(v.title || '').trim() || titleFromSlug(slug),
      note: String(v.note || '').trim(),
      url: String(v.url),
    };
  }
  return null;
}

/**
 * 给一个项目创建数据层实例。
 * @param {string} dataDir 项目数据目录（里面有 store.json）
 */
export function createStore(dataDir, options = {}) {
  const DIR = path.resolve(dataDir);
  const FILE = path.join(DIR, 'store.json');
  // 站点身份从项目配置注入（siteUrl / brand.siteUrl），规则本身不认具体域名。
  const OWN_HOSTS = Array.isArray(options.ownHosts) ? options.ownHosts : [];
  const BLOCKED_REFERRERS = Array.isArray(options.blockedReferrers) ? options.blockedReferrers : [];
  let db = null;
  let timer = null;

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
        visits: normalizeVisits(parsed?.visits),
        adminIps: normalizeRules(parsed?.adminIps),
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
    // 访客统计只留最近 90 天与高频来源，避免 store.json 无限膨胀
    const visits = db.visits;
    if (visits) {
      const days = Object.keys(visits.days).sort();
      for (const k of days.slice(0, Math.max(0, days.length - 90))) delete visits.days[k];
      const trim = (map, max) => {
        const entries = Object.entries(map).sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0));
        for (const [k] of entries.slice(max)) delete map[k];
      };
      trim(visits.sources, 20);
      trim(visits.referrers, 100);
      trim(visits.pages, 200);
      // 按天明细同样只留 90 天，每天榜单与累计口径一致
      for (const k of Object.keys(visits.details || {})) {
        if (!days.includes(k) || k < days[0]) { delete visits.details[k]; continue; }
        const d = visits.details[k];
        trim(asRecord(d?.sources, {}), 20);
        trim(asRecord(d?.referrers, {}), 100);
        trim(asRecord(d?.pages, {}), 200);
      }
    }
    try {
      fs.mkdirSync(DIR, { recursive: true });
      const tmp = FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(db), 'utf8');
      fs.renameSync(tmp, FILE);
    } catch (e) {
      console.error('[store] 写盘失败:', FILE, e);
    }
  }

  function touch() {
    if (!timer) {
      timer = setTimeout(flush, FLUSH_DELAY);
      timer.unref?.();
    }
  }

  // ---------------- 评论 ----------------
  const commentKey = (slug, id) => `c_${hex(slug)}_${id}`;
  const addComment = (rec) => { get().comments[commentKey(rec.slug, rec.id)] = rec; touch(); };
  const listComments = (status = 'all') => Object.entries(get().comments)
    .filter(([, v]) => status === 'all' || v.status === status)
    .map(([key, v]) => ({ key, ...v }))
    .sort((a, b) => (a.created < b.created ? 1 : -1));
  const approvedComments = (slug) => Object.values(get().comments)
    .filter((v) => v.slug === slug && v.status === 'approved')
    .sort((a, b) => (a.created < b.created ? 1 : -1));
  const isOwnerComment = (c) => c.ip === 'admin' || (c.name === 'Taogor' && __ownerEmailHash(c.email) === OWNER_LEGACY_EMAIL);
  const displayName = (c) => (isOwnerComment(c) ? SITE_AUTHOR : c.name);
  function setCommentStatus(key, status) {
    const v = get().comments[key];
    if (!v) return false;
    v.status = status; touch(); return true;
  }
  const deleteComment = (key) => { delete get().comments[key]; touch(); };

  // ---------------- 点赞 ----------------
  const getLikes = (slugs) => {
    const likes = get().likes;
    return Object.fromEntries(slugs.map((s) => [s, Number(likes[s]) || 0]));
  };
  function bumpLike(slug, action) {
    const likes = get().likes;
    const cur = Number(likes[slug]) || 0;
    likes[slug] = action === 'like' ? cur + 1 : Math.max(0, cur - 1);
    touch(); return likes[slug];
  }

  // ---------------- goto 链接 ----------------
  function linkTable() {
    const base = {};
    for (const [slug, v] of Object.entries(get().links)) {
      const e = normalizeEntry(slug, v);
      if (e) base[slug] = e;
    }
    return base;
  }
  const getGotoTarget = (slug) => linkTable()[slug]?.url || null;
  function bumpClick(slug) {
    const d = get();
    d.clicks[slug] = (Number(d.clicks[slug]) || 0) + 1;
    touch();
  }
  const getLinkTable = () => ({ links: linkTable(), clicks: get().clicks });
  /** 点击统计只读视图：与 D1 的 listLinkHits 同一形状（按命中次数降序，slug 升序） */
  function listLinkHits() {
    return Object.entries(get().clicks || {})
      .map(([slug, hits]) => ({ slug, hits: Number(hits) || 0, updated: '' }))
      .sort((a, b) => (b.hits - a.hits) || a.slug.localeCompare(b.slug));
  }
  function saveLinks(links) {
    const clean = {};
    for (const [slug, v] of Object.entries(links)) {
      if (!/^[a-zA-Z0-9_-]+$/.test(slug)) throw new Error('非法 slug: ' + slug);
      const e = normalizeEntry(slug, v);
      if (!e || !e.url) throw new Error('缺少目标链接: ' + slug);
      if (!/^https?:\/\//.test(e.url)) throw new Error('非法目标链接: ' + e.url);
      clean[slug] = e;
    }
    get().links = clean;
    touch();
    return Object.keys(clean).length;
  }
  function parseCsv(text) {
    const lines = String(text).split(/\r?\n/)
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
  function importLinks(text, format) {
    let incoming = {};
    try { incoming = format === 'csv' ? parseCsv(text) : JSON.parse(text); }
    catch (e) { throw new Error('解析失败：' + e.message); }
    const norm = {};
    for (const [slug, v] of Object.entries(incoming || {})) {
      const e = normalizeEntry(slug, v);
      if (e && e.url) norm[slug] = e;
    }
    const merged = { ...linkTable(), ...norm };
    get().links = merged;
    touch();
    return { imported: Object.keys(norm).length, total: Object.keys(merged).length };
  }

  // ---------------- 动态 301 ----------------
  function bumpRedirectClick(from) {
    const d = get();
    d.redirectClicks[from] = (Number(d.redirectClicks[from]) || 0) + 1;
    touch();
  }
  const listRedirects = () => {
    const d = get();
    const rules = Object.values(d.redirects).map((r) => ({ ...r, hits: Number(d.redirectClicks[r.from]) || 0 }));
    return rules.sort((a, b) => (a.from < b.from ? -1 : 1));
  };
  function putRedirect(rule) {
    const d = get();
    d.redirects[rule.from] = rule;
    d.deletedRedirects = d.deletedRedirects.filter((f) => f !== rule.from);
    touch();
    return rule;
  }
  function deleteRedirect(from) {
    const d = get();
    delete d.redirects[from];
    if (!d.deletedRedirects.includes(from)) d.deletedRedirects.push(from);
    touch();
  }
  function lookupRedirect(pathname) {
    const rules = get().redirects;
    const hit = rules[pathname];
    if (hit) return hit;
    const alt = pathname.endsWith('/') ? pathname.slice(0, -1) : pathname + '/';
    return rules[alt] || null;
  }

  // ---------------- 404 ----------------
  function recordNotFound(p) {
    const d = get();
    const rec = d.notfounds[p] || { path: p, count: 0, last: '' };
    rec.count += 1; rec.last = new Date().toISOString();
    d.notfounds[p] = rec; touch();
  }
  const listNotFounds = () => Object.values(get().notfounds).sort((a, b) => b.count - a.count);
  const deleteNotFound = (p) => { delete get().notfounds[p]; touch(); };
  function clearOldNotFounds(days) {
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
  function hitRate(bucket, limit, windowMinutes = 1) {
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

  // ---------------- 访客统计 ----------------
  function trackVisit(event) {
    const ev = event && typeof event === 'object' && !Array.isArray(event) ? event : {};
    const pg = visitPath(ev.path);
    // 应用层兜底：404 页也带埋点，爬虫扫 /wp-json/*、/__*/run 等不是真人浏览。
    // 前台已经挡过 bot / 管理员 IP，这里只按路径和来源属性判断。
    if (!isTrackablePath(pg)) return { ok: true, skipped: 'path' };
    const rawHost = referrerHost(ev.referrer);
    const host = isJunkReferrer(rawHost, OWN_HOSTS, BLOCKED_REFERRERS) ? '' : rawHost;
    const source = host ? classifySource(`https://${host}/`) : 'direct';
    const v = get().visits;
    // 按 UTC+8 记日，和后台发布时间口径一致
    const day = visitDay(0);
    const rec = v.days[day] || { visitors: 0, views: 0 };
    v.total.views = (Number(v.total.views) || 0) + 1;
    rec.views = (Number(rec.views) || 0) + 1;
    if (ev.newVisitor === true) {
      v.total.visitors = (Number(v.total.visitors) || 0) + 1;
      rec.visitors = (Number(rec.visitors) || 0) + 1;
    }
    v.days[day] = rec;
    v.sources[source] = (Number(v.sources[source]) || 0) + 1;
    if (host) v.referrers[host] = (Number(v.referrers[host]) || 0) + 1;
    v.pages[pg] = (Number(v.pages[pg]) || 0) + 1;
    // 同一条浏览同时写按天明细，供概览按时段筛选；累计字段保持兼容
    if (!v.details) v.details = {};
    const detail = v.details[day] || { views: 0, sources: {}, referrers: {}, pages: {} };
    detail.views = (Number(detail.views) || 0) + 1;
    detail.sources[source] = (Number(detail.sources[source]) || 0) + 1;
    if (host) detail.referrers[host] = (Number(detail.referrers[host]) || 0) + 1;
    detail.pages[pg] = (Number(detail.pages[pg]) || 0) + 1;
    v.details[day] = detail;
    touch();
    return { ok: true, source, path: pg };
  }

  /** 清空本项目的访客统计（累计、按天、来源、页面、明细），排除 IP 名单保留 */
  function clearVisits() {
    const db = get();
    const v = db.visits || emptyVisits();
    const before = {
      visitors: Number(v.total?.visitors) || 0,
      views: Number(v.total?.views) || 0,
      days: Object.keys(v.days || {}).length,
    };
    db.visits = emptyVisits();
    touch();
    return before;
  }

  /** 按时段聚合：今天 / 昨天 / 7天 / 14天 / 本月，日期按 UTC+8 */
  function listVisits(period = 'today') {
    const v = get().visits;
    const key = ['today', 'yesterday', '7d', '14d', 'month'].includes(period) ? period : 'today';
    const { from, to } = visitPeriodRange(key);
    const rank = (map, max) => Object.entries(map)
      .map(([name, count]) => ({ name, count: Number(count) || 0 }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, max);
    const hasDetails = Object.keys(v.details || {}).length > 0;
    const range = { visitors: 0, views: 0 };
    for (const [day, x] of Object.entries(v.days)) {
      if (day < from || day > to) continue;
      range.visitors += Number(x?.visitors) || 0;
      range.views += Number(x?.views) || 0;
    }
    // 应用层清洗：明细里有逐项页面 / 来源，按同一套规则重算榜单。
    // 没有明细的老数据保持原样，不猜、不倒推。
    const merged = { sources: {}, referrers: {}, pages: {} };
    const cleanDayViews = {};
    let detailViews = 0;
    let junkReferrerCount = 0;
    for (const [day, raw] of Object.entries(v.details || {})) {
      if (day < from || day > to) continue;
      const d = asRecord(raw, {});
      const pages = {};
      for (const [name, count] of Object.entries(asRecord(d.pages, {}))) {
        if (!isTrackablePath(name)) continue;
        pages[name] = Number(count) || 0;
        merged.pages[name] = (Number(merged.pages[name]) || 0) + pages[name];
      }
      const dayViews = Object.values(pages).reduce((sum, n) => sum + n, 0);
      cleanDayViews[day] = dayViews;
      detailViews += dayViews;
      for (const [name, count] of Object.entries(asRecord(d.sources, {}))) {
        merged.sources[name] = (Number(merged.sources[name]) || 0) + (Number(count) || 0);
      }
      for (const [name, count] of Object.entries(asRecord(d.referrers, {}))) {
        const n = Number(count) || 0;
        if (isJunkReferrer(name, OWN_HOSTS, BLOCKED_REFERRERS)) { junkReferrerCount += n; continue; }
        merged.referrers[name] = (Number(merged.referrers[name]) || 0) + n;
      }
    }
    // 被剔除的来源当时都算作「其他网站」，等量还回「直接访问」，总数不凭空变化。
    if (junkReferrerCount) {
      merged.sources.other = Math.max(0, (Number(merged.sources.other) || 0) - junkReferrerCount);
      merged.sources.direct = (Number(merged.sources.direct) || 0) + junkReferrerCount;
    }
    if (hasDetails) range.views = detailViews;
    const days = Object.entries(v.days)
      .map(([day, x]) => ({
        day,
        visitors: Number(x?.visitors) || 0,
        views: hasDetails && day in cleanDayViews ? cleanDayViews[day] : (Number(x?.views) || 0),
      }))
      .sort((a, b) => (a.day < b.day ? 1 : -1))
      .slice(0, 30);
    return {
      period: key, from, to,
      total: { ...v.total },
      range,
      detailViews,
      hasDetail: detailViews > 0,
      days,
      sources: rank(merged.sources, 10),
      referrers: rank(merged.referrers, 15),
      pages: rank(merged.pages, 20),
    };
  }

  // ---------------- 统计排除 IP ----------------
  /** 登录成功时记下客户端 IP；已在名单里（含命中网段）就不重复写 */
  function rememberAdminIp(raw) {
    const rule = cleanRule(raw);
    if (!rule || !validRule(rule)) return false;
    const list = get().adminIps;
    if (isExcluded(list, rule)) return false;
    list.push(rule);
    touch();
    return true;
  }

  function listAdminIps() {
    return [...get().adminIps];
  }

  function addAdminIp(raw) {
    const rule = cleanRule(raw);
    if (!rule || !validRule(rule)) return false;
    const list = get().adminIps;
    if (list.includes(rule)) return true;
    list.push(rule);
    touch();
    return true;
  }

  function removeAdminIp(raw) {
    const rule = cleanRule(raw);
    const list = get().adminIps;
    const i = list.indexOf(rule);
    if (i < 0) return false;
    list.splice(i, 1);
    touch();
    return true;
  }

  function isAdminIp(raw) {
    return isExcluded(get().adminIps, cleanRule(raw));
  }

  function describe() {
    return { dataDir: DIR, file: FILE, exists: fs.existsSync(FILE) };
  }

  function flushNow() { flush(); }

  return {
    describe, flushNow, commentKey, addComment, listComments, approvedComments,
    isOwnerComment, displayName, setCommentStatus, deleteComment,
    getLikes, bumpLike, getGotoTarget, bumpClick, getLinkTable, listLinkHits, saveLinks,
    parseCsv, importLinks, bumpRedirectClick, listRedirects, putRedirect,
    deleteRedirect, lookupRedirect, recordNotFound, listNotFounds,
    deleteNotFound, clearOldNotFounds, hitRate,
    trackVisit, listVisits, clearVisits,
    rememberAdminIp, listAdminIps, addAdminIp, removeAdminIp, isAdminIp,
  };
}
