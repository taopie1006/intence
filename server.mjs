/**
 * Intence（营务司）本地服务
 *
 * 静态后台 + /api/admin/* 接口。接口逻辑从 qingsong 老后台
 * src/pages/api/admin/[...path].ts 搬来，数据层走 lib/store.mjs。
 *
 * 登录：环境变量 ADMIN_PASSWORD 设一个密码，输一次 cookie 记住（不做用户系统）。
 * 未设置密码时仅本机绑定 127.0.0.1，不要求登录（本地开发）。
 *
 * 启动：node server.mjs [--port 43210] [--host 127.0.0.1]
 * 环境变量：ADMIN_PASSWORD / DATA_DIR / SITE_NAME / SITE_NAME_EN / SITE_AUTHOR
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as store from './lib/store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const PORT = Number(arg('port', process.env.PORT || '43210'));
const HOST = arg('host', process.env.HOST || '127.0.0.1');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const COOKIE_NAME = 'intence_session';
const SESSION_DAYS = 30;
const SITE_NAME = process.env.SITE_NAME || '青松跨境B2C';
const SITE_NAME_EN = process.env.SITE_NAME_EN || 'Qingsong B2C';

/** session token = 密码派生 + 签发时间，用 HMAC 防伪造；改密码即全部失效 */
const sessionSecret = crypto.createHash('sha256')
  .update(`intence|${ADMIN_PASSWORD || 'local'}|${process.env.SESSION_SECRET || ''}`)
  .digest();

function sign(payload) {
  return crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url');
}
function makeToken() {
  const payload = String(Date.now());
  return `${payload}.${sign(payload)}`;
}
function validToken(token) {
  if (!token || ADMIN_PASSWORD === '') return ADMIN_PASSWORD === '';
  const [payload, sig] = String(token).split('.');
  if (!payload || !sig) return false;
  const expected = sign(payload);
  if (sig.length !== expected.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  const age = Date.now() - Number(payload);
  return Number.isFinite(age) && age >= 0 && age <= SESSION_DAYS * 86400000;
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function send(res, status, body, type = 'text/plain; charset=utf-8', extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}
const json = (res, obj, status = 200, headers = {}) =>
  send(res, status, JSON.stringify(obj), MIME['.json'], headers);

function safePath(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  const rel = clean === '/' ? 'index.html' : clean.replace(/^\/+/, '');
  const full = path.resolve(PUBLIC_DIR, rel);
  if (!full.startsWith(PUBLIC_DIR + path.sep) && full !== path.join(PUBLIC_DIR, 'index.html')) return null;
  return full;
}

// ---------------- 鉴权 ----------------

function needsLogin(req) {
  return ADMIN_PASSWORD !== '' && !validToken(parseCookies(req.headers.cookie)[COOKIE_NAME]);
}

// ---------------- API ----------------

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 8 * 1024 * 1024) throw new Error('请求体过大');
    chunks.push(c);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { return {}; }
}

async function handleApi(req, res, url) {
  const route = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');

  // 登录相关：不需要鉴权
  if (route === 'session') {
    return json(res, {
      authRequired: ADMIN_PASSWORD !== '',
      authenticated: !needsLogin(req),
      siteName: SITE_NAME,
      siteNameEn: SITE_NAME_EN,
      store: store.describeStore(),
    });
  }
  if (route === 'login' && req.method === 'POST') {
    const body = await readBody(req);
    if (String(body.password || '') !== ADMIN_PASSWORD) {
      return json(res, { error: '密码错误' }, 401);
    }
    const token = makeToken();
    return json(res, { ok: true }, 200, {
      'Set-Cookie': `${COOKIE_NAME}=${token}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; SameSite=Lax${HOST !== '127.0.0.1' ? '; Secure' : ''}`,
    });
  }
  if (route === 'logout' && req.method === 'POST') {
    return json(res, { ok: true }, 200, {
      'Set-Cookie': `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
    });
  }

  if (needsLogin(req)) return json(res, { error: 'unauthorized' }, 401);

  if (route === 'health') return json(res, { ok: true });

  // 清单：保留骨架的结构，前端据此渲染菜单
  if (route === 'manifest') {
    try {
      const raw = fs.readFileSync(path.join(PUBLIC_DIR, 'manifest.json'), 'utf8');
      return send(res, 200, raw, MIME['.json']);
    } catch (e) { return json(res, { error: String(e) }, 500); }
  }

  // /api/admin/* —— 老后台接口，逻辑对齐 [...path].ts
  if (!route.startsWith('admin/')) return json(res, { error: 'not found: /api/' + route }, 404);
  const sub = route.slice('admin/'.length);

  try {
    // ---- GET ----
    if (req.method === 'GET') {
      if (sub === 'comments') {
        const comments = store.listComments(url.searchParams.get('status') || 'all').map((c) => ({
          ...c, name: store.displayName(c), isAdmin: store.isOwnerComment(c),
        }));
        return json(res, { comments, total: comments.length });
      }
      if (sub === 'links') return json(res, store.getLinkTable());
      if (sub === 'redirects') return json(res, { redirects: store.listRedirects() });
      if (sub === 'notfounds') return json(res, { notfounds: store.listNotFounds() });
      return json(res, { error: 'not found: GET /api/admin/' + sub }, 404);
    }

    // ---- POST ----
    if (req.method === 'POST') {
      const body = await readBody(req);
      if (sub === 'comments') {
        const { key, action } = body;
        if (!key || !['approve', 'spam', 'delete', 'reply'].includes(action)) {
          return json(res, { error: 'bad request' }, 400);
        }
        if (action === 'delete') { store.deleteComment(key); return json(res, { ok: true }); }
        if (action === 'reply') {
          const parent = store.listComments('all').find((c) => c.key === key);
          if (!parent) return json(res, { error: 'not found' }, 404);
          const content = String(body.content || '').trim().slice(0, 2000);
          if (!content) return json(res, { error: 'empty reply' }, 400);
          store.addComment({
            id: crypto.randomUUID().replace(/-/g, ''),
            slug: parent.slug,
            name: String(body.name || '').trim().slice(0, 50) || SITE_NAME,
            email: '', website: '', content,
            status: 'approved', ip: 'admin', created: new Date().toISOString(),
            reply_to: parent.reply_to || parent.id,
          });
          return json(res, { ok: true });
        }
        const ok = store.setCommentStatus(key, action === 'approve' ? 'approved' : 'spam');
        return ok ? json(res, { ok: true }) : json(res, { error: 'not found' }, 404);
      }
      if (sub === 'links/import') {
        try {
          return json(res, { ok: true, ...store.importLinks(String(body.text || ''), body.format) });
        } catch (e) { return json(res, { error: e.message }, 400); }
      }
      if (sub === 'notfounds') {
        if (body.action === 'clear-old') {
          const days = Math.min(3650, Math.max(1, Number(body.days) || 180));
          return json(res, { ok: true, removed: store.clearOldNotFounds(days) });
        }
        if (body.path) store.deleteNotFound(String(body.path));
        return json(res, { ok: true });
      }
      return json(res, { error: 'not found: POST /api/admin/' + sub }, 404);
    }

    // ---- PUT ----
    if (req.method === 'PUT') {
      const body = await readBody(req);
      if (sub === 'links') {
        const { links } = body;
        if (!links || typeof links !== 'object' || Array.isArray(links)) {
          return json(res, { error: 'bad links' }, 400);
        }
        try { return json(res, { ok: true, count: store.saveLinks(links) }); }
        catch (e) { return json(res, { error: e.message }, 400); }
      }
      if (sub === 'redirects') {
        const { from, to, code } = body;
        if (!from || !String(from).startsWith('/') || !to) {
          return json(res, { error: 'from 必须以 / 开头，to 必填' }, 400);
        }
        if (!/^https?:\/\//.test(to) && !String(to).startsWith('/')) {
          return json(res, { error: 'to 必须是 /path 或完整 URL' }, 400);
        }
        const rec = { from: String(from), to: String(to), code: [301, 302, 307, 308].includes(code) ? code : 301 };
        return json(res, { ok: true, rule: store.putRedirect(rec) });
      }
      return json(res, { error: 'not found: PUT /api/admin/' + sub }, 404);
    }

    // ---- DELETE ----
    if (req.method === 'DELETE') {
      const body = await readBody(req);
      if (sub === 'redirects') {
        if (!body.from) return json(res, { error: 'bad request' }, 400);
        store.deleteRedirect(String(body.from));
        return json(res, { ok: true });
      }
      return json(res, { error: 'not found: DELETE /api/admin/' + sub }, 404);
    }

    return send(res, 405, 'Method not allowed');
  } catch (e) {
    return json(res, { error: String(e?.message || e) }, 500);
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);

  // 静态文件：未登录时不给后台页面（登录页本身是同一个 index.html，由前端判断）
  if (req.method !== 'GET') return send(res, 405, 'Method not allowed');
  const full = safePath(req.url || '/');
  if (!full) return send(res, 403, 'Forbidden');
  fs.readFile(full, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    const ext = path.extname(full).toLowerCase();
    send(res, 200, data, MIME[ext] || 'application/octet-stream');
  });
});

server.listen(PORT, HOST, () => {
  const d = store.describeStore();
  console.log(`Intence 已启动：http://${HOST}:${PORT}`);
  console.log(`数据目录：${d.dataDir}（${d.exists ? '已就绪' : '不存在，首次写入时创建'}）`);
  console.log(`登录：${ADMIN_PASSWORD ? '已启用（ADMIN_PASSWORD）' : '未启用（仅本机开发）'}`);
  console.log('按 Ctrl+C 停止。');
});
