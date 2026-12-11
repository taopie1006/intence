/**
 * invites.mjs —— 邀请码：管理员生成，凭码自助注册后台账号。
 *
 * 存 <dataDir>/invites.json：{ invites: [{ id, hash, role, email, createdBy, createdAt, expiresAt, usedBy, usedAt }] }
 * 只存哈希 + 短 id；明文 code 只在创建那一刻回显（之后无法恢复），库存库泄露也不等于放开注册。
 * 默认 7 天有效、单次使用；管理员可按 id 撤销、可查看使用记录。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { writeTextAtomic } from './tsdata.mjs';

const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashCode(code) {
  return crypto.createHash('sha256').update(`intence-invite|${code}`).digest('hex');
}
function newCode() {
  return crypto.randomBytes(12).toString('base64url').replace(/[O0Il]/g, 'X').toUpperCase();
}

export function createInvites({ dataDir }) {
  const file = path.join(path.resolve(dataDir), 'invites.json');
  function load() {
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      return Array.isArray(d?.invites) ? d.invites : [];
    } catch { return []; }
  }
  function saveAll(list) {
    writeTextAtomic(file, JSON.stringify({ invites: list }, null, 2) + '\n');
  }
  function view(inv, plainCode = '') {
    return {
      id: inv.id || '', code: plainCode, role: inv.role || 'editor', email: inv.email || '',
      createdBy: inv.createdBy || '', createdAt: inv.createdAt || '',
      expiresAt: inv.expiresAt || '', usedBy: inv.usedBy || '', usedAt: inv.usedAt || '',
      status: inv.usedAt ? 'used' : (Number(new Date(inv.expiresAt).getTime()) <= Date.now() ? 'expired' : 'active'),
    };
  }
  function list() { return load().map((x) => view(x)); }

  /**
   * 生成邀请码。返回带明文 code 的对象（只此一次可见）。
   * role 仅 admin / editor；email 可选，若填则注册邮箱必须与它一致（小写比对）。
   */
  function create({ role = 'editor', email = '', createdBy = '', ttlMs = DEFAULT_TTL_MS } = {}) {
    const r = ['admin', 'editor'].includes(role) ? role : 'editor';
    const mail = String(email || '').trim().toLowerCase();
    const code = newCode();
    const now = Date.now();
    const inv = {
      id: crypto.randomBytes(8).toString('base64url'), hash: hashCode(code), role: r, email: mail,
      createdBy: String(createdBy || ''), createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + Number(ttlMs || DEFAULT_TTL_MS)).toISOString(),
      usedBy: '', usedAt: '',
    };
    saveAll([...load(), inv]);
    // 明文只在创建这一次回显，之后列表里只剩 id 与哈希
    return view(inv, code);
  }

  function matchesHash(inv, code) {
    const got = Buffer.from(hashCode(String(code || '')).toLowerCase());
    const want = Buffer.from(String(inv.hash || '').toLowerCase());
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  }
  function findByCode(code) { return load().find((x) => matchesHash(x, code)); }
  function emailMatches(inv, email) {
    return !inv.email || String(email || '').trim().toLowerCase() === inv.email;
  }

  /** 校验邀请码是否可用；返回 { ok, reason, invite }。reason: not-found / expired / used / email-mismatch */
  function check(code, email = '') {
    const inv = findByCode(code);
    if (!inv) return { ok: false, reason: 'not-found' };
    if (inv.usedAt) return { ok: false, reason: 'used', invite: view(inv) };
    if (Number(new Date(inv.expiresAt).getTime()) <= Date.now()) return { ok: false, reason: 'expired', invite: view(inv) };
    if (!emailMatches(inv, email)) return { ok: false, reason: 'email-mismatch', invite: view(inv) };
    return { ok: true, invite: view(inv) };
  }

  /** 消费邀请码（标记为已用）。必须与注册写 users.json 在同一请求里完成。 */
  function consume(code, username, email = '') {
    const list = load();
    const inv = list.find((x) => matchesHash(x, code));
    if (!inv || !emailMatches(inv, email) || inv.usedAt) return false;
    inv.usedBy = String(username || '');
    inv.usedAt = new Date().toISOString();
    saveAll(list);
    return true;
  }

  function revoke(idOrCode) {
    const list = load();
    const next = list.filter((x) => x.id !== String(idOrCode || '') && !matchesHash(x, idOrCode));
    if (next.length === list.length) return false;
    saveAll(next);
    return true;
  }

  return { file, exists: () => list().length > 0, list, create, check, consume, revoke };
}
