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
import { createPublisher } from './lib/publish.mjs';
import { createDeals } from './lib/deals.mjs';
import { createRedirects } from './lib/redirects.mjs';
import { createTools } from './lib/tools.mjs';
import { createTaxonomy } from './lib/taxonomy.mjs';
import { createAppearance, cleanThemeColor, cleanThemeFont } from './lib/appearance.mjs';
import { createCodes } from './lib/codes.mjs';
import { createPages } from './lib/pages.mjs';
import { createSystemPages, schemaForProject } from './lib/systempages.mjs';
import { createProducts, productsDirFor } from './lib/products.mjs';
import { createContentTypes } from './lib/contenttypes.mjs';
import { createAuthors } from './lib/authors.mjs';
import { createD1 } from './lib/d1.mjs';
import { createD1Store } from './lib/d1store.mjs';
import { writeImages } from './lib/upload.mjs';
import { createMedia } from './lib/media.mjs';
import { createRevisions } from './lib/revisions.mjs';
import { createUsers, EDITOR_DENIED_API } from './lib/users.mjs';
import { createSetup } from './lib/setup.mjs';
import { createInvites } from './lib/invites.mjs';
import { createSmtp } from './lib/smtp.mjs';
import { sendMail } from './lib/mailer.mjs';
import { newSecret as newTotpSecret, verifyCode as verifyTotpCode, newRecoveryCodes, hashRecovery, provisioningUri } from './lib/totp.mjs';
import { createAudit } from './lib/audit.mjs';
import { createUpdater, createUpdateSettings, createUpdateChannel } from './lib/updates.mjs';
import { scanFolder, browseFolders, loadRegistry, registryFileFor, addProject, removeProject } from './lib/projects.mjs';
import { createAdminUi, DEFAULT_ICON_HREF, DEFAULT_LOGIN, logoSvg } from './lib/admin-ui.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// 后台可以放在站点根的 _intence/ 子目录；INTENCE_ROOT 指向站点根。
// 没配时保持原行为（后台源码就在站点根）。
const ROOT = process.env.INTENCE_ROOT
  ? path.resolve(process.env.INTENCE_ROOT)
  : (path.basename(__dirname) === '_intence' ? path.dirname(__dirname) : __dirname);
const PUBLIC_DIR = path.join(ROOT, 'public');

// 版本号只从 package.json 读，代码里不再写第二份
const VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version || '0.0.0';
  } catch {
    return '0.0.0';
  }
})();

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

// 读 .env（KEY=VALUE，支持 # 注释与成对引号）。已存在的环境变量优先，
// 不会被文件覆盖——方便 systemd EnvironmentFile / export / CI 注入。
// 顺序：本目录 .env 全量 → 向上最多 4 层的第一个 .env 只补缺失键。
// 向上层（通常是站点根目录的 .env）跳过监听类变量，避免把站点的 PORT/HOST 带进来抢端口。
(function loadDotEnv() {
  const SKIP_UPWARD = new Set(['PORT', 'HOST', 'SOCKET', 'BASE_PATH', 'NODE_ENV', 'NODE_OPTIONS']);

  function apply(file, skip) {
    const keys = [];
    for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m) continue;
      const key = m[1];
      if (skip?.has(key) || key.startsWith('PUBLIC_')) continue;
      if (process.env[key] !== undefined) continue;
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
      keys.push(key);
    }
    return keys;
  }

  try {
    const own = path.join(ROOT, '.env');
    if (fs.existsSync(own)) apply(own);

    let dir = path.dirname(ROOT);
    for (let i = 0; i < 4; i++) {
      const file = path.join(dir, '.env');
      if (fs.existsSync(file)) {
        const keys = apply(file, SKIP_UPWARD);
        if (keys.length) console.log(`[env] 从 ${file} 补充 ${keys.length} 个变量（监听类已跳过）`);
        break;
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  } catch (e) {
    console.error('[env] 读取 .env 失败:', e.message);
  }
})();

const PORT = Number(arg('port', process.env.PORT || '43210'));
const HOST = arg('host', process.env.HOST || '127.0.0.1');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
// 与管理中心老后台一致的 token 鉴权：请求头 x-admin-token，常量时间比对。
// 现仅作隐藏应急通道（脚本 / 忘密码 / 老部署），新安装不再依赖它、登录页也不展示。
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
// 线上模式开关：设了就强制要求登录；首次进入由第一个访问者创建管理员（先到先得），之后走用户名密码。
// 不设且无 users.json / ADMIN_PASSWORD 时仍是本机免登录（本地开发）。
const AUTH_REQUIRED = /^(1|true|yes)$/i.test(process.env.AUTH_REQUIRED || '');
// 可选加固：配了 SETUP_KEY，建第一个管理员时就得填这条密钥；不配则先到先得（自用站够用）。
const SETUP_KEY = process.env.SETUP_KEY || '';
// 统一认证密钥：会话签名 + TOTP 密钥加密共用。线上务必配 SESSION_SECRET，
// 否则 token 模式（无 ADMIN_PASSWORD）会退化成固定值，TOTP 密文也可被离线解开。
const AUTH_SECRET = process.env.SESSION_SECRET || ADMIN_TOKEN || ADMIN_PASSWORD || '';
// 前台 Astro 通过内部桥接接口把 store 写操作交给本进程（唯一写者），用共享密钥校验。
// 未配置时桥接接口一律 503，避免把写通道意外暴露出去。
const STORE_SECRET = process.env.STORE_SECRET || '';
const CRON_TOKEN = process.env.INTENCE_CRON_TOKEN || '';
/** 后台入口前缀：默认 /admin；环境变量可覆盖，显式留空表示根路径（本地开发） */
function normalizeBasePath(raw) {
  let value = String(raw ?? '').trim();
  if (!value) return '';
  if (!value.startsWith('/')) value = '/' + value;
  value = value.replace(/\/+$/, '');
  if (value === '/') return '';
  if (!/^\/[A-Za-z0-9][A-Za-z0-9._~\/-]*$/.test(value) || value.includes('..') || value.includes('//')) {
    throw new Error(`BASE_PATH 不合法：${raw}（只能用字母数字、- _ . ~ /；不能有 // 或 ..；留空表示根路径）`);
  }
  return value;
}
const BASE_PATH = normalizeBasePath(process.env.BASE_PATH === undefined ? '/admin' : process.env.BASE_PATH);
// Unix domain socket，设置后优先于 PORT（反代地址用 uds://... 时填这里）
const SOCKET_PATH = process.env.SOCKET || '';
// 站点品牌（各站 .env 各配一份；不配则用中性文案与抽象图标）
const SITE_NAME = process.env.SITE_NAME || '';
const SITE_TAGLINE = process.env.SITE_TAGLINE || '';
const SITE_LOGO = process.env.SITE_LOGO || '';
const COOKIE_NAME = 'intence_session';
// 通用免统计标记：登录后台时写下，前台埋点见到就跳过这台浏览器。
// 非 HttpOnly（前端 JS 也能读），Path=/ 让同域站点请求都能带上；退出时一并清掉。
const NOCOUNT_COOKIE = 'intence_nocount';
const SESSION_DAYS = 30;
// 前台「留言板」页的 slug：评论列表按来源筛选时用它区分留言与文章评论（与前端 GUESTBOOK_SLUG 一致）
const GUESTBOOK_SLUG = 'faq-leave-message';

// ---------------- 项目注册表 ----------------

// 解析/读写/增删都在 lib/projects.mjs，这里只保留「当前注册表状态」和缓存失效
const registry = loadRegistry(ROOT);

/** 自动更新设置与注册表放同一目录：本地是项目根，主机是 shared/（current 版本目录里的符号链接指向它），升级不丢 */
function configDir() {
  for (const name of ['projects.local.json', 'projects.json']) {
    try { return path.dirname(fs.realpathSync(path.join(ROOT, name))); } catch { /* 下一项 */ }
  }
  return ROOT;
}

// ---------------- 项目注册表读写（导入 / 关闭项目）----------------
/**
 * 项目是**指针**不是副本：导入只往注册表写路径，数据仍在原来的目录里。
 * 关闭项目 = 从注册表删掉这一条，磁盘上的数据目录、前台源码一律不动。
 * 具体解析与校验在 lib/projects.mjs，这里只做「写盘 → 重读 → 清缓存」。
 */

/**
 * 写哪个文件：优先 projects.local.json（不进仓库）。
 * 仓库里的 projects.json 是示例注册表，第一次增删时先整体复制一份到 local，
 * 之后都只动 local —— 免得用户导入项目把仓库文件改脏、拉取时冲突。
 * 目录不可写（主机 shared/ 归 root）时退回写当前生效的那份，由 lib 给出明确错误。
 */
function registryFilePath() {
  const dir = configDir();
  const localFile = path.join(dir, 'projects.local.json');
  if (registry.source === 'projects.json' && !fs.existsSync(localFile)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'projects.json'), 'utf8'));
      fs.writeFileSync(localFile, JSON.stringify(cfg, null, 2) + '\n');
      return localFile;
    } catch { /* 复制不出来就退回原文件，让写盘那步报错 */ }
  }
  return registryFileFor(dir, registry.source);
}

/** 写盘后重读注册表；各面板的 store 都是按 id 懒创建，所以新增项目不用重启 */
function reloadRegistry() {
  const next = loadRegistry(ROOT);
  registry.source = next.source;
  registry.defaultProject = next.defaultProject;
  registry.projects = next.projects;
  registry.switcher = next.switcher;
}

/**
 * 注册表所在目录能不能写。主机 shared/ 归 root，服务账号写不进去 ——
 * 那台机器上「导入 / 关闭项目」本来就没有意义，左上角也就只该显示站点名。
 */
function registryWritable() {
  try { fs.accessSync(configDir(), fs.constants.W_OK); return true; } catch { return false; }
}

/**
 * 左上角要不要显示项目下拉：多项目、或注册表可写（本地开发）才显示。
 * 单项目部署（线上每个实例只有一个站点）显示「图标 + 站点名」，点一下去前台首页。
 * 注册表顶层写 projectSwitcher: true/false 可以显式覆盖这个自动判断。
 */
function projectSwitcherEnabled() {
  if (typeof registry.switcher === 'boolean') return registry.switcher;
  return registry.projects.length > 1 || registryWritable();
}

/** 项目 id 对应的缓存实例（关掉项目时清掉，避免删了还能读到旧数据） */
function dropProjectCaches(id) {
  for (const map of [stores, githubClients, articleStores, dealStores, redirectStores, toolStores, productStores, revisionStores]) {
    map.delete(id);
  }
}

function addProjectToRegistry(input) {
  const { project } = addProject({
    file: registryFilePath(),
    baseDir: ROOT,
    input,
    fallbackProjects: registry.projects,
    fallbackDefault: registry.defaultProject,
  });
  reloadRegistry();
  return project;
}

function removeProjectFromRegistry(id) {
  const { removed, defaultChanged } = removeProject({
    file: registryFilePath(),
    id,
    fallbackProjects: registry.projects,
    fallbackDefault: registry.defaultProject,
  });
  reloadRegistry();
  dropProjectCaches(id);
  // 默认项目换了，用户表 / 安装密钥 / 邀请码一起换（登录态可能失效，属于预期）
  if (defaultChanged) {
    userStore = makeUserStore();
    setupStore = createSetup({ dataDir: defaultDataDir() });
    invitesStore = createInvites({ dataDir: defaultDataDir() });
    smtpStore = createSmtp({ dataDir: defaultDataDir(), secret: AUTH_SECRET });
  }
  return { ...removed, defaultProject: registry.defaultProject };
}
const updater = createUpdater();
const updateSettings = createUpdateSettings({ file: path.join(configDir(), 'updates.json') });
// 一键升级通道：后台只写请求（shared/update-request.json）、只读状态（shared/update-status.json），
// 真正执行升级的是主机 root 的 systemd path 单元（scripts/apply-update-request.sh）。
const updateChannel = createUpdateChannel({
  requestFile: path.join(configDir(), 'update-request.json'),
  statusFile: path.join(configDir(), 'update-status.json'),
});

// 品牌（配色 / 图标）：项目配置里的通用 brand 块，不写死任何站点。
// 登录页发生在选项目之前，取 SITE_BRAND_PROJECT 指定项目的 brand（没配则用默认项目）。
const BRAND_PROJECT = process.env.SITE_BRAND_PROJECT || '';
const BRAND_VARS = {
  accent: '--accent', accentSoft: '--accent-soft', accentBorder: '--accent-border',
};
function cleanBrandColor(v) {
  const s = String(v ?? '').trim();
  return s.length <= 120 && /^[#A-Za-z0-9.,%()\s-]+$/.test(s) ? s : '';
}
function brandFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const b = p?.brand;
  if (!b || typeof b !== 'object') return null;
  const out = {};
  for (const [key] of Object.entries(BRAND_VARS)) {
    const v = cleanBrandColor(b[key]);
    if (v) out[key] = v;
  }
  for (const key of ['siteUrl', 'logo', 'favicon']) {
    if (typeof b[key] === 'string' && b[key].trim()) out[key] = b[key].trim();
  }
  return Object.keys(out).length ? out : null;
}
function loginBrand() {
  const projectId = BRAND_PROJECT || registry.defaultProject;
  const brand = brandFor(projectId) || {};
  // 登录页在选项目之前也要显示站点图标，并沿用「外观 → 样式」里的配色 / 字体
  try {
    const data = appearanceFor(projectId)?.read() || {};
    const site = data.site || {};
    const theme = data.theme || {};
    brand.theme = theme;
    if (!brand.favicon && site.favicon) brand.favicon = String(site.favicon).trim();
    if (!brand.siteUrl && site.url) brand.siteUrl = String(site.url).trim();
    if (!brand.themeColor && theme.colors?.primary) brand.themeColor = cleanThemeColor(theme.colors.primary);
    if (!brand.themeFont && theme.fontBody) brand.themeFont = cleanThemeFont(theme.fontBody);
    if (!brand.themeColor && site.themeColor) brand.themeColor = cleanThemeColor(site.themeColor);
    if (!brand.themeFont && site.themeFont) brand.themeFont = cleanThemeFont(site.themeFont);
  } catch { /* 项目还没有站点信息文件 */ }
  // 后台「系统 → 后台设置」里配的 logo / 配色 / 字体优先：登录页与顶栏共用这一份。
  // 后台样式是后台自己的，留空才回落到「外观 → 样式」那套前台配色。
  try {
    const ui = adminUiFor(projectId)?.read();
    if (ui?.login?.logo) brand.logo = ui.login.logo;
    if (ui?.lang) brand.adminLang = ui.lang;
    const style = ui?.style;
    // 只有真的配了东西才带上，否则 brand 会因为一个空对象变成「已配置」
    if (style && (style.fontBody || style.fontHeading || style.googleFont
      || Object.values(style.colors || {}).some(Boolean))) brand.adminStyle = style;
  } catch { /* 配置读不出来就沿用项目/站点 logo */ }
  return Object.keys(brand).length ? brand : null;
}
/** 外观 → 样式的 8 个语义色 + 字体，映射到后台 CSS 变量（登录页也用这一份） */
function themeCssDecls(theme) {
  const c = theme?.colors || {};
  const out = [];
  if (c.primary) out.push(
    `--accent:${c.primary}`,
    `--accent-soft:color-mix(in oklab, ${c.primary} 14%, white)`,
    `--accent-border:color-mix(in oklab, ${c.primary} 45%, white)`,
  );
  if (c.background) out.push(
    `--bg:${c.background}`,
    `--surface:color-mix(in oklab, ${c.background} 94%, white)`,
  );
  if (c.text) out.push(`--text:${c.text}`);
  if (c.textSecondary) out.push(
    `--muted:${c.textSecondary}`,
    `--muted-2:color-mix(in oklab, ${c.textSecondary} 70%, white)`,
  );
  if (c.heading) out.push(`--heading:${c.heading}`);
  if (c.link) out.push(`--link:${c.link}`);
  if (c.onPrimary) out.push(`--on-accent:${c.onPrimary}`);
  if (c.border) out.push(
    `--border:${c.border}`,
    `--border-soft:color-mix(in oklab, ${c.border} 55%, white)`,
  );
  if (theme?.fontBody) out.push(`--admin-font:${theme.fontBody}`);
  if (theme?.fontHeading || theme?.fontBody) out.push(`--admin-heading-font:${theme.fontHeading || theme.fontBody}`);
  return out;
}
function brandStyleTag(brand) {
  if (!brand) return '';
  // 用 Map 按变量名收敛：后面的来源覆盖前面的，最后落「后台设置 → 后台样式」
  const vars = new Map();
  const put = (decl) => {
    const i = String(decl).indexOf(':');
    if (i > 0) vars.set(decl.slice(0, i), decl.slice(i + 1));
  };
  for (const [key, cssVar] of Object.entries(BRAND_VARS)) if (brand[key]) vars.set(cssVar, brand[key]);
  // 站点外观里配的主色 / 字体也作用于后台（含登录页），留空则沿用项目 brand 或默认值
  for (const d of themeCssDecls(brand.theme)) put(d);
  const color = cleanThemeColor(brand.themeColor);
  if (color && !vars.has('--accent')) {
    vars.set('--accent', color);
    vars.set('--accent-soft', `color-mix(in oklab, ${color} 14%, white)`);
    vars.set('--accent-border', `color-mix(in oklab, ${color} 45%, white)`);
  }
  const font = cleanThemeFont(brand.themeFont);
  if (font && !vars.has('--admin-font')) vars.set('--admin-font', font);
  // 后台自己的样式优先级最高：留空的项不写，等于沿用前台那套
  for (const d of themeCssDecls(brand.adminStyle)) put(d);
  const decls = [...vars].map(([key, value]) => `${key}:${value}`);
  return decls.length ? `<style id="intence-brand-vars">:root{${decls.join(';')}}</style>` : '';
}

/** projectId -> store 实例（懒创建）。source=d1 的项目走 Cloudflare D1，其余读本地 store.json */
const stores = new Map();
/**
 * 项目级访客清洗配置：站点域名从通用字段 siteUrl / brand.siteUrl 读，
 * 规则代码里不出现任何站点名。没配就只启用通用规则（路径 / 技术性来源）。
 */
function visitOptionsFor(p) {
  const hosts = [];
  for (const value of [p?.siteUrl, p?.brand?.siteUrl]) {
    try {
      const u = new URL(String(value || ''));
      if (/^https?:$/.test(u.protocol) && u.hostname) hosts.push(u.hostname);
    } catch { /* 配错当没配，不影响统计 */ }
  }
  return {
    ownHosts: [...new Set(hosts)],
    blockedReferrers: Array.isArray(p?.blockedReferrers) ? p.blockedReferrers : [],
  };
}
function storeFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!stores.has(p.id)) {
    const options = visitOptionsFor(p);
    if (p.source === 'd1') {
      stores.set(p.id, createD1Store(createD1(p.d1), options));
    } else {
      const dir = path.isAbsolute(p.dataDir) ? p.dataDir : path.resolve(ROOT, p.dataDir);
      stores.set(p.id, createStore(dir, options));
    }
  }
  return stores.get(p.id);
}
function isD1(projectId) {
  return storeFor(projectId).describe().source === 'd1';
}
/** 项目 GitHub 客户端（配置里只写 owner/repo/branch/tokenEnv，令牌从环境变量读） */
const githubClients = new Map();
function githubFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!p?.github?.owner || !p.github?.repo) return null;
  if (!githubClients.has(p.id)) {
    githubClients.set(p.id, createGithub({
      owner: p.github.owner,
      repo: p.github.repo,
      branch: p.github.branch || 'main',
      tokenEnv: p.github.tokenEnv,
    }));
  }
  return githubClients.get(p.id);
}

/** projectId -> articles 实例（懒创建，项目没配 articlesDir 则为 null） */
const articleStores = new Map();
function articlesFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!p.articlesDir) return null;
  if (!articleStores.has(p.id)) {
    const dir = path.resolve(p.articlesDir);
    const dataDir = path.isAbsolute(p.dataDir) ? p.dataDir : path.resolve(ROOT, p.dataDir);
    const github = githubFor(p.id);
    articleStores.set(p.id, createArticles({
      publishMode: p.publishMode || 'github',
      repoArticlesDir: dir,
      articlesRepoDir: p.articlesRepoDir || 'src/content/articles',
      tagsRepoFile: p.tagsRepoFile || 'src/data/tags.ts',
      draftsDir: path.join(dataDir, 'articles'),
      fields: p.fields || null,
      github,
    }));
  }
  return articleStores.get(p.id);
}
/**
 * 评论列表要显示「这条评论在哪篇文章下」。D1 的 comments 表自带 page_title，
 * JSON 数据源没有，就得回文章索引里补一次。扫目录不便宜，按项目缓存 30 秒。
 */
const commentTitleCache = new Map();
function articleTitlesFor(projectId) {
  const hit = commentTitleCache.get(projectId);
  if (hit && Date.now() - hit.at < 30_000) return hit.map;
  const map = new Map();
  try {
    for (const a of (articlesFor(projectId)?.list() || [])) map.set(a.slug, a.title || '');
  } catch { /* 没配文章目录就只显示 slug */ }
  commentTitleCache.set(projectId, { at: Date.now(), map });
  return map;
}
function currentProject(url) {
  const asked = url.searchParams.get('project');
  return (asked && registry.projects.some((p) => p.id === asked)) ? asked : registry.defaultProject;
}
/** projectId -> deals 实例（dealsDir 多文件优先；否则 dataFiles.deals / 旧 dealsFile 单文件） */
const dealStores = new Map();
function dealsFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const file = dataFileFor(projectId, 'deals', 'dealsFile');
  const dir = p?.dealsDir ? (path.isAbsolute(p.dealsDir) ? p.dealsDir : resolveInProject(p.id, p.dealsDir)) : '';
  if (!dir && !file) return null;
  if (!dealStores.has(p.id)) dealStores.set(p.id, createDeals({
    csvFile: file,
    dealsDir: dir,
    fieldMap: p.dealsFieldMap || null,
    readOnly: p.dealsReadOnly === true,
  }));
  return dealStores.get(p.id);
}
/** projectId -> 跳转文件实例（redirectsFile = 项目 public/_redirects；没配就仍走 store.json / D1） */
const redirectStores = new Map();
function redirectsFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!p?.redirectsFile) return null;
  if (!redirectStores.has(p.id)) {
    redirectStores.set(p.id, createRedirects({ file: resolveInProject(p.id, p.redirectsFile) }));
  }
  return redirectStores.get(p.id);
}
/** projectId -> tools 实例（懒创建；dataFiles.tools 优先，兼容旧 toolsFile） */
const toolStores = new Map();
function toolsFor(projectId) {
  const file = dataFileFor(projectId, 'tools', 'toolsFile');
  if (!file) return null;
  if (!toolStores.has(projectId)) toolStores.set(projectId, createTools({ toolsFile: file }));
  return toolStores.get(projectId);
}

/** projectId -> products 实例：单文件 TS 数组（productsFile）或多文件 JSON 目录（productsDir） */
const productStores = new Map();
function productsFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const file = dataFileFor(projectId, 'products', 'productsFile');
  const dir = productsDirFor(p, ROOT);
  if (!dir && !file) return null;
  if (!productStores.has(p.id)) productStores.set(p.id, createProducts({
    dir, file, varName: p.productsVar || 'PRODUCTS', mainFile: p.productsMainFile || 'products.json',
  }));
  return productStores.get(p.id);
}

/** 回滚前快照用的「当前内容」：文章/页面取 md，优惠/产品取单条 JSON */
function currentContent(projectId, type, slug) {
  if (type === 'articles') {
    const arts = articlesFor(projectId);
    return arts?.read(slug)?.md || '';
  }
  if (type === 'pages') {
    const pages = pagesFor(projectId);
    return pages?.read(slug)?.md || '';
  }
  if (type === 'deals') {
    const deals = dealsFor(projectId);
    const row = deals?.read().deals.find((x) => x.id === slug);
    return row ? JSON.stringify(row, null, 2) : '';
  }
  if (type === 'products') {
    const products = productsFor(projectId);
    const keyOf = (x) => String(x?.slug || x?.id || x?.key || '');
    const row = products?.read().products.find((x) => keyOf(x) === slug);
    return row ? JSON.stringify(row, null, 2) : '';
  }
  return '';
}

/** 项目数据目录下的修订 / 日志 / 用户表（用户表按默认项目，登录时还没选项目） */
const revisionStores = new Map();
function revisionsFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const dataDir = path.isAbsolute(p.dataDir || 'data') ? p.dataDir : path.resolve(ROOT, p.dataDir || 'data');
  if (!revisionStores.has(p.id)) revisionStores.set(p.id, createRevisions({ dataDir }));
  return revisionStores.get(p.id);
}
function auditFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const dataDir = path.isAbsolute(p.dataDir || 'data') ? p.dataDir : path.resolve(ROOT, p.dataDir || 'data');
  return createAudit({ dataDir });
}
/** 用户表 / 安装密钥 / 邀请码都跟默认项目走；默认项目被换掉时一起重建（关项目时用） */
function defaultDataDir() {
  const p = registry.projects.find((x) => x.id === registry.defaultProject) || registry.projects[0];
  return path.isAbsolute(p.dataDir || 'data') ? p.dataDir : path.resolve(ROOT, p.dataDir || 'data');
}
function makeUserStore() {
  return createUsers({ dataDir: defaultDataDir(), totpSecret: AUTH_SECRET });
}
let userStore = makeUserStore();
let setupStore = createSetup({ dataDir: defaultDataDir() });
let invitesStore = createInvites({ dataDir: defaultDataDir() });
let smtpStore = createSmtp({ dataDir: defaultDataDir(), secret: AUTH_SECRET });

/** projectId -> 媒体库实例（uploadDir 递归扫描 + 引用检查 + 安全删除） */
function mediaFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!p.uploadDir) return null;
  const sources = [];
  const push = (file, type) => { if (file && fs.existsSync(file)) sources.push({ file, type }); };
  const arts = articlesFor(p.id);
  if (arts) {
    const info = arts.describe();
    for (const d of arts.listDrafts()) if (d?.slug) push(path.join(info.draftsDir, d.slug + '.json'), 'articles');
    if (info.localRepoDir) {
      try {
        for (const name of fs.readdirSync(info.localRepoDir).filter((n) => n.endsWith('.md'))) push(path.join(info.localRepoDir, name), 'articles');
      } catch { /* 文章目录不存在 */ }
    }
  }
  if (p.pagesDir) {
    try {
      for (const name of fs.readdirSync(p.pagesDir).filter((n) => n.endsWith('.md'))) push(path.join(p.pagesDir, name), 'pages');
    } catch { /* 页面目录不存在 */ }
  }
  push(dataFileFor(p.id, 'deals', 'dealsFile'), 'deals');
  push(dataFileFor(p.id, 'products', 'productsFile'), 'products');
  if (p.productsDir) {
    try {
      for (const name of fs.readdirSync(p.productsDir).filter((n) => n.endsWith('.json'))) push(path.join(p.productsDir, name), 'products');
    } catch { /* 产品目录不存在 */ }
  }
  push(dataFileFor(p.id, 'site', 'siteFile'), 'site');
  push(dataFileFor(p.id, 'promos', 'promosFile'), 'promos');
  push(dataFileFor(p.id, 'pages', 'pagesFile'), 'pages');
  const media = createMedia({
    uploadDir: path.resolve(p.uploadDir),
    uploadPrefix: p.uploadPrefix || '/wp-content/uploads/',
    sources,
  });
  return media;
}

/** projectId -> 作者表实例（dataDir/authors.json） */
const authorStores = new Map();
function authorsFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const dataDir = path.isAbsolute(p.dataDir || 'data') ? p.dataDir : path.resolve(ROOT, p.dataDir || 'data');
  if (!authorStores.has(p.id)) authorStores.set(p.id, createAuthors({ dataDir }));
  return authorStores.get(p.id);
}

/** projectId -> 自建内容类型实例（类型定义 + 记录都放项目 dataDir） */
const contentTypeStores = new Map();
function contentTypesFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const dataDir = path.isAbsolute(p.dataDir || 'data') ? p.dataDir : path.resolve(ROOT, p.dataDir || 'data');
  if (!contentTypeStores.has(p.id)) contentTypeStores.set(p.id, createContentTypes({ dataDir }));
  return contentTypeStores.get(p.id);
}

/** 相对路径按项目 dataDir 解析（注册表里的路径习惯写成相对项目数据目录） */
function resolveInProject(projectId, file) {
  if (!file) return '';
  if (path.isAbsolute(file)) return file;
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const dataDir = path.isAbsolute(p.dataDir || 'data') ? p.dataDir : path.resolve(ROOT, p.dataDir || 'data');
  return path.resolve(dataDir, file);
}

/**
 * 数据文件统一解析：dataFiles.<key> 优先（相对项目 dataDir），
 * 没有时退回旧配置字段（相对 Intence 安装目录，历史上都写绝对路径）。
 */
function dataFileFor(projectId, key, legacyField) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!p) return '';
  if (p.dataFiles?.[key]) return resolveInProject(projectId, p.dataFiles[key]);
  const legacy = legacyField ? p[legacyField] : '';
  if (!legacy) return '';
  return path.isAbsolute(legacy) ? legacy : path.resolve(ROOT, legacy);
}

/** projectId -> 发布器（内容文件 → GitHub 一次 commit） */
const publisherStores = new Map();
function publisherFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const github = githubFor(p?.id);
  if (!github) return null;
  if (!publisherStores.has(p.id)) {
    const dataDir = path.isAbsolute(p.dataDir || 'data') ? p.dataDir : path.resolve(ROOT, p.dataDir || 'data');
    // 仓库里内容 JSON 所在目录：默认 data/（qingsong 既有结构）；
    // 其他项目可在注册表配 publishRepoDir，例如 HouseScenery 的 src/data。
    const repoDir = String(p.publishRepoDir || 'data').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    const contentFiles = Object.entries(p.dataFiles || {})
      .filter(([key]) => ['site', 'code', 'categories', 'tags', 'deals', 'tools', 'products', 'promos', 'pages', 'systemPages'].includes(key))
      .map(([key, file]) => ({ local: resolveInProject(p.id, file), repo: `${repoDir}/${String(file).replace(/^.*[\\/]/, '')}`, label: key }));
    publisherStores.set(p.id, createPublisher({
      github,
      owner: p.github.owner,
      repo: p.github.repo,
      dataDir,
      contentFiles,
      articleDir: p.articlesDir ? (path.isAbsolute(p.articlesDir) ? p.articlesDir : path.resolve(ROOT, p.articlesDir)) : '',
      articleRepoDir: p.articlesRepoDir || 'src/content/articles',
      uploadDir: p.uploadDir ? (path.isAbsolute(p.uploadDir) ? p.uploadDir : path.resolve(ROOT, p.uploadDir)) : '',
      uploadRepoDir: p.uploadRepoDir || 'public/wp-content/uploads',
      includeUploads: p.publish?.includeUploads === true,
    }));
  }
  return publisherStores.get(p.id);
}

/** projectId -> taxonomy 实例（懒创建，未配置则为 null） */
const taxonomyStores = new Map();
/**
 * scope=''（默认，文章分类）：类目来自 dataFiles.categories（taxonomy.json#categories）。
 * scope='affiliate'（联盟类目/标签）：类目来自 dataFiles.productCategories（product-categories.json，根节点即数组）。
 * 标签两边共用 dataFiles.tags（taxonomy.json#tags）。
 */
function taxonomyFor(projectId, scope = '') {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const affiliate = scope === 'affiliate';
  const categoriesFile = affiliate
    ? (dataFileFor(projectId, 'productCategories', 'productCategoriesFile') || dataFileFor(projectId, 'categories', 'categoriesFile'))
    : dataFileFor(projectId, 'categories', 'categoriesFile');
  const tagsFile = dataFileFor(projectId, 'tags', 'tagsFile') || dataFileFor(projectId, 'tags', 'tagsRepoFile');
  if (!categoriesFile || !tagsFile) return null;
  const key = `${p.id}:${scope}`;
  if (!taxonomyStores.has(key)) {
    taxonomyStores.set(key, createTaxonomy({
      categoriesFile, tagsFile,
      taxonomyFile: resolveInProject(p.id, p.taxonomyFile),
      treePath: affiliate ? '' : p.taxonomy?.treePath,
      tagsPath: p.taxonomy?.tagsPath,
    }));
  }
  return taxonomyStores.get(key);
}

/** 区块页面：由 JSON 分节驱动的页面（首页 / About / Picks by Room 等），配置在项目的 blockPages */
function blockPagesFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  return (Array.isArray(p?.blockPages) ? p.blockPages : [])
    .filter((x) => x && x.id && x.file)
    .map((x) => ({
      id: String(x.id), title: String(x.title || x.id), path: String(x.path || '/'),
      file: path.isAbsolute(x.file) ? x.file : path.resolve(ROOT, x.file),
      section: x.section ? String(x.section) : '',
      // 字段化编辑的 schema；wrapKey 用于把顶层数组（如 picks-by-room.json）包成对象
      fields: Array.isArray(x.fields) ? x.fields : [],
      wrapKey: x.wrapKey ? String(x.wrapKey) : '',
    }));
}

function readBlockPage(def) {
  const data = JSON.parse(fs.readFileSync(def.file, 'utf8'));
  const raw = def.section ? data[def.section] : data;
  // 顶层数组用 wrapKey 包一层，让字段表单能按 key 渲染（写回时再解包）
  return def.wrapKey ? { [def.wrapKey]: raw } : raw;
}

/** projectId -> 页面实例（src/content/pages/*.md，本地模式） */
const pageStores = new Map();
function pagesFor(projectId) {
  const pagesDir = dataFileFor(projectId, 'pagesDir', 'pagesDir');
  const pagesFile = dataFileFor(projectId, 'pages', 'pagesFile');
  if (!pagesDir && !pagesFile) return null;
  if (!pageStores.has(projectId)) {
    const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
    const pageFields = p?.fields?.page || (p?.fields && !p.fields.article ? p.fields : null);
    pageStores.set(projectId, createPages({ pagesDir, pagesFile, fields: pageFields }));
  }
  return pageStores.get(projectId);
}

/** projectId -> 模板页实例（data/systemPages.json，文案字段来自字段 schema） */
const systemPageStores = new Map();
function systemPagesFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const file = dataFileFor(projectId, 'systemPages', 'systemPagesFile');
  const schema = schemaForProject(p);
  if (!file || !schema.length) return null;
  if (!systemPageStores.has(projectId)) {
    systemPageStores.set(projectId, createSystemPages({ file, schema }));
  }
  return systemPageStores.get(projectId);
}

/** projectId -> 外观实例（site.json / promos.json，兼容旧 site.ts / promos.ts） */
const appearanceStores = new Map();
function appearanceFor(projectId) {
  const siteFile = dataFileFor(projectId, 'site', 'siteFile');
  if (!siteFile) return null;
  if (!appearanceStores.has(projectId)) {
    const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
    appearanceStores.set(projectId, createAppearance({
      siteFile,
      promosFile: dataFileFor(projectId, 'promos', 'promosFile'),
      map: p.appearance?.map || null,
      linkKey: p.appearance?.linkKey || 'href',
    }));
  }
  return appearanceStores.get(projectId);
}

/**
 * projectId -> 后台自身界面配置（<dataDir>/admin-ui.json，按项目一套）。
 * 不读 site.json（前台数据），也不写 projects.local.json（主机 shared/ 归 root）。
 */
const adminUiStores = new Map();
function adminUiFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (!p) return null;
  const dataDir = path.isAbsolute(p.dataDir || 'data') ? p.dataDir : path.resolve(ROOT, p.dataDir || 'data');
  if (!adminUiStores.has(p.id)) adminUiStores.set(p.id, createAdminUi({ dataDir }));
  return adminUiStores.get(p.id);
}
/** 登录页发生在选项目之前：与品牌同一条规则（SITE_BRAND_PROJECT 或默认项目） */
function loginUiConfig() {
  const pid = BRAND_PROJECT || registry.defaultProject;
  try { return adminUiFor(pid)?.read().login || { ...DEFAULT_LOGIN }; }
  catch { return { ...DEFAULT_LOGIN }; }
}

/** projectId -> 自建代码配置实例（data/code.json，独立于站点信息） */
const codeStores = new Map();
function codesFor(projectId) {
  const file = dataFileFor(projectId, 'code', 'codeFile');
  if (!file) return null;
  if (!codeStores.has(projectId)) codeStores.set(projectId, createCodes({ file }));
  return codeStores.get(projectId);
}

// app 级面板基线 = demo 清单（examples/minimal-astro/manifest.json）。
// demo 只是查看后台 / 演示前台的通道，它列出的面板就是 Intence 实际拥有的功能，
// 与任何具体站点的定制无关。所以站点清单只能在这份基线上「做加法」（站点专有面板），
// 不能「做减法」（删掉或禁用 app 级面板）。以后 demo 清单加任何面板，所有站点升级后自动拥有。
// 这份文件随版本发布，且不会被站点的 apply-*-customizations 覆盖。
// 两种安装形态的基线落点：
//   1) 主仓 / 两站 release：examples/minimal-astro/manifest.json（随版本发布，站点定制脚本覆盖不到）；
//   2) 独立站点（intence init 从模板组装）：模板没有 examples/ 目录，基线就是站点根 manifest.json（同样是随版本发布的干净 17 项清单）。
// 优先读 (1)，读不到回退 (2)；都读不到就不注入，不阻断启动。
const APP_BASELINE_FILES = [
  path.join(ROOT, 'examples/minimal-astro/manifest.json'),
  path.join(ROOT, 'manifest.json'),
];
const APP_BASELINE_CACHE = { items: null };
function appBaseline() {
  if (APP_BASELINE_CACHE.items) return APP_BASELINE_CACHE.items;
  let items = [];
  for (const file of APP_BASELINE_FILES) {
    try {
      const m = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (Array.isArray(m.items) && m.items.length) {
        items = m.items.filter((x) => x.slug && x.enabled !== false).map((x) => ({ ...x, enabled: true }));
        break;
      }
    } catch { /* 读不到就试下一个落点 */ }
  }
  APP_BASELINE_CACHE.items = items;
  return items;
}
// 旧 slug 视为同一个面板：就地升级，避免外观组「登录页」与系统组「后台设置」两个入口并存
const APP_PANEL_LEGACY = { 'system-settings': 'appearance-login' };

/** 把 demo 基线里的 app 级面板强制并入站点清单：缺则补、禁则启用、旧 slug 就地升级。
 *  站点专有的面板（基线里没有的）原样保留，同 slug 的站点自定义名字/提示也不覆盖。 */
function withAppPanels(manifest) {
  const src = Array.isArray(manifest?.items) ? manifest.items : [];
  let items = src.slice();
  for (const panel of appBaseline()) {
    const legacy = APP_PANEL_LEGACY[panel.slug];
    if (legacy) {
      const canonical = items.findIndex((x) => x.slug === panel.slug);
      if (canonical >= 0) items = items.filter((x) => x.slug !== legacy);
      else items = items.map((x) => (x.slug === legacy ? { ...panel } : x));
    }
    const idx = items.findIndex((x) => x.slug === panel.slug);
    if (idx >= 0) items[idx] = { ...items[idx], enabled: true };
    else items.push({ ...panel });
  }
  return { ...manifest, items };
}

/** 项目的清单文件（外观区块的定义写在清单里） */
function manifestPathFor(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  if (p?.manifest) {
    const candidate = path.isAbsolute(p.manifest) ? p.manifest : path.resolve(ROOT, p.manifest);
    if (fs.existsSync(candidate)) return candidate;
  }
  return path.join(PUBLIC_DIR, 'manifest.json');
}
/** 启动自检：清单是否存在、站点名是否对得上、是不是在用公共默认清单。
 *  只往日志里写提示，不阻断启动、不影响接口——清单不对时界面照样打得开，只是菜单可能不是这个站的。 */
function manifestHints(p) {
  const hints = [];
  if (p.source === 'd1') return hints;
  const own = p.manifest ? (path.isAbsolute(p.manifest) ? p.manifest : path.resolve(ROOT, p.manifest)) : '';
  const ownExists = !!(own && fs.existsSync(own));
  const file = ownExists ? own : path.join(PUBLIC_DIR, 'manifest.json');
  let m;
  try { m = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { hints.push(`清单读不到：${file}（${e.code || e.message}）`); return hints; }
  if (!ownExists) {
    hints.push(p.manifest
      ? `配置的清单不存在：${own}，已回退到公共默认清单`
      : '没绑定独立清单，正在用公共默认清单（换版本后站点菜单可能丢，建议在 projects.local.json 里加 "manifest" 指到 shared/<site>.manifest.json）');
  }
  const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
  const site = norm(m.siteName);
  const names = [p.name, p.nameEn].map(norm).filter(Boolean);
  if (site && names.length && !names.some((n) => n.includes(site) || site.includes(n))) {
    hints.push(`清单站点名「${m.siteName}」和项目名「${p.name || p.id}」对不上，可能读到了别的站点的清单`);
  }
  if (!(m.items || []).some((x) => x.enabled !== false)) hints.push(`清单里没有启用的菜单项：${file}`);
  return hints;
}
function blockDefsFor(projectId) {
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPathFor(projectId), 'utf8'));
    const item = (manifest.items || []).find((x) => x.slug === 'appearance-blocks');
    return (item?.blocks || []).map((b) => {
      const key = String(b.sourceKey || '').replace(/File$/, '');
      const fileKey = key ? dataFileFor(projectId, key, b.sourceKey) : b.file;
      return { ...b, file: fileKey || b.file };
    });
  } catch { return []; }
}

// ---------------- 鉴权 ----------------

const sessionSecret = crypto.createHash('sha256')
  .update(`intence|${AUTH_SECRET || 'local'}`)
  .digest();

function sign(payload) {
  return crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url');
}
function makeToken(user, v = 1) {
  const payload = Buffer.from(JSON.stringify({
    iat: Date.now(), u: user?.username || 'admin', r: user?.role || 'admin', v: Number(v || 1),
  })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}
function validToken(token) {
  if (!token) return null;
  const [payload, sig] = String(token).split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  let data;
  try { data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); }
  catch { data = null; }
  const age = Number.isFinite(Number(data?.iat || payload)) ? Date.now() - Number(data?.iat || payload) : -1;
  if (!Number.isFinite(age) || age < 0 || age > SESSION_DAYS * 86400000) return null;
  if (data) {
    const rec = userStore.exists() ? userStore.get(String(data.u || '')) : null;
    if (userStore.exists()) {
      // 停用 / 改密 / 降级会 bump v，旧 cookie 立即失效
      if (!rec || rec.enabled === false || Number(data.v || 1) !== Number(rec.v || 1)) return null;
      return { username: rec.username, role: rec.role };
    }
    // users.json 不存在时只允许 ADMIN_PASSWORD 模式下的旧会话
    return ADMIN_PASSWORD ? { username: 'admin', role: 'admin' } : null;
  }
  // 旧版纯时间戳 cookie：只在没有用户表且有 ADMIN_PASSWORD 时兼容
  return !userStore.exists() && ADMIN_PASSWORD ? { username: 'admin', role: 'admin' } : null;
}

/**
 * 两步验证 challenge token：密码正确但账号开了 2FA 时，先签发这个短时令牌（5 分钟）。
 * 它不是会话凭证，过不了 needsLogin，只能用来换 /api/login/mfa 的正式 cookie。
 * 用独立前缀签名，避免和 30 天的会话 token 混用。
 */
const MFA_TTL = 5 * 60 * 1000;
function makeMfaToken(username) {
  const payload = Buffer.from(JSON.stringify({ p: 'mfa', iat: Date.now(), u: username })).toString('base64url');
  return `${payload}.${sign(`mfa|${payload}`)}`;
}
function validMfaToken(token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  const expected = sign(`mfa|${payload}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  let data;
  try { data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); }
  catch { return null; }
  if (data?.p !== 'mfa') return null;
  const age = Date.now() - Number(data.iat || 0);
  if (!Number.isFinite(age) || age < 0 || age > MFA_TTL) return null;
  const rec = userStore.exists() ? userStore.get(String(data.u || '')) : null;
  if (!rec || rec.enabled === false) return null;
  return rec.username;
}

/** 密码登录限流：按 IP + 用户名在内存计数，不写 store.json */
const loginFails = new Map();
function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
    || req.socket?.remoteAddress || 'unknown';
}
function loginKey(req, username) { return `${clientIp(req)}|${String(username || '')}`; }
function loginBlocked(key) {
  const hit = loginFails.get(key);
  if (!hit) return false;
  if (Date.now() > hit.until) { loginFails.delete(key); return false; }
  return hit.n >= 5;
}
function noteLoginFail(key) {
  const hit = loginFails.get(key) || { n: 0, until: Date.now() + 15 * 60 * 1000 };
  hit.n += 1;
  loginFails.set(key, hit);
}
function clearLoginFails(key) { loginFails.delete(key); }
function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
/** 定时发布的内部令牌：cron 不带后台 cookie，用 X-Intence-Cron 头校验 */
function validCron(req) {
  if (!CRON_TOKEN) return false;
  const got = Buffer.from(String(req.headers['x-intence-cron'] || ''));
  const want = Buffer.from(CRON_TOKEN);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

/** x-admin-token 与 ADMIN_TOKEN 常量时间比对（与 qingsong 老后台一致） */
function validAdminToken(req) {
  if (!ADMIN_TOKEN) return false;
  const got = Buffer.from(String(req.headers['x-admin-token'] || ''));
  const want = Buffer.from(ADMIN_TOKEN);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
/**
 * 登录方式：
 * - ADMIN_TOKEN 存在 → token（隐藏应急通道，登录页默认不展示）
 * - AUTH_REQUIRED 或 ADMIN_PASSWORD 或已有用户表 → password
 * - 都没有 → none（本机开发免登录）
 * 新安装走 AUTH_REQUIRED + 首次安装密钥建管理员，不再依赖 ADMIN_TOKEN。
 */
function authMode() {
  if (ADMIN_TOKEN) return 'token';
  if (AUTH_REQUIRED || ADMIN_PASSWORD || userStore.exists()) return 'password';
  return 'none';
}
function authRequired() {
  return authMode() !== 'none';
}
function needsLogin(req) {
  if (validAdminToken(req)) return false;
  if (!authRequired()) return false;
  return !validToken(parseCookies(req.headers.cookie)[COOKIE_NAME]);
}
/** 管理 Token 要签真实管理员：validToken 会查 users.json，签不存在的 admin 会让 cookie 立即失效 */
function tokenLoginUser() {
  if (!userStore.exists()) return null;
  return userStore.list().find((u) => u.role === 'admin' && u.enabled !== false) || null;
}
function currentUser(req) {
  if (validAdminToken(req)) return tokenLoginUser() || { username: 'admin', role: 'admin' };
  return validToken(parseCookies(req.headers.cookie)[COOKIE_NAME]) || { username: 'anonymous', role: 'admin' };
}

/** 评论区「站长」显示名：优先取当前启用的管理员展示名（如「涛哥」），否则退回 SITE_AUTHOR */
function siteOwnerName() {
  try {
    if (userStore.exists()) {
      const users = userStore.list();
      const admin = users.find((u) => u.role === 'admin' && u.enabled !== false)
        || users.find((u) => u.role === 'admin');
      if (admin?.name) return admin.name;
    }
  } catch { /* 用户表读不到时用默认署名 */ }
  return process.env.SITE_AUTHOR || '站长';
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

/**
 * 列表接口分页：只有显式带 limit 才切片；不带的旧调用方仍拿全量。
 * offset 会被夹到合法范围，前端翻到越界页时拿到的 page 就是实际页。
 */
function pageParams(url, maxLimit = 200) {
  const raw = url.searchParams.get('limit');
  if (raw === null || raw === '' || raw === 'all') return null;
  const limit = Math.max(1, Math.min(maxLimit, Number(raw) || 30));
  const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
  return { limit, offset };
}
function pageResult(items, p) {
  const count = items.length;
  const offset = Math.min(p.offset, Math.max(0, Math.ceil(count / p.limit) - 1) * p.limit);
  return {
    items: items.slice(offset, offset + p.limit),
    count, offset, limit: p.limit, page: Math.floor(offset / p.limit) + 1,
  };
}
/** 搜索过滤：必须在切片之前调用，否则「先分页再过滤」会漏掉后面的命中项 */
function filterByQuery(items, q, matcher) {
  const needle = String(q || '').trim().toLowerCase();
  if (!needle) return items;
  return items.filter((x) => {
    const hay = matcher(x);
    return String(Array.isArray(hay) ? hay.join(' ') : hay ?? '').toLowerCase().includes(needle);
  });
}
/** 数组先过滤再分页；没带 limit 时保持全量形状（旧调用方兼容） */
function listPage(items, p, q, matcher) {
  const rows = filterByQuery(items, q, matcher);
  if (!p) return { items: rows, total: rows.length };
  const r = pageResult(rows, p);
  return { items: r.items, total: r.count, offset: r.offset, limit: r.limit, page: r.page };
}
/**
 * 列表接口的响应形状：行数组放在各自的字段里（comments / messages / clicks…），
 * 总数统一叫 total，只有按页返回时才附带 offset / limit / page。
 */
function pagedBody(field, page, extra = {}) {
  const out = { [field]: page.items, total: page.total, ...extra };
  if (page.offset != null) { out.offset = page.offset; out.limit = page.limit; out.page = page.page; }
  return out;
}

/** 产品搜索：与前端原来的 valueText 口径一致 */
function productSearchText(v) {
  if (Array.isArray(v) && !v.some((x) => x && typeof x === 'object')) return v.join(', ');
  if (v && typeof v === 'object') return JSON.stringify(v, null, 2);
  return String(v ?? '');
}

/**
 * 静态资源（后台 JS/CSS 与上传图片）：带 ETag 的条件缓存。
 * API 继续 no-store；静态资源默认每次校验（max-age=0），命中回 304。
 *
 * immutable=true 只给「URL 带 ?v=<当前版本>」的后台资源：发版换版本号即换 URL，
 * 所以可以放心让浏览器和 CDN 长缓存。线上（Cloudflare 在前）这一条很关键 ——
 * no-store / max-age=0 会让每次打开后台都回源重下 290KB 的 app.js，
 * 跨境链路一抖模块就加载失败，页面只剩静态骨架。
 */
function sendStatic(req, res, data, type, opts = {}) {
  const etag = `"${crypto.createHash('sha1').update(data).digest('base64').slice(0, 27)}"`;
  const cacheControl = opts.noStore ? 'no-store'
    : opts.immutable ? 'public, max-age=31536000, immutable'
      : 'public, max-age=0, must-revalidate';
  if (!opts.noStore && req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': cacheControl });
    return res.end();
  }
  res.writeHead(200, {
    'Content-Type': type,
    'Cache-Control': cacheControl,
    ETag: etag,
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(data);
}

/** 首页里的本地 js/css 引用加上版本号，配合上面的 immutable 缓存 */
function injectAssetVersion(html) {
  const v = encodeURIComponent(VERSION);
  return String(html)
    .replace(/(\shref=")([^":]+?\.css)(")/g, `$1$2?v=${v}$3`)
    .replace(/(\ssrc=")([^":]+?\.js)(")/g, `$1$2?v=${v}$3`);
}

/**
 * 模块内部的相对 import 也要带版本，否则 app.js 是新的、md.js/i18n 还是旧的缓存。
 * 只改写 './xxx.js' 这种同目录静态导入，动态参数与绝对地址不碰。
 */
const moduleVersionCache = new Map();
function versionizeModule(full, data, ver) {
  if (!ver) return data;
  let stamp = '';
  try { const st = fs.statSync(full); stamp = `${st.mtimeMs}:${st.size}`; } catch { /* 读不到就当无缓存键 */ }
  const key = `${full}|${ver}|${stamp}`;
  const hit = moduleVersionCache.get(key);
  if (hit) return hit;
  const text = data.toString('utf8')
    .replace(/(\bfrom\s*['"])(\.\/[^'"?]+\.js)(['"])/g, `$1$2?v=${ver}$3`)
    .replace(/(\bimport\s*\(\s*['"])(\.\/[^'"?]+\.js)(['"])/g, `$1$2?v=${ver}$3`);
  const buf = Buffer.from(text, 'utf8');
  if (moduleVersionCache.size > 60) moduleVersionCache.clear();
  moduleVersionCache.set(key, buf);
  return buf;
}

/** 首页注入品牌配色 / 字体变量：登录页在选项目前就要生效，不用等 JS 执行。
    图标不在这里处理，见 injectLoginUi（那条路径不再依赖前台 favicon）。 */
function injectBrandCss(html) {
  const brand = loginBrand();
  const text = String(html);
  const tag = brandStyleTag(brand);
  return tag && text.includes('</head>') ? text.replace('</head>', `${tag}</head>`) : text;
}

/**
 * 登录页外观注入：图标 / 登录模式 / split 右侧图。
 *
 * 图标一律在 HTML 里就位——顶栏和登录卡片不再等 /api/project，
 * 也不去抓前台 favicon.ico（跨境常要 1s，这期间先闪一个默认方块）。
 * 只做字符串替换，配置值经过转义；拼不出就保持 index.html 里的内置标记。
 */
function htmlAttr(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
function htmlText(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function injectLoginUi(html) {
  const ui = loginUiConfig();
  const logo = ui.logo || '';
  const icon = logo || DEFAULT_ICON_HREF;
  let text = String(html);
  // 标签页图标：内置标记是 data URI，本身不发任何请求
  text = text.replace(
    /<link rel="icon" id="tab-favicon" href="[^"]*" data-default-href="[^"]*"\s*\/>/,
    `<link rel="icon" id="tab-favicon" href="${htmlAttr(icon)}" data-default-href="${htmlAttr(DEFAULT_ICON_HREF)}" />`,
  );
  if (logo) {
    const src = htmlAttr(logo);
    text = text.replace('<img class="brand-favicon" id="brand-favicon" alt="" hidden />',
      `<img class="brand-favicon" id="brand-favicon" alt="" src="${src}" onerror="this.hidden=true;var m=document.getElementById('brand-mark');if(m)m.removeAttribute('hidden')" />`);
    // 有 logo 就先藏内联标记，避免两张图叠在一起。
    // 注意 #brand-mark 是 <svg>：hidden 只能当属性写，赋值 .hidden 不会落到属性上
    text = text.replace('<svg class="brand-mark" id="brand-mark"',
      '<svg class="brand-mark" id="brand-mark" hidden');
    text = text.replace(/<span class="login-mark" id="login-mark">[\s\S]*?<\/span>/,
      `<img class="login-logo" id="login-logo" src="${src}" alt="" onerror="this.hidden=true;var m=document.getElementById('login-mark');if(m)m.removeAttribute('hidden')" />\n      <span class="login-mark" id="login-mark" hidden></span>`);
  }
  if (ui.mode === 'split') {
    text = text.replace('data-login-mode="center"', 'data-login-mode="split"');
    // 配了右侧图就用图；没配就用内置底色 + 站点名，别留一块空白
    const art = ui.image
      ? `<img class="login-art-img" src="${htmlAttr(ui.image)}" alt="" onerror="this.remove()" />`
      : `<div class="login-art-inner">${logoSvg('')}<p class="login-art-name">${htmlText(SITE_NAME)}</p></div>`;
    text = text.replace('<aside class="login-art" id="login-art" hidden></aside>',
      `<aside class="login-art" id="login-art">${art}</aside>`);
  }
  // 顶栏那颗语言标签先按后台设置写一遍，免得首帧中文再跳成 EN（app.js 会再确认一次）
  try {
    const uiLang = adminUiFor(BRAND_PROJECT || registry.defaultProject)?.read().lang;
    if (uiLang === 'en') {
      text = text.replace(/(<span class="lang-pill" id="lang-pill"[^>]*>)中文(<\/span>)/, '$1EN$2');
    }
  } catch { /* 读不到就保持默认 */ }
  return text;
}

/**
 * 首屏直出：把会话 / 清单 / 项目信息直接写进 HTML（`#intence-boot`）。
 * 以前这三样各要一次请求，跨境链路上串起来就是一两秒，用户先看到的是
 * 空壳侧栏 + 「加载中…」+ 默认方块图标。注进去后前端解析完就能画出最终样子。
 * 只注入 JSON 数据，菜单文案仍由前端按语言渲染，不做服务端 HTML 拼装。
 */
function injectBootState(html, req) {
  let url;
  try { url = new URL(req.url || '/', 'http://localhost'); }
  catch { url = new URL('/', 'http://localhost'); }
  const state = { session: sessionPayload(req) };
  // 后台语言与后台样式：登录页也要按「系统 → 后台设置」显示，所以不跟登录态绑定
  try {
    const ui = adminUiFor(currentProject(url))?.read();
    if (ui) state.adminUi = { lang: ui.lang, style: ui.style };
  } catch { /* 没配置就用默认 */ }
  if (!needsLogin(req)) {
    const pid = currentProject(url);
    // 单项目部署时清单/项目信息与 localStorage 无关，直接注入；
    // 多项目本机开发前端会核对 project.id，不一致就照旧请求。
    try { state.manifest = withAppPanels(JSON.parse(fs.readFileSync(manifestPathFor(pid), 'utf8'))); } catch { /* 读不到就让前端自己取 */ }
    try { state.project = projectPayload(pid); } catch { /* 同上 */ }
  }
  const json = JSON.stringify(state)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  const tag = `<script id="intence-boot" type="application/json">${json}</script>\n  `;
  const text = String(html);
  return text.includes('<script type="module"')
    ? text.replace('<script type="module"', `${tag}<script type="module"`)
    : text;
}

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

// ---------------- 前台预览（demo 模板） ----------------

/** 没有构建产物时的说明页：把该敲的命令写清楚，别让人对着 404 猜 */
function previewHelpPage(p, dir) {
  const name = htmlText(p?.name || p?.id || 'demo');
  const cmd = `cd ${path.relative(process.cwd(), dir).replace(/\\/g, '/').replace(/\/dist$/, '') || '.'}\nnpm install\nnpm run build`;
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${name} · 前台预览还没有构建</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
    font: 15px/1.7 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    color: #1a1d21; background: #f7f8fa; }
  .card { max-width: 620px; margin: 32px 20px; padding: 28px 30px; background: #fff;
    border: 1px solid #e8eaee; border-radius: 14px; }
  h1 { margin: 0 0 6px; font-size: 18px; }
  p { margin: 0 0 14px; color: #6b7280; font-size: 14px; }
  pre { margin: 0 0 14px; padding: 14px 16px; background: #f7f8fa; border: 1px solid #e8eaee;
    border-radius: 10px; font-size: 13px; overflow: auto; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .path { font-size: 12px; color: #9aa0a6; word-break: break-all; }
</style></head>
<body><div class="card">
  <h1>${name} · 前台预览还没有构建</h1>
  <p>预览用的是构建出来的静态页，不是源码。先在终端跑一次构建：</p>
  <pre><code>${htmlText(cmd)}</code></pre>
  <p>构建完刷新本页即可；后台改内容后再跑一次 <code>npm run build</code>，预览就是最新的。</p>
  <p class="path">构建产物目录：${htmlText(dir)}</p>
</div></body></html>`;
}

/**
 * 把项目的前台构建产物挂到 /preview/ 下（demo 模板专用，线上站点有正式域名不用它）。
 * Astro 默认把资源写成 /_astro/… 这种站点根绝对路径，这里补上预览前缀，否则样式全丢。
 */
function servePreview(req, res, pathname) {
  const p = registry.projects.find((x) => x.id === currentProject(new URL(req.url || '/', 'http://localhost')))
    || registry.projects.find((x) => x.previewDir);
  const dir = previewDirOf(p);
  if (!dir) return send(res, 404, '该项目没有配置 previewDir，没有可预览的前台');

  let rel = pathname.replace(/^\/preview\/?/, '');
  if (!rel || rel.endsWith('/')) rel += 'index.html';
  const full = path.resolve(dir, rel);
  if (full !== dir && !full.startsWith(dir + path.sep)) return send(res, 403, 'Forbidden');

  const prefix = `${BASE_PATH || ''}/preview`;
  fs.readFile(full, (err, data) => {
    if (err) {
      // 目录形式的路由（/articles/foo/ → articles/foo/index.html）再试一次
      if (!path.extname(full)) {
        return fs.readFile(path.join(full, 'index.html'), (e2, d2) => {
          if (e2) return sendStatic(req, res, Buffer.from(previewHelpPage(p, dir), 'utf8'), MIME['.html'], { noStore: true });
          sendPreviewFile(req, res, path.join(full, 'index.html'), d2, prefix);
        });
      }
      return sendStatic(req, res, Buffer.from(previewHelpPage(p, dir), 'utf8'), MIME['.html'], { noStore: true });
    }
    sendPreviewFile(req, res, full, data, prefix);
  });
}

function sendPreviewFile(req, res, full, data, prefix) {
  const ext = path.extname(full).toLowerCase();
  if (ext === '.html') {
    const html = data.toString('utf8')
      // 只补构建产物自己的站点根路径；/uploads、/api、已经是 /preview 的不动
      .replace(/(\s(?:href|src|srcset|action)=")\/(?!\/|preview\/|uploads\/|api\/)/g, `$1${prefix}/`)
      .replace(/(url\()\/(?!\/|preview\/|uploads\/|api\/)/g, `$1${prefix}/`);
    return sendStatic(req, res, Buffer.from(html, 'utf8'), MIME['.html'], { noStore: true });
  }
  sendStatic(req, res, data, MIME[ext] || 'application/octet-stream');
}

// ---------------- API ----------------

/**
 * 会话载荷：/api/session 与首屏注入共用同一份结构。
 * 抽出来是为了两处永远一致——登录页靠它决定显示密码框还是 Token 框，
 * 首屏注入若漏字段，前端就会误判成「需要登录」。
 */
function sessionPayload(req) {
  const needLogin = needsLogin(req);
  return {
    authRequired: authRequired(),
    authMode: authMode(),
    authenticated: !needLogin,
    siteName: SITE_NAME,
    siteTagline: SITE_TAGLINE,
    siteLogo: SITE_LOGO,
    brand: loginBrand(),
    defaultProject: registry.defaultProject,
    projects: registry.projects.map((p) => ({
      id: p.id, name: p.name, nameEn: p.nameEn, note: p.note || '',
      // locked = 预览用的内置项目，下拉里不给「关闭」
      locked: p.locked === true,
      // 绝对路径只在登录后下发，未登录的登录页只要能显示名字
      ...(needLogin ? {} : {
        dir: p.dataDir ? (path.isAbsolute(p.dataDir) ? p.dataDir : path.resolve(ROOT, p.dataDir)) : '',
      }),
    })),
    registrySource: registry.source,
    // 单项目 / 注册表不可写（线上）时前端不显示项目下拉，改用「图标 + 站点名」直达前台
    projectSwitcher: projectSwitcherEnabled(),
    version: VERSION,
    basePath: BASE_PATH,
    // 首次安装：需要登录但还没有任何用户 → 前端显示「一次性安装密钥 + 创建管理员」
    setupRequired: authRequired() && !userStore.exists(),
    // 是否要求安装密钥（配了 SETUP_KEY 才要）；默认先到先得，登录页不显示密钥框
    setupKeyRequired: authRequired() && !userStore.exists() && Boolean(SETUP_KEY),
    // 兼容老前端字段：语义与 setupRequired 相同
    bootstrapRequired: authRequired() && !userStore.exists(),
    // 有可用的邀请码 → 登录页显示「凭邀请码注册」入口
    inviteOpen: authRequired() && userStore.exists()
      && invitesStore.list().some((x) => x.status === 'active'),
    user: !needLogin ? currentUser(req) : null,
  };
}

/**
 * 前台预览地址：项目显式配了 previewUrl 就用它（线上站点的正式域名），
 * 否则项目配了 previewDir（如 demo 的 astro 构建产物）就用后台自带的 /preview/。
 * 两者都没有就返回空串，前端不显示「查看网站」为可点链接。
 */
function previewUrlFor(p) {
  if (!p) return '';
  const explicit = String(p.previewUrl || '').trim();
  if (explicit) return explicit;
  return p.previewDir ? `${BASE_PATH || ''}/preview/` : '';
}

/** 项目预览目录的绝对路径（相对路径按 Intence 根目录解析） */
function previewDirOf(p) {
  const dir = String(p?.previewDir || '').trim();
  if (!dir) return '';
  return path.isAbsolute(dir) ? dir : path.resolve(ROOT, dir);
}

/** 项目信息（含数据目录、品牌、外观主题、数据源说明）：/api/project 与首屏注入共用 */
function projectPayload(projectId) {
  const p = registry.projects.find((x) => x.id === projectId) || registry.projects[0];
  const arts = articlesFor(p.id);
  let siteUrl = '';
  let siteFavicon = '';
  let theme = { colors: {}, fontBody: '', fontHeading: '', googleFont: '' };
  let themeColor = '';
  let themeFont = '';
  try {
    const data = appearanceFor(p.id).read() || {};
    const site = data.site || {};
    theme = data.theme || theme;
    siteUrl = String(site.url || '');
    siteFavicon = String(site.favicon || '');
    themeColor = cleanThemeColor(theme.colors?.primary || site.themeColor);
    themeFont = cleanThemeFont(theme.fontBody || site.themeFont);
  } catch { /* 项目没配站点文件 */ }
  // 后台自己的设置（语言 / 登录页 / 样式）跟着项目信息一路带到前端：
  // 语言决定首屏文案，样式覆盖前台配色，顶栏图标也用它
  let brand = brandFor(p.id);
  let adminUi = { lang: '', style: null };
  try {
    const ui = adminUiFor(p.id)?.read();
    if (ui?.login?.logo) brand = { ...(brand || {}), logo: ui.login.logo };
    adminUi = { lang: ui?.lang || '', style: ui?.style || null };
    if (ui?.style?.fontBody) adminUi.googleFont = ui.style.googleFont || '';
  } catch { /* 没配置就沿用项目 brand */ }
  return {
    ...p,
    brand,
    adminUi,
    // 没配 siteUrl（比如 demo 模板）时，前台预览地址顶上去当「查看网站」的目标
    previewUrl: previewUrlFor(p),
    siteUrl,
    siteFavicon,
    theme,
    themeColor,
    themeFont,
    dataDirResolved: path.isAbsolute(p.dataDir) ? p.dataDir : path.resolve(ROOT, p.dataDir),
    articlesDirResolved: p.articlesDir ? (path.isAbsolute(p.articlesDir) ? p.articlesDir : path.resolve(ROOT, p.articlesDir)) : null,
    publishConfigured: Boolean(githubFor(p.id)?.token()),
    store: storeFor(p.id).describe(),
    articles: arts ? arts.describe() : null,
  };
}

async function handleApi(req, res, url) {
  const route = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');

  // 已登录但还没带免统计标记（老会话）时补一次，不必让用户重新登录
  const hasNoCountCookie = () => /(?:^|;\s*)intence_nocount=1(?:;|$)/.test(String(req.headers.cookie || ''));
  const ensureNoCountHeaders = () => (authRequired() && !needsLogin(req) && !hasNoCountCookie())
    ? { 'Set-Cookie': `${NOCOUNT_COOKIE}=1; Path=/; Max-Age=${SESSION_DAYS * 86400}; SameSite=Lax${HOST !== '127.0.0.1' ? '; Secure' : ''}` }
    : {};

  // 登录相关：不需鉴权
  if (route === 'session') {
    return json(res, sessionPayload(req), 200, ensureNoCountHeaders());
  }
  const secureSuffix = HOST !== '127.0.0.1' ? '; Secure' : '';
  /**
   * 登录成功统一走这里签 cookie，顺手把客户端 IP 记进「统计排除」名单。
   * 两条原因：① 管理和浏览常在两台设备 / 两个浏览器上，nocount cookie 只挡登录那台；
   * ② 云端抓取器从来不登录，IP 排除 + 前台 bot 过滤才挡得住。
   * 登录是否成功不能依赖写库结果 —— 写失败只打日志，绝不让登录失败。
   * 每个项目的排除名单各写一份（qingsong=store.json，housescenery=D1）。
   */
  const cookieFor = (user, v) => {
    const ip = clientIp(req);
    for (const project of registry.projects) {
      try {
        const store = storeFor(project.id);
        Promise.resolve(store.rememberAdminIp(ip)).catch((e) =>
          console.warn('[intence] 记录统计排除 IP 失败:', project.id, e.message));
      } catch (e) {
        console.warn('[intence] 记录统计排除 IP 失败:', project.id, e.message);
      }
    }
    return {
      'Set-Cookie': [
        `${COOKIE_NAME}=${makeToken(user, v)}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; SameSite=Lax${secureSuffix}`,
        `${NOCOUNT_COOKIE}=1; Path=/; Max-Age=${SESSION_DAYS * 86400}; SameSite=Lax${secureSuffix}`,
      ],
    };
  };
  const validAdminTokenValue = (body, req) => {
    if (!ADMIN_TOKEN) return false;
    const got = Buffer.from(String(body?.token || req.headers['x-admin-token'] || ''));
    const want = Buffer.from(ADMIN_TOKEN);
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  };
  const auditLogin = (via, username) => {
    try {
      auditFor(registry.defaultProject).write({
        user: username || via, project: registry.defaultProject,
        action: 'login/' + via, detail: `ip=${clientIp(req)}`,
      });
    } catch { /* 审计失败不能挡登录 */ }
  };

  // 首次安装 / 注册共用的密码强度校验：至少 10 位，含字母和数字
  const strongPassword = (pw) => {
    const s = String(pw || '');
    if (s.length < 10) return '密码至少 10 位';
    if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return '密码要同时包含字母和数字';
    return '';
  };
  // users.json 里取出的原始记录（带 v）转公开形状，MFA 登录成功时用
  const publicUserOf = (u) => ({
    username: u.username, role: u.role, name: u.name || u.username, bio: u.bio || '',
    email: u.email || '', enabled: u.enabled !== false, v: Number(u.v || 1),
    createdAt: u.createdAt || '', twoFactor: Boolean(u.totp?.enabled),
  });

  if (route === 'login' && req.method === 'POST') {
    const body = await readBody(req);
    // 管理 Token：隐藏应急通道（脚本 / 忘密码 / 老部署），登录页默认不展示
    if (body.token || req.headers['x-admin-token']) {
      if (!validAdminTokenValue(body, req)) {
        auditLogin('token-fail', String(body.username || 'token'));
        return json(res, { error: 'Token 校验失败' }, 401);
      }
      if (!userStore.exists()) return json(res, { ok: true, bootstrapRequired: true, user: { username: 'admin', role: 'admin' } });
      const admin = tokenLoginUser();
      if (!admin) return json(res, { error: '用户表里没有启用的管理员' }, 403);
      auditLogin('token', admin.username);
      return json(res, { ok: true, via: 'token', user: admin }, 200, cookieFor(admin, admin.v));
    }
    // 用户名密码（users.json）：日常主方式，按 IP + 用户名限流
    if (userStore.exists()) {
      const username = String(body.username || '');
      const key = loginKey(req, username);
      if (loginBlocked(key)) return json(res, { error: '尝试次数过多，请稍后再试' }, 429);
      const user = userStore.authenticate(username, body.password);
      if (!user) {
        noteLoginFail(key);
        auditLogin('password-fail', username);
        return json(res, { error: '用户名或密码错误' }, 401);
      }
      clearLoginFails(key);
      // 开了两步验证：密码通过只发 challenge，不发正式会话
      if (userStore.totpState(user.username)) {
        auditLogin('mfa-challenge', username);
        return json(res, { ok: true, mfaRequired: true, mfaToken: makeMfaToken(user.username), user });
      }
      auditLogin('password', username);
      return json(res, { ok: true, via: 'password', user }, 200, cookieFor(user, user.v));
    }
    // 兼容旧部署：没有 users.json 时用 ADMIN_PASSWORD
    const user = String(body.password || '') === ADMIN_PASSWORD ? { username: 'admin', role: 'admin' } : null;
    if (!user) return json(res, { error: '密码错误' }, 401);
    return json(res, { ok: true, via: 'password', user }, 200, cookieFor(user, 1));
  }

  // 两步验证第二关：动态码或恢复码，成功才签正式会话 cookie
  if (route === 'login/mfa' && req.method === 'POST') {
    const body = await readBody(req);
    const username = validMfaToken(body.mfaToken);
    if (!username) return json(res, { error: '验证已过期，请重新登录' }, 401);
    const key = `${loginKey(req, username)}|mfa`;
    if (loginBlocked(key)) return json(res, { error: '尝试次数过多，请稍后再试' }, 429);
    const code = String(body.code || '').trim();
    let ok = false;
    if (/^\d{6}$/.test(code)) ok = userStore.totpCheck(username, code, verifyTotpCode);
    if (!ok && body.recovery) ok = userStore.recoveryUse(username, body.recovery);
    if (!ok) {
      noteLoginFail(key);
      auditLogin('mfa-fail', username);
      return json(res, { error: '动态码或恢复码不正确' }, 401);
    }
    clearLoginFails(key);
    const user = userStore.get(username);
    auditLogin('mfa', username);
    return json(res, { ok: true, via: 'mfa', user: publicUserOf(user) }, 200, cookieFor(user, user.v));
  }

  // 首次安装：第一个访问者创建管理员（先到先得）；配了 SETUP_KEY 才要求密钥。
  // 第一个账号建成后立即关闭入口——并发下靠 userStore.exists() + 原子写入兜底。
  if (route === 'setup' && req.method === 'POST') {
    if (!authRequired()) return json(res, { error: '本机开发模式无需安装' }, 404);
    if (userStore.exists()) return json(res, { error: '管理员已存在' }, 409);
    const body = await readBody(req);
    if (SETUP_KEY) {
      const got = Buffer.from(String(body.key || ''));
      const want = Buffer.from(SETUP_KEY);
      if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) {
        return json(res, { error: '安装密钥不正确' }, 401);
      }
    }
    if (!String(body.email || '').trim()) return json(res, { error: '邮箱必填' }, 400);
    const err = strongPassword(body.password);
    if (err) return json(res, { error: err }, 400);
    try {
      // 再查一次存在性：防止两个请求同时读到最后都是「无用户」而都建号
      if (userStore.exists()) return json(res, { error: '管理员已存在' }, 409);
      const user = userStore.save({
        username: body.username, password: body.password, role: 'admin',
        name: body.name || body.username, email: body.email, bio: '', enabled: true,
      });
      setupStore.consume();
      auditLogin('setup', user.username);
      return json(res, { ok: true, user }, 200, cookieFor(user, user.v));
    } catch (e) { return json(res, { error: e.message }, 400); }
  }

  // 邀请码自助注册：管理员在「系统 → 用户」发码，凭码建 editor / admin
  if (route === 'register' && req.method === 'POST') {
    if (!authRequired() || !invitesStore.exists()) return json(res, { error: '邀请码注册未启用' }, 404);
    if (userStore.exists()) {
      const body = await readBody(req);
      if (!String(body.email || '').trim()) return json(res, { error: '邮箱必填' }, 400);
      const chk = invitesStore.check(body.code, body.email);
      if (!chk.ok) return json(res, {
        error: chk.reason === 'used' ? '邀请码已使用'
          : chk.reason === 'expired' ? '邀请码已过期'
            : chk.reason === 'email-mismatch' ? '邮箱与邀请码指定的不一致' : '邀请码无效',
      }, 401);
      const err = strongPassword(body.password);
      if (err) return json(res, { error: err }, 400);
      const key = `${loginKey(req, body.username)}|reg`;
      if (loginBlocked(key)) return json(res, { error: '操作太频繁，请稍后再试' }, 429);
      try {
        const user = userStore.save({
          username: body.username, password: body.password, role: chk.invite.role,
          name: body.name || body.username, email: body.email || chk.invite.email || '', bio: '', enabled: true,
        });
        invitesStore.consume(body.code, user.username, user.email);
        clearLoginFails(key);
        auditLogin('register', user.username);
        return json(res, { ok: true, user }, 200, cookieFor(user, user.v));
      } catch (e) { noteLoginFail(key); return json(res, { error: e.message }, 400); }
    }
    return json(res, { error: '请先创建管理员' }, 409);
  }

  // token + 安装密钥的旧 bootstrap 通道：保留给既有部署，登录页不再展示
  if (route === 'bootstrap' && req.method === 'POST') {
    if (!ADMIN_TOKEN) return json(res, { error: 'ADMIN_TOKEN 未配置' }, 404);
    const body = await readBody(req);
    if (!validAdminTokenValue(body, req)) return json(res, { error: 'Token 校验失败' }, 401);
    if (userStore.exists()) return json(res, { error: '管理员已存在' }, 409);
    try {
      const user = userStore.save({
        username: body.username, password: body.password, role: 'admin',
        name: body.name || body.username, bio: '', enabled: true,
      });
      auditLogin('bootstrap', user.username);
      return json(res, { ok: true, user }, 200, cookieFor(user, user.v));
    } catch (e) { return json(res, { error: e.message }, 400); }
  }
  if (route === 'logout' && req.method === 'POST') {
    return json(res, { ok: true }, 200, {
      'Set-Cookie': [
        `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
        `${NOCOUNT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`,
      ],
    });
  }

  // ---- 前台写入桥接：Intence 是 store.json 唯一写者 ----
  // Astro 侧 lib/store.ts 不再写本地 store.json，只把写操作排队打到这个接口。
  // 这类请求来自同机进程，不经 OLS 暴露；仍要求 STORE_SECRET 做常量时间比对。
  if (route === 'store/ops') {
    if (req.method !== 'POST') return send(res, 405, 'Method not allowed');
    if (!STORE_SECRET) return json(res, { error: 'STORE_SECRET 未配置' }, 503);
    const got = Buffer.from(String(req.headers['x-store-secret'] || ''));
    const want = Buffer.from(STORE_SECRET);
    if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) {
      return json(res, { error: 'unauthorized' }, 401);
    }
    let body;
    try { body = await readBody(req); }
    catch { return json(res, { error: 'bad request' }, 400); }
    if (!Array.isArray(body.ops)) return json(res, { error: 'ops 必须是数组' }, 400);
    const store = storeFor(currentProject(url));
    const allowed = {
      addComment: 1, hitRate: 3, bumpLike: 2, bumpClick: 1, bumpRedirectClick: 1,
      recordNotFound: 1, setCommentStatus: 2, deleteComment: 1, saveLinks: 1,
      importLinks: 2, putRedirect: 1, deleteRedirect: 1, deleteNotFound: 1,
      clearOldNotFounds: 1, trackVisit: 1,
    };
    const results = [];
    for (const op of body.ops) {
      if (!op || !allowed[op.op]) return json(res, { error: '非法操作: ' + (op?.op || '(空)') }, 400);
      const args = Array.isArray(op.args) ? op.args : [];
      if (args.length !== allowed[op.op]) return json(res, { error: '参数数量不符: ' + op.op }, 400);
      try { results.push(await store[op.op](...args)); }
      catch (e) { return json(res, { error: `${op.op}: ${e.message}` }, 400); }
    }
    // 前台可能在 800ms 内连续打多批，立即落盘，避免进程重启丢这批计数
    if (results.length) store.flushNow();
    return json(res, { ok: true, applied: results.length });
  }

  // 定时发布：cron 没有后台会话，用内部令牌校验；令牌未配置时接口不可用
  if (route === 'admin/articles/publish-due' && req.method === 'POST') {
    if (!validCron(req)) return json(res, { error: 'invalid cron token' }, CRON_TOKEN ? 401 : 503);
    const arts = articlesFor(currentProject(url));
    if (!arts) return json(res, { error: '该项目未配置 articlesDir' }, 400);
    try { return json(res, await arts.publishDue()); }
    catch (e) { return json(res, { error: e.message }, 500); }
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
    const dataDir = path.isAbsolute(p?.dataDir || 'data') ? p.dataDir : path.resolve(ROOT, p?.dataDir || 'data');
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
    return json(res, projectPayload(currentProject(url)));
  }

  // 清单：优先项目自己的 manifest，否则公共的；出口统一注入 app 级面板
  if (route === 'manifest') {
    const p = registry.projects.find((x) => x.id === currentProject(url));
    try {
      const m = JSON.parse(fs.readFileSync(manifestPathFor(p.id), 'utf8'));
      return json(res, withAppPanels(m));
    } catch (e) { return json(res, { error: String(e) }, 500); }
  }

  if (!route.startsWith('admin/')) return json(res, { error: 'not found: /api/' + route }, 404);
  const sub = route.slice('admin/'.length);
  const user = currentUser(req);

  if (sub === 'session' && req.method === 'GET') return json(res, { user, role: user.role });

  // ---- 访客统计：只读聚合数据，editor 不可见 ----
  if (sub === 'visits' && req.method === 'GET') {
    if (user.role !== 'admin') return json(res, { error: 'forbidden' }, 403);
    // D1 store 的 listVisits 是异步的（HS 定制补丁），本地 store 同步也能 await
    return json(res, await storeFor(currentProject(url)).listVisits(url.searchParams.get('period') || 'today'));
  }
  // 清空本项目访客统计：只清 visitors/days/sources/referrers/pages/details，不动排除 IP 名单
  if (sub === 'visits/clear' && req.method === 'POST') {
    if (user.role !== 'admin') return json(res, { error: 'forbidden' }, 403);
    const removed = await storeFor(currentProject(url)).clearVisits();
    return removed
      ? json(res, { ok: true, removed })
      : json(res, { error: '该项目的数据源不支持清空（D1 没有 visits 表，或令牌只有读权限）' }, 400);
  }

  // ---- 统计排除 IP：登录成功自动记账，这里给管理员增删查 ----
  if (user.role !== 'admin' && sub.startsWith('admin-ips')) return json(res, { error: 'forbidden' }, 403);
  if (sub === 'admin-ips' && req.method === 'GET') {
    return json(res, { rules: await storeFor(currentProject(url)).listAdminIps() });
  }
  if (sub === 'admin-ips/add' && req.method === 'POST') {
    const body = await readBody(req).catch(() => ({}));
    const ok = await storeFor(currentProject(url)).addAdminIp(body?.rule);
    return ok
      ? json(res, { ok: true })
      : json(res, { error: 'IP / 网段格式不对（支持精确 IP、43.172.0.0/16、43.172. 前缀）' }, 400);
  }
  if (sub === 'admin-ips/remove' && req.method === 'POST') {
    const body = await readBody(req).catch(() => ({}));
    return json(res, { ok: await storeFor(currentProject(url)).removeAdminIp(body?.rule) });
  }

  // ---- 项目注册表：导入 / 关闭。项目只是指针，删条目不动磁盘数据 ----
  if (sub.startsWith('projects') && user.role !== 'admin') return json(res, { error: 'forbidden' }, 403);
  if (sub === 'projects/browse' && req.method === 'GET') {
    try { return json(res, browseFolders(url.searchParams.get('dir') || '')); }
    catch (e) { return json(res, { error: e.message }, 400); }
  }
  if (sub === 'projects/scan' && req.method === 'GET') {
    try { return json(res, scanFolder(url.searchParams.get('dir') || '')); }
    catch (e) { return json(res, { error: e.message }, 400); }
  }
  if (sub === 'projects' && req.method === 'POST') {
    const body = await readBody(req).catch(() => ({}));
    try {
      const project = addProjectToRegistry(body);
      return json(res, {
        ok: true,
        project: { id: project.id, name: project.name, nameEn: project.nameEn, locked: project.locked === true },
        projects: registry.projects.map((p) => ({ id: p.id, name: p.name, nameEn: p.nameEn, locked: p.locked === true })),
        defaultProject: registry.defaultProject,
      });
    } catch (e) { return json(res, { error: e.message }, e.status || 400); }
  }
  if (sub.startsWith('projects/') && req.method === 'DELETE') {
    const id = decodeURIComponent(sub.slice('projects/'.length));
    try {
      const removed = removeProjectFromRegistry(id);
      auditFor(registry.defaultProject).write({
        user: user.name || user.username || 'admin',
        project: registry.defaultProject,
        action: 'project.remove',
        detail: `关闭项目 ${removed.id}（${removed.name}），数据目录未动`,
      });
      return json(res, {
        ok: true,
        removed: { id: removed.id, name: removed.name },
        projects: registry.projects.map((p) => ({ id: p.id, name: p.name, nameEn: p.nameEn, locked: p.locked === true })),
        defaultProject: registry.defaultProject,
      });
    } catch (e) { return json(res, { error: e.message }, e.status || 400); }
  }

  // ---- 概览：一页取齐统计与最近文章（editor 也能看，数据只读） ----
  if (sub === 'overview' && req.method === 'GET') {
    const pid = currentProject(url);
    const arts = articlesFor(pid);
    let articles = [], recent = [], scheduled = 0;
    if (arts) {
      articles = arts.list();
      // 同一份列表里已有 scheduled 标记，不再调用 arts.scheduled() 重扫一遍文件
      scheduled = articles.filter((a) => a.scheduled).length;
      recent = articles.slice()
        .sort((a, b) => String(b.pubDate || b.savedAt || '').localeCompare(String(a.pubDate || a.savedAt || '')))
        .slice(0, 5)
        .map((a) => ({ slug: a.slug, title: a.title, pubDate: a.pubDate || '', scheduled: Boolean(a.scheduled), source: a.source }));
    }
    // 访客数据并入概览，不单独多一次请求；editor 仍不可见
    let visits = null;
    try { if (user.role === 'admin') visits = await storeFor(pid).listVisits(url.searchParams.get('period') || 'today'); } catch { /* 没数据就留空 */ }
    return json(res, {
      counts: { articles: articles.length, published: articles.filter((a) => a.source === 'repo').length, scheduled },
      visits,
      recent,
    });
  }

  // ---- 版本更新：检查 GitHub Release / 自动更新开关，仅管理员 ----
  if (sub.startsWith('update/') && user.role !== 'admin') return json(res, { error: 'forbidden' }, 403);
  if (sub === 'update/check' && req.method === 'GET') {
    return json(res, await updater.check({ force: url.searchParams.get('force') === '1', current: VERSION }));
  }
  if (sub === 'update/settings' && req.method === 'GET') {
    return json(res, updateSettings.read());
  }
  if (sub === 'update/settings' && req.method === 'PUT') {
    return json(res, updateSettings.save(await readBody(req)));
  }
  if (sub === 'update/status' && req.method === 'GET') {
    return json(res, { current: VERSION, ...updateChannel.status() });
  }
  if (sub === 'update/apply' && req.method === 'POST') {
    const body = await readBody(req);
    const out = updateChannel.request(body?.target, { user: user.username || '', version: VERSION });
    return json(res, out, out.error ? 400 : 200);
  }

  // editor 权限：站点信息 / 外观 / 工具 / 联盟 / 内容类型 / 跳转规则不可进，媒体不可删
  if (user.role === 'editor' && (EDITOR_DENIED_API.has(sub.split('/')[0]) || (sub === 'media' && req.method === 'DELETE'))) {
    return json(res, { error: 'forbidden' }, 403);
  }
  // 写操作审计：只记路由与方法，不记请求体（避免把密码写进日志）
  if (req.method !== 'GET' && sub !== 'session') {
    auditFor(currentProject(url)).write({
      user: user.username, project: currentProject(url), action: sub,
      detail: `${req.method} ${url.searchParams.toString()}`,
    });
  }

  // ---- 发布：把主机后台当前内容一次提交到 GitHub main，触发现有 CI ----
  if (sub === 'publish') {
    if (req.method !== 'POST') return send(res, 405, 'Method not allowed');
    if (user.role !== 'admin') return json(res, { error: 'forbidden' }, 403);
    const pid = currentProject(url);
    const project = registry.projects.find((x) => x.id === pid) || registry.projects[0];
    const github = githubFor(pid);
    const pub = publisherFor(pid);
    if (!github || !pub) return json(res, { error: '该项目未配置 GitHub 发布仓库' }, 400);
    if (!github.token()) {
      return json(res, { error: `未配置 GitHub 令牌（环境变量 ${project?.github?.tokenEnv || 'GITHUB_TOKEN'}）` }, 400);
    }
    try {
      const raw = await readBody(req).catch(() => ({}));
      const body = raw && typeof raw === 'object' ? raw : {};
      const result = await pub.publish({
        dryRun: body.dryRun === true,
        ...(typeof body.includeUploads === 'boolean' ? { includeUploads: body.includeUploads } : {}),
      });
      return json(res, result);
    } catch (e) {
      return json(res, { error: e.message }, e.status || 500);
    }
  }

  // ---- 用户管理：dataDir/users.json，管理员可见 ----
  if (sub === 'users') {
    if (user.role !== 'admin') return json(res, { error: 'forbidden' }, 403);
    try {
      if (req.method === 'GET') return json(res, { users: userStore.list(), file: userStore.file });
      const body = await readBody(req);
      if (req.method === 'POST') return json(res, { ok: true, user: userStore.save(body.user || body) });
      if (req.method === 'PUT') return json(res, { ok: true, user: userStore.save(body.user || body, String(body.username || '')) });
      if (req.method === 'DELETE') return json(res, { ok: true, ...userStore.remove(String(body.username || '')) });
      return send(res, 405, 'Method not allowed');
    } catch (e) { return json(res, { error: e.message }, 400); }
  }

  // ---- 两步验证管理：每个人只能改自己的；所有敏感操作都要重验当前密码 ----
  if (sub.startsWith('2fa')) {
    const me = String(user.username || '');
    // 改密验证：用用户表里的 authenticate，绝不接受 token 会话绕过
    const confirmPassword = (password) => Boolean(password && userStore.authenticate(me, password));
    if (sub === '2fa' && req.method === 'GET') {
      const st = userStore.totpState(me);
      return json(res, { enabled: Boolean(st), recoveryCount: st?.recoveryCount || 0 });
    }
    // 第一步：生成新密钥并回显（此时尚未启用），拿去验证器 App 扫码
    if (sub === '2fa/setup' && req.method === 'POST') {
      const body = await readBody(req);
      if (!confirmPassword(body.password)) return json(res, { error: '当前密码不正确' }, 401);
      const secret = newTotpSecret();
      userStore.totpSetup(me, secret);
      return json(res, {
        ok: true, secret,
        uri: provisioningUri(secret, me, SITE_NAME || 'Intence'),
        hint: '用验证器 App 扫码或手动输入密钥，输入 6 位动态码完成绑定',
      });
    }
    // 第二步：动态码校验通过才真正启用，并一次性回显恢复码
    if (sub === '2fa/enable' && req.method === 'POST') {
      const body = await readBody(req);
      if (!confirmPassword(body.password)) return json(res, { error: '当前密码不正确' }, 401);
      const code = String(body.code || '').trim();
      // 绑定阶段 enabled 还是 false，要允许校验待启用的密钥
      if (!/^\d{6}$/.test(code) || !userStore.totpCheck(me, code, verifyTotpCode, true)) {
        return json(res, { error: '动态码不正确' }, 401);
      }
      const codes = newRecoveryCodes(10);
      userStore.totpEnable(me, codes.map(hashRecovery));
      auditLogin('2fa-enable', me);
      return json(res, { ok: true, recoveryCodes: codes });
    }
    // 关闭 2FA：要当前密码 + 动态码（或恢复码），防止会话劫持后一键关掉保护
    if (sub === '2fa/disable' && req.method === 'POST') {
      const body = await readBody(req);
      if (!confirmPassword(body.password)) return json(res, { error: '当前密码不正确' }, 401);
      const code = String(body.code || '').trim();
      const byCode = /^\d{6}$/.test(code) && userStore.totpCheck(me, code, verifyTotpCode);
      const byRecovery = body.recovery && userStore.recoveryUse(me, body.recovery);
      if (!byCode && !byRecovery) return json(res, { error: '动态码或恢复码不正确' }, 401);
      userStore.totpDisable(me);
      auditLogin('2fa-disable', me);
      return json(res, { ok: true });
    }
    // 重置恢复码：旧的一组全部作废，同样要密码
    if (sub === '2fa/recovery' && req.method === 'POST') {
      const body = await readBody(req);
      if (!confirmPassword(body.password)) return json(res, { error: '当前密码不正确' }, 401);
      const codes = newRecoveryCodes(10);
      userStore.recoveryReset(me, codes.map(hashRecovery));
      return json(res, { ok: true, recoveryCodes: codes });
    }
    // 管理员强制关闭某用户的 2FA（用户丢密钥 + 恢复码都用光时的兜底）
    if (sub === '2fa/reset' && req.method === 'POST') {
      if (user.role !== 'admin') return json(res, { error: 'forbidden' }, 403);
      const body = await readBody(req);
      const target = String(body.username || '');
      if (!userStore.get(target)) return json(res, { error: '用户不存在' }, 404);
      userStore.totpDisable(target);
      auditLogin('2fa-reset-by-admin', target);
      return json(res, { ok: true });
    }
    return json(res, { error: 'not found: /api/admin/' + sub }, 404);
  }

  // ---- 邀请码管理：仅管理员 ----
  if (sub.startsWith('invites')) {
    if (user.role !== 'admin') return json(res, { error: 'forbidden' }, 403);
    if (sub === 'invites' && req.method === 'GET') return json(res, { invites: invitesStore.list() });
    if (sub === 'invites' && req.method === 'POST') {
      const body = await readBody(req);
      const ttlDays = Math.min(30, Math.max(1, Number(body.ttlDays || 7)));
      try {
        const inv = invitesStore.create({
          role: body.role, email: body.email, createdBy: String(user.username || ''), ttlMs: ttlDays * 86400000,
        });
        // 可选：把邀请码邮件发给受邀人（像 WP 那样，管理员填了邮箱就能一键发）
        let emailed = false;
        if (body.sendEmail && inv.email && smtpStore.read().enabled) {
          const hostHeader = String(req.headers.host || '').trim();
          const adminUrl = hostHeader ? `http://${hostHeader}${BASE_PATH}/` : '';
          try {
            await sendMail(smtpStore.mailConfig(), {
              to: inv.email,
              fromName: smtpStore.read().fromName,
              subject: `${SITE_NAME ? SITE_NAME + ' ' : ''}后台账号邀请`,
              text: [
                `你好，${user.name || user.username} 邀请你开通后台账号。`,
                '',
                `角色：${inv.role === 'admin' ? '管理员' : '编辑'}`,
                `邀请码：${inv.code}`,
                inv.email ? `注册邮箱：${inv.email}` : '',
                adminUrl ? `打开后台：${adminUrl}` : '',
                '',
                `在登录页点「凭邀请码注册」，填入上面的邀请码、邮箱和你的密码即可。`,
                `邀请码 ${ttlDays} 天内有效，仅可使用一次。`,
                '',
                '如果这不是你本人的邀请，请忽略此邮件。',
              ].filter(Boolean).join('\n'),
            });
            emailed = true;
          } catch (e) {
            return json(res, { ok: true, invite: inv, emailed: false, emailError: `邮件发送失败：${e.message}` });
          }
        }
        return json(res, { ok: true, invite: inv, emailed });
      } catch (e) { return json(res, { error: e.message }, 400); }
    }
    if (sub === 'invites/revoke' && req.method === 'POST') {
      const body = await readBody(req);
      return json(res, { ok: invitesStore.revoke(body.id || body.code) });
    }
    return json(res, { error: 'not found: /api/admin/' + sub }, 404);
  }

  // ---- SMTP 配置：仅管理员。存默认项目 dataDir/smtp.json，密码加密落盘 ----
  if (sub.startsWith('smtp')) {
    if (user.role !== 'admin') return json(res, { error: 'forbidden' }, 403);
    if (sub === 'smtp' && req.method === 'GET') return json(res, { config: smtpStore.publicConfig() });
    if (sub === 'smtp' && req.method === 'PUT') {
      const body = await readBody(req);
      try {
        const config = smtpStore.write(body.config || body);
        auditFor(currentProject(url)).write({ user: user.username, project: currentProject(url), action: 'smtp-save', detail: 'PUT' });
        return json(res, { ok: true, config });
      } catch (e) { return json(res, { error: e.message }, 400); }
    }
    // 发测试邮件到指定收件箱（默认发给自己配置的发件人）
    if (sub === 'smtp/test' && req.method === 'POST') {
      const body = await readBody(req);
      const cfg = smtpStore.read();
      if (!cfg.enabled) return json(res, { error: '请先在下方「启用发信」并保存配置' }, 400);
      if (!cfg.host || !cfg.port) return json(res, { error: 'SMTP 主机或端口未填' }, 400);
      if (!smtpStore.password()) return json(res, { error: 'SMTP 密码未配置' }, 400);
      const to = String(body.to || cfg.from || cfg.user || '').trim();
      try {
        const r = await sendMail(smtpStore.mailConfig(), {
          to,
          fromName: cfg.fromName,
          subject: 'Intence 测试邮件',
          text: `这是一封来自 Intence 后台的测试邮件。\n\n如果你收到它，说明 SMTP 配置正确。\n发送时间：${new Date().toLocaleString('zh-CN')}`,
        });
        auditFor(currentProject(url)).write({ user: user.username, project: currentProject(url), action: 'smtp-test', detail: 'POST' });
        return json(res, { ok: true, to, messageId: r.messageId });
      } catch (e) { return json(res, { error: `发信失败：${e.message}` }, 400); }
    }
    return json(res, { error: 'not found: /api/admin/' + sub }, 404);
  }

  // ---- 修订：保存前快照、历史列表、原文、回滚 ----
  if (sub === 'revisions' || sub.startsWith('revisions/')) {
    const pid = currentProject(url);
    const rev = revisionsFor(pid);
    try {
      if (req.method === 'GET') {
        const type = url.searchParams.get('type') || '';
        const slug = url.searchParams.get('slug') || '';
        if (sub === 'revisions/revision') return json(res, rev.read(type, slug, url.searchParams.get('id') || ''));
        return json(res, { revisions: rev.list(type, slug) });
      }
      if (req.method === 'POST' && sub === 'revisions/restore') {
        const body = await readBody(req);
        const type = String(body.type || ''), slug = String(body.slug || ''), id = String(body.id || '');
        const old = rev.read(type, slug, id);
        const ext = old.ext === 'json' ? 'json' : 'md';
        const current = currentContent(pid, type, slug);
        if (current) rev.snapshot(type, slug, current, ext);
        if (type === 'articles') {
          const arts = articlesFor(pid);
          if (!arts) throw new Error('该项目未配置 articlesDir');
          arts.restore(slug, old.content);
        } else if (type === 'pages') {
          if (slug.startsWith('template-')) {
            const sys = systemPagesFor(pid);
            if (!sys) throw new Error('该项目没有模板页');
            sys.save(slug.slice('template-'.length), JSON.parse(old.content));
          } else {
            const pages = pagesFor(pid);
            if (!pages) throw new Error('该项目未配置 dataFiles.pages / pagesDir');
            pages.save(slug, old.content);
          }
        } else if (type === 'deals') {
          const deals = dealsFor(pid);
          if (!deals) throw new Error('该项目未配置 dataFiles.deals / dealsFile');
          const entry = JSON.parse(old.content);
          const rows = deals.read().deals;
          const i = rows.findIndex((x) => x.id === entry.id);
          if (i < 0) throw new Error('当前优惠活动里找不到这条记录');
          rows[i] = entry;
          deals.write(rows);
        } else if (type === 'products') {
          const products = productsFor(pid);
          if (!products) throw new Error('该项目未配置 dataFiles.products / productsFile / productsDir');
          const entry = JSON.parse(old.content);
          const keyOf = (x) => String(x?.slug || x?.id || x?.key || '');
          const rows = products.read().products;
          const i = rows.findIndex((x) => keyOf(x) === keyOf(entry));
          if (i < 0) throw new Error('当前产品里找不到这条记录');
          rows[i] = entry;
          products.write(rows);
        } else throw new Error('不支持的历史类型：' + type);
        return json(res, { ok: true, type, slug, id });
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) { return json(res, { error: e.message }, 400); }
  }

  // ---- 媒体库：递归列表 / 引用检查 / 上传（与文章共用 writeImages）/ 安全删除 ----
  if (sub === 'media' || sub.startsWith('media/')) {
    const p = registry.projects.find((x) => x.id === currentProject(url));
    const media = mediaFor(p?.id);
    if (!media) return json(res, { error: '该项目未配置 uploadDir，不能管理媒体库' }, 400);
    try {
      if (req.method === 'GET' && sub === 'media') {
        return json(res, media.list({
          offset: url.searchParams.get('offset'),
          limit: url.searchParams.get('limit'),
          q: url.searchParams.get('q') || '',
        }));
      }
      if (req.method === 'GET' && sub === 'media/usage') {
        return json(res, { refs: media.usage(url.searchParams.get('url') || '') });
      }
      if (req.method === 'GET' && sub === 'media/meta') {
        return json(res, media.meta(url.searchParams.get('url') || ''));
      }
      if (req.method === 'PUT' && sub === 'media/meta') {
        const body = await readBody(req);
        return json(res, media.saveMeta(body.url, body));
      }
      if (req.method === 'POST' && sub === 'media/upload') {
        const body = await readBody(req);
        return json(res, { ok: true, ...(await writeImages(p, body.images)) });
      }
      if (req.method === 'DELETE' && sub === 'media') {
        const body = await readBody(req);
        return json(res, media.remove(body.url, { force: body.force === true || body.force === 1 || body.force === '1' }));
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message, refs: e.refs || [] }, e.status || 400);
    }
  }

  // ---- 文章：草稿 → 发布（GitHub），照搬老后台两步机制 ----
  if (sub.startsWith('articles')) {
    const arts = articlesFor(currentProject(url));
    if (!arts) return json(res, { error: '该项目未配置 articlesDir，不能管理文章' }, 400);
    try {
      if (req.method === 'GET') {
        if (sub === 'articles/scheduled') return json(res, { scheduled: arts.scheduled() });
        const slug = url.searchParams.get('slug');
        if (slug) {
          const found = arts.read(slug);
          if (!found) return json(res, { error: '文章不存在' }, 404);
          return json(res, { slug, ...found });
        }
        const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
        let all = arts.list();
        if (q) all = all.filter((a) => (String(a.title || '') + String(a.slug || '')).toLowerCase().includes(q));
        const p = pageParams(url);
        if (!p) return json(res, { articles: all });
        const r = pageResult(all, p);
        return json(res, { articles: r.items, count: r.count, offset: r.offset, limit: r.limit, page: r.page });
      }
      if (req.method === 'POST') {
        const body = await readBody(req);
        // 保存草稿
        if (sub === 'articles') {
          const slug = String(body.slug || '');
          const md = String(body.md || '');
          if (!slug || !md) return json(res, { error: 'slug 和 md 必填' }, 400);
          try {
            const before = arts.read(slug);
            if (before?.md) revisionsFor(currentProject(url)).snapshot('articles', slug, before.md, 'md');
            return json(res, body.asDraft && arts.saveAsDraft
              ? arts.saveAsDraft(slug, md, body.sha)
              : arts.save(slug, md, body.sha, Boolean(body.clearDraft)));
          }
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
        // 图片上传：与媒体库共用 lib/upload.mjs 的唯一实现
        if (sub === 'articles/upload-local') {
          const p = registry.projects.find((x) => x.id === currentProject(url));
          try {
            const r = await writeImages(p, body.images);
            return json(res, { ok: true, ...r, local: true });
          } catch (e) { return json(res, { error: e.message }, 400); }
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

  // ---- 优惠活动：读写项目 data/deals.json（兼容旧 deals.csv） ----
  if (sub === 'deals' || sub.startsWith('deals/')) {
    const deals = dealsFor(currentProject(url));
    if (!deals) return json(res, { error: '该项目未配置 dataFiles.deals / dealsFile，不能管理优惠活动' }, 400);
    try {
      if (req.method === 'GET' && sub === 'deals') {
        const info = deals.read();
        const desc = deals.describe();
        return json(res, {
          deals: info.deals,
          file: info.file || info.dir,
          files: info.files || [],
          source: desc.source,
          readOnly: desc.readOnly,
        });
      }
      const readOnlyError = () => json(res, { error: '该项目优惠数据是 CSV 生成的品牌文件（dealsDir），后台只读' }, 403);
      if (req.method === 'POST' && sub === 'deals/import') {
        const body = await readBody(req);
        const rev = revisionsFor(currentProject(url));
        // 品牌 JSON 是只读生成物，但后台「导入」是显式的批量写：先留快照再合并。
        const r = deals.importText(String(body.text || ''), null, {
          allowReadOnly: true, snapshot: (...args) => rev.snapshot(...args),
        });
        return json(res, { ok: true, ...r });
      }
      if (req.method === 'PUT' && sub === 'deals') {
        if (deals.describe().readOnly) return readOnlyError();
        const body = await readBody(req);
        const rev = revisionsFor(currentProject(url));
        const old = deals.read().deals;
        const next = Array.isArray(body.deals) ? body.deals : [];
        for (const row of old) {
          const updated = next.find((x) => x.id === row.id);
          if (updated && JSON.stringify(updated) !== JSON.stringify(row)) {
            rev.snapshot('deals', row.id, JSON.stringify(row, null, 2), 'json');
          }
        }
        return json(res, { ok: true, count: deals.write(next) });
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }

  // ---- 页面：读写项目 data/pages.json（兼容旧 src/content/pages/*.md）+ 模板页文案 ----
  if (sub.startsWith('pages')) {
    const pid = currentProject(url);
    const pages = pagesFor(pid);
    const sys = systemPagesFor(pid);
    if (!pages && !sys) return json(res, { error: '该项目未配置 dataFiles.pages / pagesDir，不能管理页面' }, 400);
    try {
      if (req.method === 'GET') {
        const tpl = url.searchParams.get('template');
        if (tpl) {
          if (!sys) return json(res, { error: '该项目没有模板页' }, 404);
          return json(res, sys.read(tpl));
        }
        const slug = url.searchParams.get('slug');
        if (slug) {
          if (!pages) return json(res, { error: '该项目未配置 dataFiles.pages / pagesDir' }, 400);
          const found = pages.read(slug);
          return found ? json(res, { slug, ...found }) : json(res, { error: '页面不存在' }, 404);
        }
        const blockPages = blockPagesFor(pid).map((def) => {
          try { return { id: def.id, title: def.title, path: def.path, file: def.file, fields: def.fields, wrapKey: def.wrapKey, values: readBlockPage(def) }; }
          catch (e) { return { id: def.id, title: def.title, path: def.path, file: def.file, fields: def.fields, wrapKey: def.wrapKey, error: e.message }; }
        });
        return json(res, { pages: pages ? pages.list() : [], templatePages: sys ? sys.list() : [], blockPages });
      }
      // 区块页面：按配置白名单写 site.json / about.json / picks-by-room.json 的分节
      if (req.method === 'PUT' && sub === 'pages/block') {
        const body = await readBody(req);
        const def = blockPagesFor(pid).find((x) => x.id === String(body?.id || ''));
        if (!def) return json(res, { error: `清单里没有区块页面 ${body?.id || '(空)'}` }, 400);
        const before = JSON.parse(fs.readFileSync(def.file, 'utf8'));
        let values = body.values;
        if (values === undefined || typeof values !== 'object' || values === null) {
          return json(res, { error: 'values 必须是对象' }, 400);
        }
        // wrapKey：表单把顶层数组包成 { key: [...] }，写回时解包还原成数组
        if (def.wrapKey) {
          if (!Array.isArray(values[def.wrapKey])) return json(res, { error: `${def.wrapKey} 必须是数组` }, 400);
          values = values[def.wrapKey];
        }
        revisionsFor(pid).snapshot('pages', 'block-' + def.id, JSON.stringify(def.section ? before[def.section] : before, null, 2), 'json');
        const next = def.section ? { ...before, [def.section]: values } : values;
        const tmp = `${def.file}.intence-${process.pid}.tmp`;
        try {
          fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', 'utf8');
          fs.renameSync(tmp, def.file);
        } finally { try { fs.unlinkSync(tmp); } catch { /* 已 rename */ } }
        return json(res, { ok: true, id: def.id, file: def.file });
      }
      // 模板页（首页 / 简介 / 常见问题）：字段化编辑 data/systemPages.json
      if (req.method === 'PUT' && sub === 'pages/template') {
        const body = await readBody(req);
        if (!sys) return json(res, { error: '该项目没有模板页' }, 404);
        const before = sys.read(body.id);
        revisionsFor(pid).snapshot('pages', 'template-' + body.id, JSON.stringify(before.values, null, 2), 'json');
        return json(res, sys.save(body.id, body.values || {}));
      }
      if (req.method === 'POST' && sub === 'pages') {
        const body = await readBody(req);
        if (!pages) return json(res, { error: '该项目未配置 dataFiles.pages / pagesDir' }, 400);
        if (!body.slug || !body.md) return json(res, { error: 'slug 和 md 必填' }, 400);
        const before = pages.read(body.slug);
        if (before?.md) revisionsFor(pid).snapshot('pages', body.slug, before.md, 'md');
        return json(res, pages.save(body.slug, body.md));
      }
      if (req.method === 'DELETE' && sub === 'pages') {
        const body = await readBody(req);
        if (!pages) return json(res, { error: '该项目未配置 dataFiles.pages / pagesDir' }, 400);
        if (!body.slug) return json(res, { error: 'slug 必填' }, 400);
        return json(res, { ok: true, removed: pages.remove(body.slug) });
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }

  // ---- 代码统计：统计脚本 / 头部代码 / 底部脚本（独立于站点信息） ----
  if (sub === 'codes') {
    const codes = codesFor(currentProject(url));
    if (!codes) return json(res, { error: '该项目未配置 dataFiles.code / codeFile，不能管理站点代码' }, 400);
    if (req.method === 'GET') {
      const d = codes.read();
      return json(res, { values: d.values, file: d.file });
    }
    if (req.method === 'PUT') {
      const body = await readBody(req);
      const d = codes.write(body.values || {});
      return json(res, { ok: true, values: d.values, file: d.file });
    }
    return send(res, 405, 'Method not allowed');
  }

  // ---- 外观：站点信息 / 样式 / 页头 / 页脚 / 区块管理器 ----
  if (['site', 'theme', 'nav', 'footer', 'blocks'].includes(sub)) {
    const appearance = appearanceFor(currentProject(url));
    if (!appearance) return json(res, { error: '该项目未配置 dataFiles.site / siteFile，不能管理外观' }, 400);
    try {
      if (req.method === 'GET') {
        if (sub === 'site') return json(res, { values: appearance.read().site, file: appearance.files.site });
        if (sub === 'theme') return json(res, { values: appearance.read().theme, file: appearance.files.site });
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
        if (sub === 'theme') return json(res, { ok: true, ...appearance.writeSection('theme', body.values || {}) });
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

  // ---- 后台自身设置（语言 / 登录页 / 后台样式）：按项目一套，存 <dataDir>/admin-ui.json ----
  // 不碰 site.json（前台数据），也不写 projects.local.json（主机 shared/ 归 root）
  if (sub === 'admin-ui') {
    const ui = adminUiFor(currentProject(url));
    if (!ui) return json(res, { error: '该项目没有数据目录，不能保存后台设置' }, 400);
    const payload = (values) => ({ lang: values.lang, login: values.login, style: values.style, file: ui.file });
    if (req.method === 'GET') return json(res, payload(ui.read()));
    if (req.method === 'PUT') {
      const body = await readBody(req);
      const values = body.values && typeof body.values === 'object' ? body.values : body;
      return json(res, { ok: true, ...payload(ui.write(values)) });
    }
    return send(res, 405, 'Method not allowed');
  }

  // ---- 分类：一个菜单两个 tab，写回项目的 categories.ts（类目树）与 tags.ts（标签） ----
  if (sub === 'taxonomy') {
    const tax = taxonomyFor(currentProject(url), url.searchParams.get('scope') || '');
    if (!tax) return json(res, { error: '该项目未配置 dataFiles.categories / dataFiles.tags，不能管理分类' }, 400);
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
    if (!tools) return json(res, { error: '该项目未配置 dataFiles.tools / toolsFile，不能管理工具目录' }, 400);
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
  if (sub === 'products' || sub === 'products/import') {
    const products = productsFor(currentProject(url));
    if (!products) return json(res, { error: '该项目未配置 dataFiles.products / productsFile / productsDir，不能管理联盟产品' }, 400);
    try {
      if (req.method === 'GET') {
        const info = products.read();
        const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
        let all = info.products;
        if (q) all = all.filter((row) => Object.values(row || {}).some((v) => productSearchText(v).toLowerCase().includes(q)));
        const p = pageParams(url);
        if (!p) return json(res, info);
        const r = pageResult(all, p);
        return json(res, { ...info, products: r.items, count: r.count, offset: r.offset, limit: r.limit, page: r.page });
      }
      if (req.method === 'POST' && sub === 'products/import') {
        const body = await readBody(req);
        const rev = revisionsFor(currentProject(url));
        const r = products.importText(String(body.text || ''), { snapshot: (...args) => rev.snapshot(...args) });
        return json(res, { ok: true, ...r });
      }
      if (req.method === 'PUT') {
        const body = await readBody(req);
        const rev = revisionsFor(currentProject(url));
        const keyOf = (x) => String(x?.slug || x?.id || x?.key || '');
        // 列表按需分页后，前端手里只有当前页，PUT 必须按 key 合并而不是整表替换：
        // 没提交的记录原样保留，只有显式列出的 delete 才删除。
        const old = products.read().products;
        const next = Array.isArray(body.products) ? body.products : [];
        const nextMap = new Map(next.map((x) => [keyOf(x), x]));
        const toDelete = new Set((Array.isArray(body.delete) ? body.delete : []).map((x) => String(x)));
        for (const row of old) {
          const key = keyOf(row);
          const updated = nextMap.get(key);
          if (updated && JSON.stringify(updated) !== JSON.stringify(row)) {
            rev.snapshot('products', key, JSON.stringify(row, null, 2), 'json');
          }
        }
        const oldKeys = new Set(old.map(keyOf));
        const merged = old.map((row) => nextMap.has(keyOf(row)) ? nextMap.get(keyOf(row)) : row);
        for (const row of next) if (!oldKeys.has(keyOf(row))) merged.push(row);
        const final = toDelete.size ? merged.filter((row) => !toDelete.has(keyOf(row))) : merged;
        return json(res, { ok: true, count: products.write(final) });
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }

  // ---- 作者名单（与用户表合并）----
  // 作者 = 用户的展示资料；旧 authors.json 里的历史署名仍补进列表，避免老文章下拉丢名。
  // 写操作一律走 /api/admin/users；这里保留 GET，让 editor 也能读到署名清单。
  if (sub === 'authors') {
    const authors = authorsFor(currentProject(url));
    try {
      if (req.method === 'GET') {
        const users = userStore.list();
        const rows = users.map((u) => ({ slug: u.username, name: u.name || u.username, bio: u.bio || '', managed: true }));
        const known = new Set(rows.map((x) => x.name));
        if (authors) {
          for (const a of authors.names().authors) {
            if (!known.has(a.name)) rows.push({ ...a, managed: false });
          }
        }
        return json(res, { authors: rows, names: rows.map((x) => x.name), source: userStore.exists() ? 'users' : 'authors.json' });
      }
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
        return json(res, { ok: true, ...types.writeItems(String(body.type || slug), body.items, body.patch) });
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return json(res, { error: e.message }, 400);
    }
  }

  const store = storeFor(currentProject(url));
  // 文件数据源优先：HouseScenery 用 public/_redirects，即使项目 source=d1 也能管跳转
  const redirects = redirectsFor(currentProject(url));

  try {
    // ---- GET ----
    if (req.method === 'GET') {
      // 所有列表面板共用：带上 limit 就按页返回，q 由服务端先过滤再切片
      const page = pageParams(url);
      const q = String(url.searchParams.get('q') || '').trim();
      if (sub === 'comments') {
        const ownerName = siteOwnerName();
        const rows = (await store.listComments(url.searchParams.get('status') || 'all')).map((c) => {
          const isAdmin = store.isOwnerComment(c);
          return { ...c, name: isAdmin ? ownerName : store.displayName(c), isAdmin };
        });
        // 留言板（留言页）与文章评论在同一张表里，来源筛选要跟着分页走，不能在前端筛
        const source = url.searchParams.get('source') || 'all';
        const bySource = rows.filter((c) => source === 'all'
          || (source === 'guestbook' ? c.slug === GUESTBOOK_SLUG : c.slug !== GUESTBOOK_SLUG));
        if (bySource.some((c) => !c.page_title)) {
          const titles = articleTitlesFor(currentProject(url));
          for (const c of bySource) if (!c.page_title) c.page_title = titles.get(c.slug) || '';
        }
        return json(res, pagedBody('comments',
          listPage(bySource, page, q, (c) => [c.name, c.email, c.content, c.slug, c.page_title]), {}));
      }
      if (sub === 'links') return json(res, await store.getLinkTable());
      if (sub === 'messages') {
        if (typeof store.listMessages !== 'function') return json(res, { error: '该项目没有 D1 留言数据' }, 400);
        const status = url.searchParams.get('status') || 'all';
        if (!['all', 'new', 'read', 'spam'].includes(status)) return json(res, { error: 'bad status' }, 400);
        const messages = await store.listMessages(status);
        return json(res, pagedBody('messages',
          listPage(messages, page, q, (m) => [m.name, m.email, m.content, m.status]), {}));
      }
      if (sub === 'likes') {
        if (typeof store.listLikes !== 'function') return json(res, { error: '该项目没有 D1 点赞数据' }, 400);
        const likes = await store.listLikes();
        // sum 是这面墙的总赞数，跟「多少行」分开：面板翻页时计数仍要稳定
        const sum = likes.reduce((n, r) => n + (Number(r.likes) || 0), 0);
        return json(res, pagedBody('likes', listPage(likes, page, q, (r) => r.slug || ''), { sum }));
      }
      if (sub === 'clicks') {
        if (typeof store.listLinkHits !== 'function') return json(res, { error: '该项目没有 D1 点击数据' }, 400);
        // D1 的 link_hits 有几千行（HouseScenery 约 2700），全表拉回来再切是本轮要解决的问题；
        // 存储层能直接分页就用它的 COUNT + LIMIT，文件数据源才走内存切片。
        const raw = typeof store.pageLinkHits === 'function' && page
          ? await store.pageLinkHits({ offset: page.offset, limit: page.limit, q })
          : null;
        if (raw) return json(res, pagedBody('clicks', raw, { sum: raw.sum }));
        const clicks = await store.listLinkHits();
        const sum = clicks.reduce((n, r) => n + (Number(r.hits) || 0), 0);
        return json(res, pagedBody('clicks', listPage(clicks, page, q, (r) => r.slug || ''), { sum }));
      }
      // ---- 通用数据集（清单 kind=dataset）：只读表格，数据集 id 由清单声明 ----
      // 不支持的项目（JSON 数据源 / 没有声明该 id）返回空表，不报 400：
      // 面板本身是按清单开关的，切换项目时不该把界面变成错误页。
      if (sub.startsWith('dataset/')) {
        const id = sub.slice('dataset/'.length);
        if (typeof store.listDataset !== 'function') return json(res, { items: [], total: 0 });
        const data = await store.listDataset(id);
        if (!data) return json(res, { items: [], total: 0 });
        const items = Array.isArray(data.items) ? data.items : [];
        const r = listPage(items, page, q, (x) => [x.id, x.name].join(' '));
        return json(res, { dataset: data.id, columns: data.columns || [], items: r.items, total: r.total,
          ...(r.offset != null ? { offset: r.offset, limit: r.limit, page: r.page } : {}) });
      }
      if (sub === 'redirects') {
        if (!redirects && isD1(currentProject(url))) {
          return json(res, { error: 'D1 数据源没有跳转规则表（/go 走联盟短链）；要管理请配置 redirectsFile' }, 400);
        }
        const list = redirects ? redirects.read().redirects : store.listRedirects();
        const r = listPage(list, page, q, (x) => [x.from, x.to].join(' '));
        return json(res, {
          redirects: r.items, total: r.total,
          ...(r.offset != null ? { offset: r.offset, limit: r.limit, page: r.page } : {}),
          ...(redirects ? { file: redirects.file, source: 'file' } : {}),
        });
      }
      if (sub === 'notfounds') {
        const raw = page && typeof store.pageNotFounds === 'function'
          ? await store.pageNotFounds({ offset: page.offset, limit: page.limit, q })
          : null;
        if (raw) return json(res, pagedBody('notfounds', raw));
        const all = await store.listNotFounds();
        return json(res, pagedBody('notfounds', listPage(all, page, q, (x) => x.path || '')));
      }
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
            name: String(body.name || '').trim().slice(0, 50) || siteOwnerName(),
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
      if (sub === 'messages') {
        if (typeof store.setMessageStatus !== 'function') return json(res, { error: '该项目没有 D1 留言数据' }, 400);
        const id = String(body.id || body.key || '').replace(/^m_/, '');
        if (!id || !['read', 'new', 'spam', 'delete'].includes(body.action)) return json(res, { error: 'bad request' }, 400);
        const ok = body.action === 'delete'
          ? await store.deleteMessage(id)
          : await store.setMessageStatus(id, body.action);
        return ok ? json(res, { ok: true }) : json(res, { error: 'not found' }, 404);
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
        const { from, to, code } = body;
        if (!from || !String(from).startsWith('/') || !to) return json(res, { error: 'from 必须以 / 开头，to 必填' }, 400);
        if (!/^https?:\/\//.test(to) && !String(to).startsWith('/')) return json(res, { error: 'to 必须是 /path 或完整 URL' }, 400);
        const rec = { from: String(from), to: String(to), code: [301, 302, 307, 308].includes(code) ? code : 301 };
        try {
          if (redirects) return json(res, { ok: true, rule: redirects.put(rec) });
          if (isD1(currentProject(url))) return json(res, { error: 'D1 数据源没有跳转规则表（/go 走联盟短链）；要管理请配置 redirectsFile' }, 400);
          return json(res, { ok: true, rule: store.putRedirect(rec) });
        } catch (e) { return json(res, { error: e.message }, 400); }
      }
      return json(res, { error: 'not found: PUT /api/admin/' + sub }, 404);
    }

    // ---- DELETE ----
    if (req.method === 'DELETE') {
      const body = await readBody(req);
      if (sub === 'redirects') {
        if (!body.from) return json(res, { error: 'bad request' }, 400);
        try {
          if (redirects) return json(res, { ok: true, removed: redirects.remove(String(body.from)) });
          if (isD1(currentProject(url))) return json(res, { error: 'D1 数据源没有跳转规则表（/go 走联盟短链）；要管理请配置 redirectsFile' }, 400);
          store.deleteRedirect(String(body.from));
          return json(res, { ok: true });
        } catch (e) { return json(res, { error: e.message }, 400); }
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
  // 子路径挂载：补尾斜杠（前端资源用相对路径，缺斜杠会解析到站点根），再剥掉前缀
  if (BASE_PATH) {
    if (url.pathname === BASE_PATH) {
      res.writeHead(301, { Location: `${BASE_PATH}/${url.search || ''}` });
      return res.end();
    }
    if (url.pathname.startsWith(BASE_PATH + '/')) {
      url.pathname = url.pathname.slice(BASE_PATH.length) || '/';
    }
  }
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
      sendStatic(req, res, data, MIME[path.extname(full).toLowerCase()] || 'application/octet-stream');
    });
  }

  // demo 模板的前台预览：/preview/ → 该项目的静态构建产物
  if (pathname === '/preview' || pathname.startsWith('/preview/')) return servePreview(req, res, pathname);

  const full = safePath(url.pathname || '/');
  if (!full) return send(res, 403, 'Forbidden');
  // 后台资源带 ?v=<版本> 时可以长缓存（发版换 URL），没带版本仍走每次校验
  const assetVer = url.searchParams.get('v') || '';
  const immutable = assetVer === VERSION;
  fs.readFile(full, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    const ext = path.extname(full).toLowerCase();
    if (path.basename(full) === 'index.html') {
      // HTML 必须每次拿最新：它决定下面引用的是哪个版本的资源
      const html = injectBootState(injectAssetVersion(injectLoginUi(injectBrandCss(data.toString('utf8')))), req);
      return sendStatic(req, res, Buffer.from(html, 'utf8'), MIME['.html'], { noStore: true });
    }
    if (immutable && ext === '.js') {
      return sendStatic(req, res, versionizeModule(full, data, assetVer), MIME['.js'], { immutable: true });
    }
    sendStatic(req, res, data, MIME[ext] || 'application/octet-stream', { immutable });
  });
});

// 退出时刷所有项目的数据
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.once(sig, () => {
    for (const s of stores.values()) s.flushNow();
    process.exit(0);
  });
}

function onListening() {
  const where = SOCKET_PATH ? `unix:${SOCKET_PATH}` : `http://${HOST}:${PORT}`;
  console.log(`Intence v${VERSION} 已启动：${where}${BASE_PATH ? `（挂载在 ${BASE_PATH}）` : ''}`);
  console.log(`项目注册表：${registry.source}（${registry.projects.length} 个项目）`);
  for (const p of registry.projects) {
    if (p.source === 'd1') {
      console.log(`  · ${p.id} → D1 ${p.d1?.databaseId || '(未配置)'}（凭证 ${p.d1?.tokenEnv || 'CLOUDFLARE_API_TOKEN'}）`);
      continue;
    }
    const dir = path.isAbsolute(p.dataDir) ? p.dataDir : path.resolve(ROOT, p.dataDir);
    console.log(`  · ${p.id} → ${dir}${fs.existsSync(path.join(dir, 'store.json')) ? '' : '（store.json 不存在，首次写入时创建）'}`);
    for (const hint of manifestHints(p)) console.log(`    ⚠ ${hint}`);
  }
  const mode = authMode();
  console.log(`登录：${mode === 'none' ? '未启用（仅本机开发）' : mode === 'token' ? '已启用（ADMIN_TOKEN 应急通道）' : '已启用（用户名密码 + 可选两步验证）'}`);
  // 首次安装：需要登录却还没有用户时提示入口。默认先到先得（第一个访问者建号）；
  // 只有配了 SETUP_KEY 才要求填密钥——那种模式下密钥是运维自己设的环境变量，不用打印。
  if (authRequired() && !userStore.exists() && !ADMIN_TOKEN) {
    console.log('');
    if (SETUP_KEY) {
      console.log('  ⚠ 首次启动：已启用 SETUP_KEY 加固，打开后台需填该密钥才能创建第一个管理员。');
    } else {
      console.log('  ⚠ 首次启动：首个打开后台的人将成为管理员（先到先得），请尽快建号。');
      console.log('    建号后入口自动关闭；想加人请到「系统 → 用户」建号或发邀请码。');
    }
    console.log('');
  }
  if (AUTH_REQUIRED && !process.env.SESSION_SECRET && !ADMIN_TOKEN && !ADMIN_PASSWORD) {
    console.warn('  ⚠ 线上模式建议配 SESSION_SECRET：否则两步验证密钥可被离线解开。');
  }
  console.log('按 Ctrl+C 停止。');
}

server.on('error', (err) => {
  const where = SOCKET_PATH ? `unix:${SOCKET_PATH}` : `${HOST}:${PORT}`;
  console.error(`[server] 监听失败 ${where}：${err.message}`);
  process.exit(1);
});

if (SOCKET_PATH) {
  // 残留 socket 会让 listen 报 EADDRINUSE，先清掉
  try { fs.unlinkSync(SOCKET_PATH); } catch { /* 不存在即正常 */ }
  server.listen(SOCKET_PATH, onListening);
} else {
  server.listen(PORT, HOST, onListening);
}
