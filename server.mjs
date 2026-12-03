/**
 * Intence（营务司）本地服务
 *
 * 一个服务管多个项目。项目注册表 = projects.local.json（本机，不进仓库）
 * 或 projects.json（进仓库的示例）。每个项目有自己的 dataDir 和清单。
 *
 * 静态后台 + /api/admin/* 接口。接口逻辑搬自 qingsong 老后台 [...path].ts，
 * 数据层走 lib/store.mjs 的 createStore（每项目独立实例）。
 *
 * 登录：ADMIN_PASSWORD 环境变量 + HMAC cookie。未设密码仅本机绑定，不要求登录。
 *
 * 启动：node server.mjs [--port 43210] [--host 127.0.0.1]
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createStore } from './lib/store.mjs';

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

// ---------------- 项目注册表 ----------------

function loadRegistry() {
  for (const name of ['projects.local.json', 'projects.json']) {
    const file = path.join(__dirname, name);
    if (!fs.existsSync(file)) continue;
    try {
      const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (Array.isArray(cfg.projects)) {
        return {
          source: name,
          defaultProject: cfg.defaultProject || cfg.projects[0]?.id,
          projects: cfg.projects.filter((p) => p.id && p.enabled !== false),
        };
      }
    } catch (e) {
      console.error(`[projects] ${name} 读取失败，跳过:`, e.message);
    }
  }
  return { source: 'builtin', defaultProject: 'default', projects: [{ id: 'default', name: '默认项目', dataDir: 'data' }] };
}

const registry = loadRegistry();
/** projectId -> store 实例（懒创建） */
const stores = new Map();
function storeFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!stores.has(p.id)) {
    const dir = path.isAbsolute(p.dataDir) ? p.dataDir : path.resolve(__dirname, p.dataDir);
    stores.set(p.id, createStore(dir));
  }
  return stores.get(p.id);
}
function currentProject(url) {
  const asked = url.searchParams.get('project');
  return (asked && registry.projects.some((p) => p.id === asked)) ? asked : registry.defaultProject;
}

// ---------------- 鉴权 ----------------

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
function needsLogin(req) {
  return ADMIN_PASSWORD !== '' && !validToken(parseCookies(req.headers.cookie)[COOKIE_NAME]);
}

// ---------------- 工具 ----------------

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png', '.webp': 'image/webp',
};

function send(res, status, body, type = 'text/plain; charset=utf-8', extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': type, 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', ...extraHeaders,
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

// ---------------- API ----------------

async function handleApi(req, res, url) {
  const route = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');

  // 登录相关：不需鉴权
  if (route === 'session') {
    return json(res, {
      authRequired: ADMIN_PASSWORD !== '',
      authenticated: !needsLogin(req),
      defaultProject: registry.defaultProject,
      projects: registry.projects.map((p) => ({
        id: p.id, name: p.name, nameEn: p.nameEn, note: p.note || '',
      })),
      registrySource: registry.source,
    });
  }
  if (route === 'login' && req.method === 'POST') {
    const body = await readBody(req);
    if (String(body.password || '') !== ADMIN_PASSWORD) return json(res, { error: '密码错误' }, 401);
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

  // 项目信息（含数据目录，供界面显示"写到哪"）
  if (route === 'project') {
    const p = registry.projects.find((x) => x.id === currentProject(url));
    return json(res, {
      ...p,
      dataDirResolved: path.isAbsolute(p.dataDir) ? p.dataDir : path.resolve(__dirname, p.dataDir),
      store: storeFor(p.id).describe(),
    });
  }

  // 清单：优先项目自己的 manifest，否则公共的
  if (route === 'manifest') {
    const p = registry.projects.find((x) => x.id === currentProject(url));
    let manifestFile = path.join(PUBLIC_DIR, 'manifest.json');
    if (p?.manifest) {
      const candidate = path.isAbsolute(p.manifest) ? p.manifest : path.resolve(__dirname, p.manifest);
      if (fs.existsSync(candidate)) manifestFile = candidate;
    }
    try {
      return send(res, 200, fs.readFileSync(manifestFile, 'utf8'), MIME['.json']);
    } catch (e) { return json(res, { error: String(e) }, 500); }
  }

  if (!route.startsWith('admin/')) return json(res, { error: 'not found: /api/' + route }, 404);
  const sub = route.slice('admin/'.length);
  const store = storeFor(currentProject(url));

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
        if (!key || !['approve', 'spam', 'delete', 'reply'].includes(action)) return json(res, { error: 'bad request' }, 400);
        if (action === 'delete') { store.deleteComment(key); return json(res, { ok: true }); }
        if (action === 'reply') {
          const parent = store.listComments('all').find((c) => c.key === key);
          if (!parent) return json(res, { error: 'not found' }, 404);
          const content = String(body.content || '').trim().slice(0, 2000);
          if (!content) return json(res, { error: 'empty reply' }, 400);
          store.addComment({
            id: crypto.randomUUID().replace(/-/g, ''), slug: parent.slug,
            name: String(body.name || '').trim().slice(0, 50) || '站长',
            email: '', website: '', content, status: 'approved', ip: 'admin',
            created: new Date().toISOString(), reply_to: parent.reply_to || parent.id,
          });
          return json(res, { ok: true });
        }
        const ok = store.setCommentStatus(key, action === 'approve' ? 'approved' : 'spam');
        return ok ? json(res, { ok: true }) : json(res, { error: 'not found' }, 404);
      }
      if (sub === 'links/import') {
        try { return json(res, { ok: true, ...store.importLinks(String(body.text || ''), body.format) }); }
        catch (e) { return json(res, { error: e.message }, 400); }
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
        const { links, force } = body;
        if (!links || typeof links !== 'object' || Array.isArray(links)) return json(res, { error: 'bad links' }, 400);
        // 防误操作：全量保存时若条数骤减超过 10%，要求带 force=true。
        // 正常编辑/删几条不会被拦；误把半份数据提交上去会被挡住。
        const before = Object.keys(store.getLinkTable().links).length;
        const after = Object.keys(links).length;
        if (!force && before > 0 && after < before * 0.9) {
          return json(res, {
            error: `条数从 ${before} 骤降到 ${after}，疑似误操作。确认要删这么多请带 force=true`,
            before, after,
          }, 409);
        }
        try { return json(res, { ok: true, count: store.saveLinks(links) }); }
        catch (e) { return json(res, { error: e.message }, 400); }
      }
      if (sub === 'redirects') {
        const { from, to, code } = body;
        if (!from || !String(from).startsWith('/') || !to) return json(res, { error: 'from 必须以 / 开头，to 必填' }, 400);
        if (!/^https?:\/\//.test(to) && !String(to).startsWith('/')) return json(res, { error: 'to 必须是 /path 或完整 URL' }, 400);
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
  if (req.method !== 'GET') return send(res, 405, 'Method not allowed');
  const full = safePath(req.url || '/');
  if (!full) return send(res, 403, 'Forbidden');
  fs.readFile(full, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    send(res, 200, data, MIME[path.extname(full).toLowerCase()] || 'application/octet-stream');
  });
});

// 退出时刷所有项目的数据
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.once(sig, () => {
    for (const s of stores.values()) s.flushNow();
    process.exit(0);
  });
}

server.listen(PORT, HOST, () => {
  console.log(`Intence 已启动：http://${HOST}:${PORT}`);
  console.log(`项目注册表：${registry.source}（${registry.projects.length} 个项目）`);
  for (const p of registry.projects) {
    const dir = path.isAbsolute(p.dataDir) ? p.dataDir : path.resolve(__dirname, p.dataDir);
    console.log(`  · ${p.id} → ${dir}${fs.existsSync(path.join(dir, 'store.json')) ? '' : '（store.json 不存在，首次写入时创建）'}`);
  }
  console.log(`登录：${ADMIN_PASSWORD ? '已启用' : '未启用（仅本机开发）'}`);
  console.log('按 Ctrl+C 停止。');
});
