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
import { createArticles } from './lib/articles.mjs';
import { createGithub } from './lib/github.mjs';
import { createDeals } from './lib/deals.mjs';
import { createTools } from './lib/tools.mjs';
import { createTaxonomy } from './lib/taxonomy.mjs';
import { createAppearance } from './lib/appearance.mjs';
import { createPages } from './lib/pages.mjs';
import { createProducts, productsDirFor } from './lib/products.mjs';
import { createContentTypes } from './lib/contenttypes.mjs';
import { createAuthors } from './lib/authors.mjs';
import { createD1 } from './lib/d1.mjs';
import { createD1Store } from './lib/d1store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

// 版本号只从 package.json 读，代码里不再写第二份
const VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version || '0.0.0';
  } catch {
    return '0.0.0';
  }
})();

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
/** projectId -> store 实例（懒创建）。source=d1 的项目走 Cloudflare D1，其余读本地 store.json */
const stores = new Map();
function storeFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!stores.has(p.id)) {
    if (p.source === 'd1') {
      stores.set(p.id, createD1Store(createD1(p.d1)));
    } else {
      const dir = path.isAbsolute(p.dataDir) ? p.dataDir : path.resolve(__dirname, p.dataDir);
      stores.set(p.id, createStore(dir));
    }
  }
  return stores.get(p.id);
}
function isD1(projectId) {
  return storeFor(projectId).describe().source === 'd1';
}
/** projectId -> articles 实例（懒创建，项目没配 articlesDir 则为 null） */
const articleStores = new Map();
function articlesFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!p.articlesDir) return null;
  if (!articleStores.has(p.id)) {
    const dir = path.resolve(p.articlesDir);
    const dataDir = path.isAbsolute(p.dataDir) ? p.dataDir : path.resolve(__dirname, p.dataDir);
    let github = null;
    if (p.github?.owner && p.github?.repo) {
      github = createGithub({
        owner: p.github.owner, repo: p.github.repo,
        branch: p.github.branch || 'main', tokenEnv: p.github.tokenEnv,
      });
    }
    articleStores.set(p.id, createArticles({
      publishMode: p.publishMode || 'github',
      repoArticlesDir: dir,
      articlesRepoDir: p.articlesRepoDir || 'src/content/articles',
      tagsRepoFile: p.tagsRepoFile || 'src/data/tags.ts',
      draftsDir: path.join(dataDir, 'articles'),
      github,
    }));
  }
  return articleStores.get(p.id);
}
function currentProject(url) {
  const asked = url.searchParams.get('project');
  return (asked && registry.projects.some((p) => p.id === asked)) ? asked : registry.defaultProject;
}
/** projectId -> deals 实例（懒创建，项目没配 dealsFile 则为 null） */
const dealStores = new Map();
function dealsFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!p.dealsFile) return null;
  if (!dealStores.has(p.id)) dealStores.set(p.id, createDeals({ csvFile: p.dealsFile }));
  return dealStores.get(p.id);
}
/** projectId -> tools 实例（懒创建，项目没配 toolsFile 则为 null） */
const toolStores = new Map();
function toolsFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!p.toolsFile) return null;
  if (!toolStores.has(p.id)) toolStores.set(p.id, createTools({ toolsFile: p.toolsFile }));
  return toolStores.get(p.id);
}

/** projectId -> products 实例：单文件 TS 数组（productsFile）或多文件 JSON 目录（productsDir） */
const productStores = new Map();
function productsFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const file = p.productsFile
    ? (path.isAbsolute(p.productsFile) ? p.productsFile : path.resolve(__dirname, p.productsFile))
    : '';
  const dir = productsDirFor(p, __dirname);
  if (!dir && !file) return null;
  if (!productStores.has(p.id)) productStores.set(p.id, createProducts({
    dir, file, varName: p.productsVar || 'PRODUCTS', mainFile: p.productsMainFile || 'products.json',
  }));
  return productStores.get(p.id);
}

/** projectId -> 作者表实例（dataDir/authors.json） */
const authorStores = new Map();
function authorsFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const dataDir = path.isAbsolute(p.dataDir || 'data') ? p.dataDir : path.resolve(__dirname, p.dataDir || 'data');
  if (!authorStores.has(p.id)) authorStores.set(p.id, createAuthors({ dataDir }));
  return authorStores.get(p.id);
}

/** projectId -> 自建内容类型实例（类型定义 + 记录都放项目 dataDir） */
const contentTypeStores = new Map();
function contentTypesFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const dataDir = path.isAbsolute(p.dataDir || 'data') ? p.dataDir : path.resolve(__dirname, p.dataDir || 'data');
  if (!contentTypeStores.has(p.id)) contentTypeStores.set(p.id, createContentTypes({ dataDir }));
  return contentTypeStores.get(p.id);
}

/** 相对路径按项目 dataDir 解析（注册表里的路径习惯写成相对项目数据目录） */
function resolveInProject(projectId, file) {
  if (!file) return '';
  if (path.isAbsolute(file)) return file;
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const dataDir = path.isAbsolute(p.dataDir || 'data') ? p.dataDir : path.resolve(__dirname, p.dataDir || 'data');
  return path.resolve(dataDir, file);
}

/** projectId -> taxonomy 实例（懒创建，项目没配 categoriesFile/tagsRepoFile 则为 null） */
const taxonomyStores = new Map();
function taxonomyFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const categoriesFile = p.categoriesFile || '';
  const tagsFile = p.tagsFile || p.tagsRepoFile || '';
  if (!categoriesFile || !tagsFile) return null;
  if (!taxonomyStores.has(p.id)) {
    taxonomyStores.set(p.id, createTaxonomy({
      categoriesFile, tagsFile,
      taxonomyFile: resolveInProject(p.id, p.taxonomyFile),
    }));
  }
  return taxonomyStores.get(p.id);
}

/** projectId -> 页面实例（src/content/pages/*.md，本地模式） */
const pageStores = new Map();
function pagesFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!p.pagesDir) return null;
  if (!pageStores.has(p.id)) pageStores.set(p.id, createPages({ pagesDir: p.pagesDir }));
  return pageStores.get(p.id);
}

/** projectId -> 外观实例（site.ts / promos.ts） */
const appearanceStores = new Map();
function appearanceFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!p.siteFile) return null;
  if (!appearanceStores.has(p.id)) {
    appearanceStores.set(p.id, createAppearance({ siteFile: p.siteFile, promosFile: p.promosFile }));
  }
  return appearanceStores.get(p.id);
}

/** 项目的清单文件（外观区块的定义写在清单里） */
function manifestPathFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (p?.manifest) {
    const candidate = path.isAbsolute(p.manifest) ? p.manifest : path.resolve(__dirname, p.manifest);
    if (fs.existsSync(candidate)) return candidate;
  }
  return path.join(PUBLIC_DIR, 'manifest.json');
}
function blockDefsFor(projectId) {
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPathFor(projectId), 'utf8'));
    const item = (manifest.items || []).find((x) => x.slug === 'appearance-blocks');
    const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
    return (item?.blocks || []).map((b) => {
      const fileKey = b.sourceKey && p[b.sourceKey] ? p[b.sourceKey] : b.file;
      return { ...b, file: fileKey };
    });
  } catch { return []; }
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
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.avif': 'image/avif',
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
      version: VERSION,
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

  // 类目 / 标签：给文章编辑器的类目点选控件用。配了源文件就直接读源，不再依赖 JSON 副本。
  if (route === 'taxonomy') {
    const p = registry.projects.find((x) => x.id === currentProject(url));
    const tax = taxonomyFor(p?.id);
    if (tax) {
      try { return json(res, tax.picker()); }
      catch (e) { return json(res, { error: e.message }, 500); }
    }
    const candidates = [];
    if (p?.taxonomyFile) {
      candidates.push(resolveInProject(p.id, p.taxonomyFile));
    }
    const dataDir = path.isAbsolute(p?.dataDir || 'data') ? p.dataDir : path.resolve(__dirname, p?.dataDir || 'data');
    candidates.push(path.join(dataDir, 'categories.json'));
    for (const file of candidates) {
      if (!fs.existsSync(file)) continue;
      try {
        return json(res, JSON.parse(fs.readFileSync(file, 'utf8')));
      } catch { /* 继续试下一个 */ }
    }
    return json(res, { categories: [], tags: [] });
  }

  // 项目信息（含数据目录，供界面显示"写到哪"）
  if (route === 'project') {
    const p = registry.projects.find((x) => x.id === currentProject(url));
    const arts = articlesFor(p.id);
    return json(res, {
      ...p,
      dataDirResolved: path.isAbsolute(p.dataDir) ? p.dataDir : path.resolve(__dirname, p.dataDir),
      articlesDirResolved: p.articlesDir ? (path.isAbsolute(p.articlesDir) ? p.articlesDir : path.resolve(__dirname, p.articlesDir)) : null,
      store: storeFor(p.id).describe(),
      articles: arts ? arts.describe() : null,
    });
  }

  // 清单：优先项目自己的 manifest，否则公共的
  if (route === 'manifest') {
    const p = registry.projects.find((x) => x.id === currentProject(url));
    try {
      return send(res, 200, fs.readFileSync(manifestPathFor(p.id), 'utf8'), MIME['.json']);
    } catch (e) { return json(res, { error: String(e) }, 500); }
  }

  if (!route.startsWith('admin/')) return json(res, { error: 'not found: /api/' + route }, 404);
  const sub = route.slice('admin/'.length);

  // ---- 文章：草稿 → 发布（GitHub），照搬老后台两步机制 ----
  if (sub.startsWith('articles')) {
    const arts = articlesFor(currentProject(url));
    if (!arts) return json(res, { error: '该项目未配置 articlesDir，不能管理文章' }, 400);
    try {
      if (req.method === 'GET') {
        const slug = url.searchParams.get('slug');
        if (slug) {
          const found = arts.read(slug);
          if (!found) return json(res, { error: '文章不存在' }, 404);
          return json(res, { slug, ...found });
        }
        return json(res, { articles: arts.list() });
      }
      if (req.method === 'POST') {
        const body = await readBody(req);
        // 保存草稿
        if (sub === 'articles') {
          const slug = String(body.slug || '');
          const md = String(body.md || '');
          if (!slug || !md) return json(res, { error: 'slug 和 md 必填' }, 400);
          try { return json(res, arts.save(slug, md, body.sha)); }
          catch (e) { return json(res, { error: e.message }, 400); }
        }
        // 发布 / 更新：commit 到 GitHub
        if (sub === 'articles/publish') {
          const slug = String(body.slug || '');
          if (!slug) return json(res, { error: 'slug 必填' }, 400);
          try { return json(res, await arts.publish(slug, Boolean(body.overwrite))); }
          catch (e) {
            const status = e.status === 404 ? 404 : 400;
            return json(res, { error: e.message }, status);
          }
        }
        // 图片上传：直接写主机静态目录（图床模式），或提交到 GitHub
        if (sub === 'articles/upload-local') {
          const p = registry.projects.find((x) => x.id === currentProject(url));
          if (!p.uploadDir) return json(res, { error: '该项目未配置 uploadDir，不能上传图片' }, 400);
          const images = Array.isArray(body.images) ? body.images : [];
          if (!images.length) return json(res, { error: '没有待上传的图片' }, 400);
          if (images.length > 60) return json(res, { error: '一次最多 60 张图片' }, 400);
          const now = new Date();
          const ym = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
          const baseDir = path.resolve(p.uploadDir, ym);
          fs.mkdirSync(baseDir, { recursive: true, mode: 0o755 });
          const stamp = now.getTime().toString(36);
          const urls = [];
          for (let i = 0; i < images.length; i++) {
            const item = images[i] || {};
            const m = String(item.data || '').match(/^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,(.+)$/i);
            if (!m) return json(res, { error: `第 ${i + 1} 张：仅支持 png/jpg/webp/gif/svg` }, 400);
            const bytes = Buffer.from(m[2], 'base64');
            if (!bytes.length || bytes.length > 4 * 1024 * 1024) return json(res, { error: '图片不能超过 4 MB' }, 400);
            const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase().replace('svg+xml', 'svg');
            const base = String(item.name || 'image').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '-').slice(0, 60) || 'image';
            const filename = `${base}-${stamp}-${i.toString(36)}.${ext}`;
            const abs = path.join(baseDir, filename);
            if (path.dirname(abs) !== baseDir) return json(res, { error: '非法文件名' }, 400);
            fs.writeFileSync(abs, bytes, { mode: 0o644 });
            urls.push(`/wp-content/uploads/${ym}/${filename}`);
          }
          return json(res, { ok: true, urls, url: urls[0], local: true });
        }
        return json(res, { error: 'not found: POST /api/admin/' + sub }, 404);
      }
      if (req.method === 'DELETE') {
        const body = await readBody(req);
        const slug = String(body.slug || '');
        if (!slug) return json(res, { error: 'slug 必填' }, 400);
        try {
          const what = arts.remove(slug);
          return json(res, { ok: true, removed: what });
        } catch (e) { return json(res, { error: e.message }, 400); }
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: String(e?.message || e) }, 500);
    }
  }

  // ---- 优惠活动：直接读写项目的 deals.csv（前台构建链的编辑源） ----
  if (sub === 'deals' || sub.startsWith('deals/')) {
    const deals = dealsFor(currentProject(url));
    if (!deals) return json(res, { error: '该项目未配置 dealsFile，不能管理优惠活动' }, 400);
    try {
      if (req.method === 'GET' && sub === 'deals') {
        return json(res, { deals: deals.read().deals, file: deals.file });
      }
      if (req.method === 'POST' && sub === 'deals/import') {
        const body = await readBody(req);
        return json(res, { ok: true, ...deals.importText(String(body.text || '')) });
      }
      if (req.method === 'PUT' && sub === 'deals') {
        const body = await readBody(req);
        return json(res, { ok: true, count: deals.write(body.deals) });
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }

  // ---- 页面：src/content/pages/*.md（源码 + 预览，保存即写项目文件） ----
  if (sub.startsWith('pages')) {
    const pages = pagesFor(currentProject(url));
    if (!pages) return json(res, { error: '该项目未配置 pagesDir，不能管理页面' }, 400);
    try {
      if (req.method === 'GET') {
        const slug = url.searchParams.get('slug');
        if (slug) {
          const found = pages.read(slug);
          return found ? json(res, { slug, ...found }) : json(res, { error: '页面不存在' }, 404);
        }
        return json(res, { pages: pages.list() });
      }
      if (req.method === 'POST' && sub === 'pages') {
        const body = await readBody(req);
        if (!body.slug || !body.md) return json(res, { error: 'slug 和 md 必填' }, 400);
        return json(res, pages.save(body.slug, body.md));
      }
      if (req.method === 'DELETE' && sub === 'pages') {
        const body = await readBody(req);
        if (!body.slug) return json(res, { error: 'slug 必填' }, 400);
        return json(res, { ok: true, removed: pages.remove(body.slug) });
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }

  // ---- 外观：站点信息 / 页头 / 页脚 / 区块管理器 ----
  if (['site', 'nav', 'footer', 'blocks'].includes(sub)) {
    const appearance = appearanceFor(currentProject(url));
    if (!appearance) return json(res, { error: '该项目未配置 siteFile，不能管理外观' }, 400);
    try {
      if (req.method === 'GET') {
        if (sub === 'site') return json(res, { values: appearance.read().site, file: appearance.files.site });
        if (sub === 'nav') return json(res, { nav: appearance.read().nav, file: appearance.files.site });
        if (sub === 'footer') {
          const d = appearance.read();
          return json(res, { columns: d.columns, socials: d.socials, file: d.files.site });
        }
        const defs = blockDefsFor(currentProject(url));
        return json(res, { blocks: defs.map((def) => appearance.readBlock(def)) });
      }
      if (req.method === 'PUT') {
        const body = await readBody(req);
        if (sub === 'site') return json(res, { ok: true, ...appearance.writeSection('site', body.values || {}) });
        if (sub === 'nav') return json(res, { ok: true, ...appearance.writeSection('nav', body.nav) });
        if (sub === 'footer') {
          appearance.writeSection('columns', body.columns);
          appearance.writeSection('socials', body.socials);
          return json(res, { ok: true });
        }
        if (sub === 'blocks') {
          const def = blockDefsFor(currentProject(url)).find((x) => x.slug === body.slug);
          if (!def) return json(res, { error: `清单里没有区块 ${body.slug || '(空)'}` }, 400);
          return json(res, { ok: true, ...appearance.writeBlock(def, body.value) });
        }
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }

  // ---- 分类：一个菜单两个 tab，写回项目的 categories.ts（类目树）与 tags.ts（标签） ----
  if (sub === 'taxonomy') {
    const tax = taxonomyFor(currentProject(url));
    if (!tax) return json(res, { error: '该项目未配置 categoriesFile / tagsFile，不能管理分类' }, 400);
    try {
      if (req.method === 'GET') return json(res, tax.read());
      if (req.method === 'PUT') {
        const body = await readBody(req);
        return json(res, { ok: true, ...tax.write(body) });
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }

  // ---- 精选工具：读写项目的 src/data/tools.ts（工具目录 + 分类树 + 首页精选 Tab） ----
  if (sub === 'tools') {
    const tools = toolsFor(currentProject(url));
    if (!tools) return json(res, { error: '该项目未配置 toolsFile，不能管理工具目录' }, 400);
    try {
      if (req.method === 'GET') return json(res, tools.read());
      if (req.method === 'PUT') {
        const body = await readBody(req);
        return json(res, { ok: true, ...tools.write(body) });
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }

  // ---- 联盟产品：读 productsFile（TS 数组）或 products/*.json（按来源文件分组写回） ----
  if (sub === 'products') {
    const products = productsFor(currentProject(url));
    if (!products) return json(res, { error: '该项目未配置 productsFile 或 productsDir，不能管理联盟产品' }, 400);
    try {
      if (req.method === 'GET') return json(res, products.read());
      if (req.method === 'PUT') {
        const body = await readBody(req);
        return json(res, { ok: true, count: products.write(body.products) });
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }

  // ---- 作者表：dataDir/authors.json（文章作者下拉 + 作者归档 slug 共用） ----
  if (sub === 'authors') {
    const authors = authorsFor(currentProject(url));
    if (!authors) return json(res, { error: '该项目未配置 dataDir，不能管理作者' }, 400);
    try {
      if (req.method === 'GET') return json(res, authors.names());
      const body = await readBody(req);
      if (req.method === 'POST') return json(res, { ok: true, ...authors.save(body.author || body) });
      if (req.method === 'PUT') return json(res, { ok: true, ...authors.save(body.author || body, String(body.slug || '')) });
      if (req.method === 'DELETE') return json(res, { ok: true, ...authors.remove(String(body.slug || '')) });
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }

  // ---- 自建内容类型：类型定义（content-types.json）+ 各类型记录（content-types/<slug>.json） ----
  if (sub === 'types') {
    const types = contentTypesFor(currentProject(url));
    try {
      if (req.method === 'GET') return json(res, types.list());
      if (req.method === 'POST') {
        const body = await readBody(req);
        return json(res, { ok: true, ...types.saveType(body.type, '') });
      }
      if (req.method === 'PUT') {
        const body = await readBody(req);
        return json(res, { ok: true, ...types.saveType(body.type, String(body.slug || '')) });
      }
      if (req.method === 'DELETE') {
        const body = await readBody(req);
        return json(res, { ok: true, ...types.removeType(String(body.slug || ''), body.deleteData !== false) });
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }
  if (sub === 'type-data') {
    const types = contentTypesFor(currentProject(url));
    try {
      const slug = url.searchParams.get('type') || '';
      if (req.method === 'GET') return json(res, types.readItems(slug));
      if (req.method === 'PUT') {
        const body = await readBody(req);
        return json(res, { ok: true, ...types.writeItems(String(body.type || slug), body.items) });
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }

  const store = storeFor(currentProject(url));

  try {
    // ---- GET ----
    if (req.method === 'GET') {
      if (sub === 'comments') {
        const comments = (await store.listComments(url.searchParams.get('status') || 'all')).map((c) => ({
          ...c, name: store.displayName(c), isAdmin: store.isOwnerComment(c),
        }));
        return json(res, { comments, total: comments.length });
      }
      if (sub === 'links') return json(res, await store.getLinkTable());
      if (sub === 'redirects') {
        if (isD1(currentProject(url))) return json(res, { error: 'D1 数据源没有跳转规则表（/go 走联盟短链）' }, 400);
        return json(res, { redirects: store.listRedirects() });
      }
      if (sub === 'notfounds') return json(res, { notfounds: await store.listNotFounds() });
      return json(res, { error: 'not found: GET /api/admin/' + sub }, 404);
    }

    // ---- POST ----
    if (req.method === 'POST') {
      const body = await readBody(req);
      if (sub === 'comments') {
        const { key, action } = body;
        if (!key || !['approve', 'spam', 'delete', 'reply'].includes(action)) return json(res, { error: 'bad request' }, 400);
        if (action === 'delete') { await store.deleteComment(key); return json(res, { ok: true }); }
        if (action === 'reply') {
          const parent = (await store.listComments('all')).find((c) => c.key === key);
          if (!parent) return json(res, { error: 'not found' }, 404);
          const content = String(body.content || '').trim().slice(0, 2000);
          if (!content) return json(res, { error: 'empty reply' }, 400);
          await store.addComment({
            id: crypto.randomUUID().replace(/-/g, ''), slug: parent.slug,
            name: String(body.name || '').trim().slice(0, 50) || '站长',
            email: '', website: '', content, status: 'approved', ip: 'admin',
            created: new Date().toISOString(), reply_to: parent.reply_to || parent.id,
          });
          return json(res, { ok: true });
        }
        const ok = await store.setCommentStatus(key, action === 'approve' ? 'approved' : 'spam');
        return ok ? json(res, { ok: true }) : json(res, { error: 'not found' }, 404);
      }
      if (sub === 'links/import') {
        try { return json(res, { ok: true, ...(await store.importLinks(String(body.text || ''), body.format)) }); }
        catch (e) { return json(res, { error: e.message }, 400); }
      }
      if (sub === 'notfounds') {
        if (body.action === 'clear-old') {
          const days = Math.min(3650, Math.max(1, Number(body.days) || 180));
          return json(res, { ok: true, removed: await store.clearOldNotFounds(days) });
        }
        if (body.path) await store.deleteNotFound(String(body.path));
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
        const before = Object.keys((await store.getLinkTable()).links).length;
        const after = Object.keys(links).length;
        if (!force && before > 0 && after < before * 0.9) {
          return json(res, {
            error: `条数从 ${before} 骤降到 ${after}，疑似误操作。确认要删这么多请带 force=true`,
            before, after,
          }, 409);
        }
        try { return json(res, { ok: true, count: await store.saveLinks(links) }); }
        catch (e) { return json(res, { error: e.message }, 400); }
      }
      if (sub === 'redirects') {
        if (isD1(currentProject(url))) return json(res, { error: 'D1 数据源没有跳转规则表（/go 走联盟短链）' }, 400);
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
        if (isD1(currentProject(url))) return json(res, { error: 'D1 数据源没有跳转规则表（/go 走联盟短链）' }, 400);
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

  // 各项目的上传目录挂载为静态资源（后台预览文章时正文图 / 封面能直接显示）
  const pathname = decodeURIComponent(url.pathname);
  for (const p of registry.projects) {
    if (!p.uploadDir) continue;
    const prefix = p.uploadPrefix || '/wp-content/uploads/';
    if (!pathname.startsWith(prefix)) continue;
    const dir = path.resolve(p.uploadDir);
    const full = path.resolve(dir, pathname.slice(prefix.length));
    if (!full.startsWith(dir + path.sep)) return send(res, 403, 'Forbidden');
    return fs.readFile(full, (err, data) => {
      if (err) return send(res, 404, 'Not found');
      send(res, 200, data, MIME[path.extname(full).toLowerCase()] || 'application/octet-stream');
    });
  }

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
  console.log(`Intence v${VERSION} 已启动：http://${HOST}:${PORT}`);
  console.log(`项目注册表：${registry.source}（${registry.projects.length} 个项目）`);
  for (const p of registry.projects) {
    if (p.source === 'd1') {
      console.log(`  · ${p.id} → D1 ${p.d1?.databaseId || '(未配置)'}（凭证 ${p.d1?.tokenEnv || 'CLOUDFLARE_API_TOKEN'}）`);
      continue;
    }
    const dir = path.isAbsolute(p.dataDir) ? p.dataDir : path.resolve(__dirname, p.dataDir);
    console.log(`  · ${p.id} → ${dir}${fs.existsSync(path.join(dir, 'store.json')) ? '' : '（store.json 不存在，首次写入时创建）'}`);
  }
  console.log(`登录：${ADMIN_PASSWORD ? '已启用' : '未启用（仅本机开发）'}`);
  console.log('按 Ctrl+C 停止。');
});
