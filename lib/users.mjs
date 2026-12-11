/**
 * users.mjs —— 用户表：dataDir/users.json，scrypt 哈希，admin / editor 两角色。
 *
 * 2026-12-04 起「用户」与「作者」合并：每条用户记录同时带作者资料
 * name（展示名，写进文章 frontmatter）/ bio。作者下拉、站点「管理」
 * 都从这张表取；旧 authors.json 仅作历史署名兼容（见 server.mjs）。
 *
 * 文件不存在时服务端回退 ADMIN_PASSWORD（现有部署不炸）。
 * 不做 OAuth / 双因素 / 字段级权限。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { writeTextAtomic } from './tsdata.mjs';
import { encryptSecret, decryptSecret, verifyRecovery } from './totp.mjs';

const NAME_RE = /^[A-Za-z0-9_-]{2,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}
function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  let got;
  try { got = crypto.scryptSync(String(password), parts[1], 64); } catch { return false; }
  const want = Buffer.from(parts[2], 'hex');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

export function createUsers({ dataDir, totpSecret = '' }) {
  const file = path.join(path.resolve(dataDir), 'users.json');
  function load() {
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      return Array.isArray(d?.users) ? d.users : [];
    } catch { return null; }
  }
  function saveAll(users) {
    writeTextAtomic(file, JSON.stringify({ users }, null, 2) + '\n');
  }
  function publicUser(u) {
    return {
      username: u.username, role: u.role, name: u.name || u.username, bio: u.bio || '',
      email: u.email || '', enabled: u.enabled !== false, v: Number(u.v || 1), createdAt: u.createdAt || '',
      twoFactor: Boolean(u.totp?.enabled),
    };
  }
  function get(username) {
    const users = load() || [];
    return users.find((u) => u.username === String(username || '')) || null;
  }
  /** 登录标识：用户名精确匹配，或邮箱（忽略大小写）匹配；邮箱撞车时拒绝登录，避免歧义 */
  function authenticate(identifier, password) {
    const users = load();
    if (!users) return null;
    const id = String(identifier || '').trim();
    let found = users.find((u) => u.username === id);
    if (!found && id.includes('@')) {
      const mail = id.toLowerCase();
      const matches = users.filter((u) => String(u.email || '').trim().toLowerCase() === mail);
      if (matches.length === 1) found = matches[0];
    }
    if (!found || found.enabled === false || !verifyPassword(password, found.passwordHash)) return null;
    return publicUser(found);
  }
  function list() { return (load() || []).map(publicUser); }
  function save({ username, password, role, name, bio, email, enabled }) {
    const key = String(username || '').trim();
    if (!NAME_RE.test(key)) throw new Error('用户名只能用字母、数字、- 和 _（2–32 位）');
    if (!['admin', 'editor'].includes(role)) throw new Error('角色只能是 admin 或 editor');
    const mail = String(email || '').trim();
    if (mail && !EMAIL_RE.test(mail)) throw new Error('邮箱格式不对');
    const display = String(name || '').trim() || key;
    const nextEnabled = enabled !== false;
    const users = load() || [];
    const i = users.findIndex((u) => u.username === key);
    if (i < 0 && !mail) throw new Error('邮箱必填');
    if (i >= 0) {
      const old = users[i];
      const losingAdmin = old.role === 'admin' && old.enabled !== false && (role !== 'admin' || !nextEnabled);
      if (losingAdmin && !users.some((u) => u.username !== key && u.role === 'admin' && u.enabled !== false)) {
        throw new Error('至少要保留一位启用的 admin');
      }
      const securityChange = Boolean(password) || old.role !== role || (old.enabled !== false) !== nextEnabled;
      users[i] = {
        ...old,
        passwordHash: password ? hashPassword(password) : old.passwordHash,
        role, name: display, bio: String(bio || '').trim(), email: mail || old.email || '', enabled: nextEnabled,
        v: Number(old.v || 1) + (securityChange ? 1 : 0),
      };
    } else {
      if (!password) throw new Error('新建用户必须设置密码');
      users.push({
        username: key, passwordHash: hashPassword(password), role,
        name: display, bio: String(bio || '').trim(), email: mail, enabled: true, v: 1,
        createdAt: new Date().toISOString(),
      });
    }
    saveAll(users);
    return publicUser(users[i >= 0 ? i : users.length - 1]);
  }
  function remove(username) {
    const users = load() || [];
    const next = users.filter((u) => u.username !== String(username || ''));
    if (next.length === users.length) return { removed: false };
    if (!next.some((u) => u.role === 'admin' && u.enabled !== false)) throw new Error('至少要保留一位启用的 admin');
    saveAll(next);
    return { removed: true, users: next.map(publicUser) };
  }

  // ---- 两步验证（TOTP）----
  function mutate(username, fn) {
    const users = load() || [];
    const i = users.findIndex((u) => u.username === String(username || ''));
    if (i < 0) throw new Error('用户不存在');
    const next = fn(users[i]);
    users[i] = next;
    saveAll(users);
    return publicUser(users[i]);
  }
  /** 生成新密钥（只回显这一次），启用后返回给用户去验证器扫码；lastCounter 用于防重放 */
  function totpSetup(username, plainSecret) {
    return mutate(username, (u) => ({
      ...u,
      totp: { enabled: false, secret: encryptSecret(plainSecret, totpSecret), lastCounter: 0, recovery: [] },
    }));
  }
  /** 验证器校验通过后正式启用，并存恢复码哈希（明文只在创建那一刻回显） */
  function totpEnable(username, recoveryHashes) {
    return mutate(username, (u) => ({
      ...u,
      totp: { ...(u.totp || {}), enabled: true, recovery: Array.isArray(recoveryHashes) ? recoveryHashes : [] },
    }));
  }
  function totpDisable(username) {
    return mutate(username, (u) => ({ ...u, totp: { enabled: false, secret: '', lastCounter: 0, recovery: [] } }));
  }
  /** 读出解密后的密钥与状态（只在服务端内部用，不下发前端）。
   *  allowPending=true 用于「绑定时校验动态码」——此时 enabled 还是 false。 */
  function totpState(username, allowPending = false) {
    const u = get(username);
    if (!u || !u.totp?.secret) return null;
    if (!allowPending && !u.totp.enabled) return null;
    return {
      enabled: Boolean(u.totp.enabled),
      secret: decryptSecret(u.totp.secret, totpSecret),
      lastCounter: Number(u.totp.lastCounter || 0),
      recoveryCount: (u.totp.recovery || []).length,
    };
  }
  /** 校验动态码；命中则推进 counter（防重放），返回 true */
  function totpCheck(username, code, verifyFn, allowPending = false) {
    const st = totpState(username, allowPending);
    if (!st || !st.secret) return false;
    const hit = verifyFn(st.secret, code, st.lastCounter);
    if (!hit) return false;
    mutate(username, (u) => ({ ...u, totp: { ...(u.totp || {}), lastCounter: hit } }));
    return true;
  }
  /** 校验并消费一个恢复码：命中则删掉该哈希（一次性），返回 true */
  function recoveryUse(username, code) {
    const u = get(username);
    if (!u?.totp?.enabled || !Array.isArray(u.totp.recovery)) return false;
    const i = u.totp.recovery.findIndex((h) => verifyRecovery(code, h));
    if (i < 0) return false;
    mutate(username, (x) => ({
      ...x,
      totp: { ...(x.totp || {}), recovery: x.totp.recovery.filter((_, j) => j !== i) },
    }));
    return true;
  }
  /** 重新生成一组恢复码（旧的全部作废） */
  function recoveryReset(username, hashes) {
    return mutate(username, (u) => ({
      ...u,
      totp: { ...(u.totp || {}), enabled: true, recovery: Array.isArray(hashes) ? hashes : [] },
    }));
  }
  return {
    file, exists: () => load() !== null, get, authenticate, list, save, remove,
    totpSetup, totpEnable, totpDisable, totpState, totpCheck, recoveryUse, recoveryReset,
  };
}

export const EDITOR_DENIED_API = new Set([
  'site', 'nav', 'footer', 'blocks', 'tools', 'products', 'links', 'types', 'type-data', 'redirects', 'users', 'visits', 'codes',
  'admin-ui', 'invites', 'smtp',
]);
export const EDITOR_DENIED_SLUGS = new Set([
  'config-site', 'appearance-login', 'system-settings', 'appearance-header', 'appearance-footer', 'appearance-blocks',
  'content-tools', 'content-affiliate', 'content-types', 'system-redirects', 'system-users', 'system-visits', 'system-codes',
]);
