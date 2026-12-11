/**
 * smtp.mjs —— 后台 SMTP 配置（按项目一套，存 <dataDir>/smtp.json）。
 *
 * 像 WordPress 的 SMTP 插件那样：填主机/端口/加密方式/账号密码/发件人，保存后能测试、能发信。
 * 密码用 SESSION_SECRET（同 TOTP 密钥）加密落盘，不明文写进文件；读到内存后只在发信时用。
 * 下发给前端时密码永远用占位符，避免来回编辑把密文覆盖掉。
 *
 * 配置形状：{
 *   enabled: boolean,          // 是否启用发信（关闭时接口直接报错）
 *   host, port, encryption,    // encryption: ssl | starttls | none
 *   user, passEnc,             // passEnc = 加密后的密码；用户名明文
 *   from, fromName,            // 发件邮箱与显示名
 * }
 */
import fs from 'node:fs';
import path from 'node:path';
import { writeTextAtomic } from './tsdata.mjs';
import { encryptSecret, decryptSecret } from './totp.mjs';

const MASK = '••••••••';
export const SMTP_MASK = MASK;
export const ENCRYPTIONS = ['ssl', 'starttls', 'none'];

function cleanStr(v, max = 300) { return String(v ?? '').trim().slice(0, max); }

export function normalizeSmtp(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const port = Number(src.port);
  return {
    enabled: src.enabled === true,
    host: cleanStr(src.host, 200),
    port: Number.isFinite(port) && port > 0 && port <= 65535 ? Math.round(port) : 587,
    encryption: ENCRYPTIONS.includes(src.encryption) ? src.encryption : 'starttls',
    user: cleanStr(src.user, 200),
    passEnc: typeof src.passEnc === 'string' ? src.passEnc : '',
    from: cleanStr(src.from, 200),
    fromName: cleanStr(src.fromName, 120),
  };
}

export function createSmtp({ dataDir, secret = '' }) {
  const dir = path.isAbsolute(String(dataDir || 'data')) ? String(dataDir) : path.resolve(process.cwd(), dataDir || 'data');
  const file = path.join(dir, 'smtp.json');

  function read() {
    try { return normalizeSmtp(JSON.parse(fs.readFileSync(file, 'utf8'))); }
    catch { return normalizeSmtp(null); }
  }
  /** 明文密码（仅服务端内部发信用） */
  function password() { return decryptSecret(read().passEnc, secret); }

  /** 下发给前端的形状：密码用占位符，并带一个 hasPassword 标记 */
  function publicConfig() {
    const c = read();
    return {
      enabled: c.enabled, host: c.host, port: c.port, encryption: c.encryption,
      user: c.user, pass: c.passEnc ? MASK : '', from: c.from, fromName: c.fromName,
      hasPassword: Boolean(c.passEnc),
    };
  }

  /**
   * 写入配置。patch.pass 为 MASK 或空字符串时保留旧密码（不覆盖），
   * 传其他值则加密存新密码；传 '__CLEAR__' 清空密码。
   */
  function write(patch) {
    const p = patch && typeof patch === 'object' ? patch : {};
    const cur = read();
    let passEnc = cur.passEnc;
    if ('pass' in p) {
      const v = String(p.pass ?? '');
      if (v === '__CLEAR__') passEnc = '';
      else if (v && v !== MASK) passEnc = encryptSecret(v, secret);
      // MASK / 空：保留旧值
    }
    const next = normalizeSmtp({
      enabled: 'enabled' in p ? p.enabled : cur.enabled,
      host: 'host' in p ? p.host : cur.host,
      port: 'port' in p ? p.port : cur.port,
      encryption: 'encryption' in p ? p.encryption : cur.encryption,
      user: 'user' in p ? p.user : cur.user,
      passEnc,
      from: 'from' in p ? p.from : cur.from,
      fromName: 'fromName' in p ? p.fromName : cur.fromName,
    });
    writeTextAtomic(file, JSON.stringify(next, null, 2) + '\n');
    return publicConfig();
  }

  /** 拼出 mailer.sendMail 用的 cfg */
  function mailConfig() {
    const c = read();
    return {
      host: c.host, port: c.port, encryption: c.encryption,
      user: c.user, pass: password(), from: c.from || c.user, fromName: c.fromName,
    };
  }

  return { file, read, write, publicConfig, password, mailConfig };
}
