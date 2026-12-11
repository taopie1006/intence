/**
 * setup.mjs —— 首次安装密钥。
 *
 * 服务端启动时若发现「需要登录但 users.json 不存在」，生成一条一次性密钥，
 * 打印到控制台 / 日志（只有看得见服务器的人能拿到），并只存哈希到 <dataDir>/setup.json。
 * 凭这条密钥 + 自设的用户名密码创建第一个管理员；成功后文件删除，密钥立即失效。
 *
 * 重启不会换密钥（文件在就复用），避免「还没建号就重启导致密钥变了」。
 * 24 小时过期，防止一条旧密钥长期悬着。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { writeTextAtomic } from './tsdata.mjs';

const TTL_MS = 24 * 60 * 60 * 1000;

function hashKey(key) {
  return crypto.createHash('sha256').update(`intence-setup|${key}`).digest('hex');
}

export function createSetup({ dataDir }) {
  const file = path.join(path.resolve(dataDir), 'setup.json');

  function load() {
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!d || typeof d.hash !== 'string') return null;
      return d;
    } catch { return null; }
  }

  /** 新密钥：base32 风格，去掉易混淆字符。仅在文件不存在或过期时生成。 */
  function ensure() {
    const cur = load();
    if (cur && Number(cur.createdAt) > Date.now() - TTL_MS) return { key: null, createdAt: Number(cur.createdAt) };
    const bytes = crypto.randomBytes(15);
    const key = bytes.toString('base64url').replace(/[O0Il]/g, 'X').toUpperCase();
    writeTextAtomic(file, JSON.stringify({ hash: hashKey(key), createdAt: Date.now() }, null, 2) + '\n');
    return { key, createdAt: Date.now() };
  }

  /** 常量时间比对；过期或不存在返回 false */
  function verify(key) {
    const cur = load();
    if (!cur || Number(cur.createdAt) <= Date.now() - TTL_MS) return false;
    const got = Buffer.from(hashKey(String(key || '')).toLowerCase());
    const want = Buffer.from(String(cur.hash).toLowerCase());
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  }

  /** 建号成功后调用：抹掉密钥文件，立即失效 */
  function consume() {
    try { fs.unlinkSync(file); } catch { /* 不存在即正常 */ }
  }

  return { file, exists: () => load() !== null, ensure, verify, consume };
}
