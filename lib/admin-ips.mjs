/**
 * 统计排除 IP 的公共规则（2026-12-08）。
 *
 * qingsong 与 housescenery 共用一个 Intence 后台，但统计落在两个地方：
 * qingsong 写共享的 store.json，housescenery 写 Cloudflare D1。两边共用这一份
 * 匹配逻辑，避免规则漂移。规则存成字符串数组，三种写法：
 *   - 精确 IP：2400:8d60:2::1 或 43.172.198.220
 *   - CIDR：43.172.0.0/16、2400:8d60:2::/48
 *   - 前缀：43.172.（以 . 或 : 结尾，按字符串前缀匹配）
 *
 * 登录成功时由 Intence 记下客户端 IP；云端抓取器从来不登录，只能按出口网段挡。
 * 统计事件本身不存 IP —— 排除名单是唯一提到 IP 的地方。
 */

/** 只放行 IP / 网段里会出现的字符，挡住注入 */
export function cleanRule(raw) {
  const value = String(raw ?? '').trim().slice(0, 64);
  return /^[A-Za-z0-9:._%/-]+$/.test(value) ? value : '';
}

function ipv4Int(value) {
  const parts = String(value).split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    n = (n << 8) + octet;
  }
  return n >>> 0;
}

function ipv6Int(value) {
  let hex = String(value).toLowerCase();
  if (hex.includes('::')) {
    const [left = '', right = ''] = hex.split('::');
    const head = left ? left.split(':') : [];
    const tail = right ? right.split(':') : [];
    const pad = 8 - head.length - tail.length;
    if (pad < 0) return null;
    hex = [...head, ...Array(pad).fill('0'), ...tail].join(':');
  }
  const groups = hex.split(':');
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.reduce((n, g) => (n << 16n) | BigInt(parseInt(g, 16)), 0n);
}

export function validRule(value) {
  const rule = cleanRule(value);
  if (!rule) return false;
  if (rule.includes('/')) {
    const [base, bitsRaw] = rule.split('/');
    const bits = Number(bitsRaw);
    if (!Number.isInteger(bits) || bits < 0 || bits > 128) return false;
    const v4 = ipv4Int(base);
    if (v4 !== null) return bits <= 32;
    return ipv6Int(base) !== null;
  }
  if (rule.endsWith('.') || rule.endsWith(':')) return rule.length > 2;
  return ipv4Int(rule) !== null || ipv6Int(rule) !== null;
}

/** 一条规则是否命中该 IP */
export function ruleMatches(rule, ip) {
  if (!rule || !ip || rule === ip) return Boolean(rule && ip && rule === ip);
  if (rule.endsWith('.') || rule.endsWith(':')) return ip.startsWith(rule);
  const slash = rule.lastIndexOf('/');
  if (slash < 0) return false;
  const base = rule.slice(0, slash);
  const bits = Number(rule.slice(slash + 1));
  if (!Number.isInteger(bits) || bits < 0) return false;
  if (base.includes(':')) {
    if (bits > 128) return false;
    const a = ipv6Int(ip);
    const b = ipv6Int(base);
    if (a === null || b === null) return false;
    const mask = bits === 0 ? 0n : ~0n << BigInt(128 - bits);
    return (a & mask) === (b & mask);
  }
  if (bits > 32) return false;
  const a = ipv4Int(ip);
  const b = ipv4Int(base);
  if (a === null || b === null) return false;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (a & mask) === (b & mask);
}

/** 名单里任意一条命中即排除 */
export function isExcluded(rules, ip) {
  if (!Array.isArray(rules) || !ip) return false;
  return rules.some((rule) => ruleMatches(String(rule), ip));
}

/** 归一化名单：去重、只留合法规则 */
export function normalizeRules(values) {
  const out = [];
  for (const value of Array.isArray(values) ? values : []) {
    const rule = cleanRule(value);
    if (validRule(rule) && !out.includes(rule)) out.push(rule);
  }
  return out;
}
