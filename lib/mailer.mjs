/**
 * mailer.mjs —— 极简 SMTP 发信客户端（只用 Node 标准库，零依赖）。
 *
 * 为什么不用 nodemailer：Intence 主机上是直接 `node server.mjs`，没有 npm install 这一步，
 * 引入依赖就得改部署流程。发信只需要 AUTH + MAIL/RCPT/DATA 这几条命令，标准库足够。
 *
 * 支持：
 *   - 加密：encryption = ssl（465 隐式 TLS）/ starttls（25/587 明文起手后升级）/ none（明文，仅本机调试）
 *   - 认证：AUTH LOGIN / AUTH PLAIN（按服务端 EHLO 能力自动选）
 *   - 中文主题 / 发件人名：MIME base64 编码；正文 base64，避免换行与点填充问题
 *   - 超时：整体 20 秒，超时 destroy socket
 *
 * 用法：await sendMail(cfg, { to, subject, text }) → { ok:true, messageId }
 * cfg = { host, port, encryption, user, pass, from, fromName }
 */
import net from 'node:net';
import tls from 'node:tls';
import os from 'node:os';

const TIMEOUT_MS = 20000;

function encodeHeader(s) {
  const str = String(s ?? '');
  // 纯 ASCII 可原样写，减少编码噪音；含非 ASCII 才用 RFC 2047 base64
  return /^[\x20-\x7E]*$/.test(str) ? str : `=?UTF-8?B?${Buffer.from(str, 'utf8').toString('base64')}?=`;
}

/** 按行解析 SMTP 响应。多行形如 "250-first\r\n250 second"，末行第 4 字符是空格。 */
class SmtpSession {
  constructor() {
    this.buf = '';
    this.lines = [];
    this.waiter = null;
    this.onLine = this.onLine.bind(this);
    this.onError = this.onError.bind(this);
  }

  attach(socket) {
    this.socket = socket;
    socket.setEncoding('utf8');
    socket.on('data', this.onLine);
    socket.on('error', this.onError);
  }

  detach() {
    if (!this.socket) return;
    this.socket.off('data', this.onLine);
    this.socket.off('error', this.onError);
  }

  onError(err) {
    if (this.waiter) { const w = this.waiter; this.waiter = null; w.reject(err); }
  }

  onLine(chunk) {
    this.buf += chunk;
    let idx;
    while ((idx = this.buf.indexOf('\r\n')) >= 0) {
      const line = this.buf.slice(0, idx);
      this.buf = this.buf.slice(idx + 2);
      if (!this.waiter) continue; // 未等待时的推送（如 greeting 提前到）忽略，靠 expect 消费
      this.lines.push(line);
      // 末行判定：第 4 个字符不是 '-'（空格、或行更短）
      if (line.length < 4 || line[3] !== '-') {
        const w = this.waiter; this.waiter = null;
        const lines = this.lines; this.lines = [];
        w.resolve(lines);
      }
    }
  }

  expect() {
    if (this.waiter) return Promise.reject(new Error('SMTP 会话忙'));
    return new Promise((resolve, reject) => { this.waiter = { resolve, reject }; });
  }

  async command(cmd) {
    const p = this.expect();
    this.socket.write(cmd + '\r\n');
    const lines = await p;
    const last = lines[lines.length - 1] || '';
    const code = Number(last.slice(0, 3));
    if (code >= 400) throw new Error(`SMTP ${cmd.split(' ')[0]} 失败：${last.slice(4) || last}`);
    return { code, lines };
  }

  /** DATA 阶段：写一个多行载荷直到点结束；payload 已按 base64，行内不会有前导点 */
  async data(payload) {
    const p = this.expect();
    this.socket.write('DATA\r\n');
    const last = (await p).slice(-1)[0] || '';
    if (Number(last.slice(0, 3)) !== 354) throw new Error(`SMTP DATA 被拒：${last}`);
    const p2 = this.expect();
    this.socket.write(payload.replace(/\r?\n/g, '\r\n') + '\r\n.\r\n');
    const last2 = (await p2).slice(-1)[0] || '';
    if (Number(last2.slice(0, 3)) >= 400) throw new Error(`SMTP 发信失败：${last2}`);
  }
}

function connectRaw(host, port, secure) {
  return new Promise((resolve, reject) => {
    const opts = { host, port: Number(port), servername: host };
    const socket = secure ? tls.connect(opts) : net.connect(opts);
    const onConnect = () => { cleanup(); resolve(socket); };
    const onErr = (e) => { cleanup(); reject(e); };
    const cleanup = () => { socket.off('connect', onConnect); socket.off('secureConnect', onConnect); socket.off('error', onErr); };
    socket.on(secure ? 'secureConnect' : 'connect', onConnect);
    socket.on('error', onErr);
  });
}

function upgradeTls(session, host) {
  return new Promise((resolve, reject) => {
    const plain = session.socket;
    session.detach();
    const tlsSocket = tls.connect({ socket: plain, servername: host }, () => {
      session.attach(tlsSocket);
      resolve();
    });
    tlsSocket.once('error', (e) => { session.detach(); reject(e); });
  });
}

/**
 * 发送一封纯文本邮件。
 * @param {object} cfg  { host, port, encryption, user, pass, from, fromName }
 * @param {object} msg  { to, subject, text }
 */
export async function sendMail(cfg, msg) {
  const host = String(cfg?.host || '').trim();
  const port = Number(cfg?.port || 0);
  const encryption = ['ssl', 'starttls', 'none'].includes(cfg?.encryption) ? cfg.encryption : 'starttls';
  const user = String(cfg?.user || '').trim();
  const pass = String(cfg?.pass || '');
  const from = String(cfg?.from || cfg?.user || '').trim();
  if (!host || !port) throw new Error('SMTP 未配置主机或端口');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) throw new Error('发件邮箱格式不对');
  const to = String(msg?.to || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error('收件邮箱格式不对');

  const session = new SmtpSession();
  let socket = null;
  let timer = null;
  try {
    socket = await connectRaw(host, port, encryption === 'ssl');
    session.attach(socket);
    timer = setTimeout(() => socket.destroy(new Error('SMTP 连接超时')), TIMEOUT_MS);

    await session.expect(); // 220 greeting

    let hello = await session.command(`EHLO ${osHostname()}`);
    const caps = hello.lines.join('\n').toUpperCase();

    if (encryption === 'starttls') {
      if (!caps.includes('STARTTLS')) throw new Error('服务端不支持 STARTTLS');
      await session.command('STARTTLS');
      await upgradeTls(session, host);
      hello = await session.command(`EHLO ${osHostname()}`);
    }

    if (user) {
      const caps2 = hello.lines.join('\n').toUpperCase();
      if (caps2.includes('AUTH PLAIN') || /\bPLAIN\b/.test(caps2)) {
        await session.command(`AUTH PLAIN ${Buffer.from(`\0${user}\0${pass}`, 'utf8').toString('base64')}`);
      } else if (caps2.includes('AUTH LOGIN')) {
        let r = await session.command('AUTH LOGIN');
        if (r.code === 334) r = await session.command(Buffer.from(user, 'utf8').toString('base64'));
        if (r.code === 334) await session.command(Buffer.from(pass, 'utf8').toString('base64'));
      } else {
        throw new Error('服务端不支持 AUTH LOGIN/PLAIN');
      }
    }

    await session.command(`MAIL FROM:<${from}>`);
    await session.command(`RCPT TO:<${to}>`);

    const subject = encodeHeader(msg.subject || '(无主题)');
    const fromHeader = msg.fromName ? `${encodeHeader(msg.fromName)} <${from}>` : `<${from}>`;
    const bodyB64 = Buffer.from(String(msg.text ?? ''), 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n');
    const payload = [
      `From: ${fromHeader}`,
      `To: <${to}>`,
      `Subject: ${subject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      bodyB64,
    ].join('\r\n');
    await session.data(payload);
    try { await session.command('QUIT'); } catch { /*  closing 干净退出即可 */ }

    return { ok: true, to, messageId: `<${Date.now()}@intence>` };
  } finally {
    if (timer) clearTimeout(timer);
    session.detach();
    if (socket && !socket.destroyed) socket.destroy();
  }
}

function osHostname() {
  try { return os.hostname(); } catch { return 'localhost'; }
}
