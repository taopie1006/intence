/**
 * totp.mjs —— TOTP 二次验证（RFC 6238），零第三方依赖，只用 node:crypto。
 *
 * 设计：
 * - 密钥 20 字节 base32，AES-256-GCM 加密后存 users.json（密钥来自 SESSION_SECRET / 环境变量）。
 * - 校验窗口 ±1 步（30s 一步），一次性消费防重放（用 lastCounter 记录）。
 * - 恢复码 10 个，存 scrypt 哈希，登录时一次性消费；全用完还能用管理员在用户面板重置。
 * - 加密密钥没配时退化为固定派生值并告警（仅本地开发）；线上必须在 .env 配 SESSION_SECRET。
 */
import crypto from 'node:crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PERIOD = 30;
const DIGITS = 6;
const WINDOW = 1;
const STEP_MS = PERIOD * 1000;

function encKey(secret) {
  return crypto.createHash('sha256')
    .update(`intence-totp|${secret || 'local-dev-only'}`)
    .digest();
}

export function newSecret() {
  const buf = crypto.randomBytes(20);
  let bits = '';
  for (const b of buf) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return out;
}

export function encryptSecret(plain, secret) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', encKey(secret), iv);
  const data = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return `gcm$${iv.toString('base64url')}$${c.getAuthTag().toString('base64url')}$${data.toString('base64url')}`;
}

export function decryptSecret(blob, secret) {
  const p = String(blob || '').split('$');
  if (p.length !== 4 || p[0] !== 'gcm') return '';
  try {
    const c = crypto.createDecipheriv('aes-256-gcm', encKey(secret), Buffer.from(p[1], 'base64url'));
    c.setAuthTag(Buffer.from(p[2], 'base64url'));
    return Buffer.concat([c.update(Buffer.from(p[3], 'base64url')), c.final()]).toString('utf8');
  } catch { return ''; }
}

function decodeB32(str) {
  const s = String(str || '').toUpperCase().replace(/=+$/, '').replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const ch of s) bits += B32.indexOf(ch).toString(2).padStart(5, '0');
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}

export function codeAt(secretB32, counter) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', decodeB32(secretB32)).update(msg).digest();
  const off = hmac[hmac.length - 1] & 0x0f;
  const bin = ((hmac[off] & 0x7f) << 24) | (hmac[off + 1] << 16) | (hmac[off + 2] << 8) | hmac[off + 3];
  return String(bin % (10 ** DIGITS)).padStart(DIGITS, '0');
}

/**
 * 校验动态码。返回命中的 counter（用于防重放），失败返回 0。
 * 只在 [now±WINDOW] 里找，窗口外的老码一律不认。
 */
export function verifyCode(secretB32, code, lastCounter = 0, at = Date.now()) {
  const want = String(code || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(want)) return 0;
  const now = Math.floor(at / STEP_MS);
  for (let c = now - WINDOW; c <= now + WINDOW; c++) {
    if (c <= Number(lastCounter || 0)) continue;
    if (codeAt(secretB32, c) === want) return c;
  }
  return 0;
}

export function provisioningUri(secretB32, account, issuer = 'Intence') {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({
    secret: secretB32, issuer, algorithm: 'SHA1', digits: String(DIGITS), period: String(PERIOD),
  });
  return `otpauth://totp/${label}?${params}`;
}

// ---- 恢复码 ----

export function newRecoveryCodes(n = 10) {
  return Array.from({ length: n }, () => {
    const raw = crypto.randomBytes(9).toString('hex').toUpperCase();
    return `${raw.slice(0, 6)}-${raw.slice(6, 12)}-${raw.slice(12, 18)}`;
  });
}

/** 规范化恢复码输入：去空白、去连字符、转大写，方便用户复制粘贴 */
export function normalizeRecovery(code) {
  return String(code || '').toUpperCase().replace(/[\s-]/g, '');
}

export function hashRecovery(code) {
  return crypto.scryptSync(normalizeRecovery(code), 'intence-recovery', 64).toString('hex');
}

export function verifyRecovery(code, hash) {
  try {
    const got = crypto.scryptSync(normalizeRecovery(code), 'intence-recovery', 64);
    const want = Buffer.from(String(hash || ''), 'hex');
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  } catch { return false; }
}
