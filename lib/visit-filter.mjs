/**
 * 访客统计的应用层清洗规则（2026-12-09）。
 *
 * 只回答一个问题：「这条浏览该不该算进概览」。不含 IP / UA 过滤
 * （那两道在前台埋点和后台排除名单里，规则见 lib/admin-ips.mjs）。
 *
 * 两类脏数据：
 *   1. 路径不是页面：维护脚本 /__hscleanup/run、WordPress 遗留的
 *      /wp-json/*、/feed、接口和后台入口等。404 页也带埋点，爬虫扫这些
 *      路径时会被算成页面浏览量。
 *   2. 来源不是外部网站：本站域名（站内跳转被当成「其他网站」）、
 *      登录回调域名（accounts.google.com 等）、IP / localhost 直连。
 *   3. 当天本来就不存在的地址：404 页也有埋点，爬虫扫 WordPress 时代的老地址
 *      （/item/*.html 等）会被当成页面浏览。用站点自己的 404 明细按天对齐剔除。
 *
 * 规则保持保守：拿不准的一律保留，宁可少挡不误伤真人访问。
 */

/** 这些前缀的路径一定不是内容页面 */
const NON_PAGE_PREFIXES = [
  '/__',          // 内部维护脚本，如 /__hscleanup/run
  '/api/',
  '/wp-json/',
  '/wp-admin/',
  '/go/',         // 联盟跳转，只算点击，不算页面浏览
  '/admin/',
  '/managercenter/',
  '/cdn-cgi/',
];

/** 这些后缀的路径是 feed / 接口 / 静态资源，不是内容页面 */
const NON_PAGE_SUFFIXES = [
  '/feed', '/feed/',
  '.xml', '.json', '.txt', '.php', '.map', '.ico', '.css', '.js',
];

/** 登录 / 技术回调域名，不是用户主动从外部网站点进来的来源 */
const TECHNICAL_REFERRERS = new Set([
  'accounts.google.com',
  'login.live.com',
  'appleid.apple.com',
  'localhost',
]);

/** 归一化路径：去 query / hash，补前导斜杠，统一小写用于匹配 */
export function normalizeVisitPath(raw) {
  let s = String(raw ?? '').split('?')[0].split('#')[0].trim();
  if (!s) return '';
  if (!s.startsWith('/')) s = '/' + s;
  return s.slice(0, 200);
}

/** 这条路径能不能算页面浏览 */
export function isTrackablePath(raw) {
  const p = normalizeVisitPath(raw);
  if (!p) return false;
  const lower = p.toLowerCase();
  if (NON_PAGE_PREFIXES.some((prefix) => lower.startsWith(prefix))) return false;
  if (NON_PAGE_SUFFIXES.some((suffix) => lower.endsWith(suffix))) return false;
  return true;
}

/** 时间戳归到 UTC+8 的「日」键，与统计的 day 口径一致；解析不了返回空串 */
export function visitDayKey(value) {
  const t = Date.parse(String(value ?? ''));
  if (!Number.isFinite(t)) return '';
  return new Date(t + 8 * 3600000).toISOString().slice(0, 10);
}

/**
 * 「哪天有哪些路径本来就不存在」的索引：day -> Set(路径)。
 *
 * 404 页也带埋点，爬虫扫老地址（WordPress 时代的 /item/*.html、/top-marketplaces/
 * 之类）每次都会命中 404 页并上报一条浏览。这些地址在站点的 404 明细里本来就有，
 * 按同一天对齐即可剔除，不必把路径写死成名单。
 *
 * 只比对同一天：昨天还是 404 的地址今天上线了，今天的浏览照常算。
 * 入参是 404 记录，字段名兼容 path/name + created_at/last 几种写法。
 */
export function deadPathsByDay(rows) {
  const index = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const path = normalizeVisitPath(row?.path ?? row?.name ?? '');
    const day = visitDayKey(row?.created_at ?? row?.createdAt ?? row?.last ?? '');
    if (!path || !day) continue;
    let set = index.get(day);
    if (!set) { set = new Set(); index.set(day, set); }
    set.add(path);
  }
  return index;
}

/** 这条路径当天是否 404（不存在，不能算页面浏览） */
export function isDeadPathOn(index, day, raw) {
  const set = index instanceof Map ? index.get(day) : null;
  if (!set || !set.size) return false;
  return set.has(normalizeVisitPath(raw));
}

/** 主机名归一化：去 www. / 端口，统一小写，拒绝非法值 */
export function normalizeHost(raw) {
  let host = String(raw ?? '').trim().toLowerCase();
  if (host.startsWith('[')) host = host.slice(1, host.indexOf(']') > 0 ? host.indexOf(']') : undefined);
  host = host.replace(/^www\./, '').replace(/:\d+$/, '');
  if (!host || host.length > 253) return '';
  if (!/^[a-z0-9.-]+$/.test(host)) return '';
  if (host.startsWith('.') || host.endsWith('.') || host.includes('..')) return '';
  return host;
}

/** 从完整 referrer 取主机名；非 http(s) 或非法值返回空串 */
export function referrerHostOf(referrer) {
  try {
    const u = new URL(String(referrer ?? ''));
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return normalizeHost(u.hostname);
  } catch {
    return '';
  }
}

/** 是否本站域名（含 www / 非 www 及子域）；ownHosts 为空时不误判 */
export function isOwnHost(host, ownHosts = []) {
  const h = normalizeHost(host);
  if (!h || !Array.isArray(ownHosts) || !ownHosts.length) return false;
  return ownHosts.some((raw) => {
    const own = normalizeHost(raw);
    return own && (h === own || h.endsWith('.' + own));
  });
}

/**
 * 这条来源域名是否不该进「来源站点」榜。
 * 空主机名表示直接访问，不能丢；本站 / 登录回调 / IP / 额外黑名单才算垃圾。
 */
export function isJunkReferrer(raw, ownHosts = [], blocked = []) {
  const host = referrerHostOf(raw) || normalizeHost(raw);
  if (!host) return false;
  if (isOwnHost(host, ownHosts)) return true;
  if (TECHNICAL_REFERRERS.has(host)) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return true;
  return (Array.isArray(blocked) ? blocked : []).some((value) => {
    const b = normalizeHost(value);
    return b && (host === b || host.endsWith('.' + b));
  });
}
