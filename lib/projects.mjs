/**
 * Intence lib/projects：把一个外部目录读成后台项目配置。
 *
 * 设计口径（2026-12）：**项目 = 指针，不是副本**。
 * 「导入项目」只往 projects.local.json 写一条路径，数据目录、文章目录、前台源码全部原地读，
 * 不复制、不搬动、不写用户数据。关闭项目 = 从注册表拿掉这条指针，磁盘上的东西一律不动。
 *
 * 这里只有纯函数（列目录 / 扫结构 / 拼草稿），注册表读写仍归 server，
 * 方便单测，也避免 lib 层知道 Intence 装在哪个目录。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

/** 目录里出现这些 JSON 就当它是 dataDir；反过来缺得太多就不建议导入 */
const DATA_FILE_KEYS = ['site', 'code', 'promos', 'categories', 'tags', 'pages', 'deals', 'links', 'products', 'tools', 'store'];
const ARTICLES_CANDIDATES = ['src/content/articles', 'src/content/posts', 'content/articles', 'content/posts'];
const PAGES_CANDIDATES = ['src/content/pages', 'content/pages'];
const UPLOAD_CANDIDATES = [
  'public/wp-content/uploads', 'public/uploads', 'public/pages-image', 'public/images', 'public/media', 'public/assets/images',
];
const PRODUCTS_CANDIDATES = ['src/data/products', 'data/products'];
const DEALS_CANDIDATES = ['src/data/deals', 'data/deals'];
/** 内容 JSON 可能所在的目录（Astro 站点常见 src/data；纯静态站常见 data 或 static/data） */
const CONTENT_DIR_CANDIDATES = ['src/data', 'data', 'static/data', 'content/data', 'src/content/data'];
/** 浏览目录时最多列多少个子目录，避免打开 home 卡住 */
const BROWSE_LIMIT = 300;

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };

/** 目录名 → 项目 id：只留 ascii 小写字母数字和 - _，中文等一律丢弃后兜底 */
export function slugifyProjectId(name) {
  const base = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base.slice(0, 40) || 'project';
}

/** 从 site.json / manifest.json 里尽量抠出站点名与网址；两处都没有就返回空 */
function siteMetaFrom(siteFile, manifestFile) {
  const out = { name: '', nameEn: '', siteUrl: '', note: '' };
  const site = siteFile ? readJson(siteFile) : null;
  if (site && typeof site === 'object') {
    const s = site.SITE && typeof site.SITE === 'object' ? site.SITE : (site.site && typeof site.site === 'object' ? site.site : site);
    out.name = String(s.name || s.siteName || s.title || '').trim();
    out.siteUrl = String(s.url || s.siteUrl || '').trim();
  }
  const mf = manifestFile ? readJson(manifestFile) : null;
  if (mf && typeof mf === 'object') {
    if (!out.name) out.name = String(mf.siteName || '').trim();
    out.nameEn = String(mf.siteNameEn || '').trim();
    out.note = String(mf.note || '').trim();
  }
  return out;
}

/**
 * 扫描一个目录，返回项目草稿 + 「看到了什么」的证据列表。
 * 不写任何文件；草稿由前端展示、用户确认后才进注册表。
 */
export function scanFolder(input) {
  const dir = path.resolve(String(input || '').trim());
  let st;
  try { st = fs.statSync(dir); } catch { throw new Error(`目录不存在：${dir}`); }
  if (!st.isDirectory()) throw new Error(`不是目录：${dir}`);

  const evidence = [];
  const mark = (label, value, ok = true) => { evidence.push({ label, value, ok }); return ok; };
  const pick = (label, candidates) => {
    for (const rel of candidates) {
      const abs = path.join(dir, rel);
      if (isDir(abs)) { mark(label, rel, true); return abs; }
    }
    return '';
  };
  const rel = (abs) => (abs ? path.relative(dir, abs).split(path.sep).join('/') : '');

  // ---- 数据目录：运行时数据（store.json / 草稿 / 日志）优先 <dir>/data ----
  // 内容 JSON 可能不在同一个目录（Astro 常见 data/ 放运行时、src/data 放内容），
  // 所以内容文件单独按 CONTENT_DIR_CANDIDATES 找，找到后写绝对路径进 dataFiles。
  let dataDir = '';
  if (isDir(path.join(dir, 'data'))) {
    dataDir = path.join(dir, 'data');
    mark('数据目录', 'data', true);
  } else {
    dataDir = dir;
    mark('数据目录', '（就是所选目录）', true);
  }
  const contentDirs = [];
  for (const candidate of CONTENT_DIR_CANDIDATES) {
    const abs = path.join(dir, candidate);
    if (isDir(abs) && !contentDirs.includes(abs)) contentDirs.push(abs);
  }
  if (!contentDirs.includes(dataDir)) contentDirs.push(dataDir);
  if (!contentDirs.includes(dir)) contentDirs.push(dir);

  // ---- 数据文件清单（统一走 dataFiles.<key>；不在 dataDir 里的写绝对路径） ----
  const dataFiles = {};
  const contentHits = [];
  for (const key of DATA_FILE_KEYS) {
    for (const cd of contentDirs) {
      const abs = path.join(cd, key + '.json');
      if (!isFile(abs)) continue;
      dataFiles[key] = cd === dataDir ? key + '.json' : abs;
      contentHits.push(key);
      break;
    }
  }
  const dataFileCount = contentHits.length;
  mark('数据文件', dataFileCount ? contentHits.join(' / ') : '未找到', dataFileCount > 0);
  const contentDir = contentDirs.find((cd) => cd !== dataDir && DATA_FILE_KEYS.some((k) => isFile(path.join(cd, k + '.json'))));
  if (contentDir) mark('内容目录', rel(contentDir), true);

  // ---- 清单：<dir>/manifest.json，或 manifests/ 下唯一一个 ----
  let manifest = '';
  if (isFile(path.join(dir, 'manifest.json'))) {
    manifest = path.join(dir, 'manifest.json');
    mark('清单', 'manifest.json', true);
  } else if (isDir(path.join(dir, 'manifests'))) {
    const list = fs.readdirSync(path.join(dir, 'manifests')).filter((n) => n.endsWith('.json'));
    if (list.length === 1) {
      manifest = path.join(dir, 'manifests', list[0]);
      mark('清单', 'manifests/' + list[0], true);
    } else {
      mark('清单', list.length ? `manifests/ 下有 ${list.length} 个，需手填` : 'manifests/ 为空', false);
    }
  } else {
    mark('清单', '未找到（将用公共清单）', false);
  }

  const articlesDir = pick('文章目录', ARTICLES_CANDIDATES);
  const pagesDir = pick('页面目录', PAGES_CANDIDATES);
  const uploadDir = pick('上传目录', UPLOAD_CANDIDATES);
  const productsDir = pick('产品目录', PRODUCTS_CANDIDATES);
  const dealsDir = pick('优惠目录', DEALS_CANDIDATES);
  let redirectsFile = '';
  if (isFile(path.join(dir, 'public', '_redirects'))) {
    redirectsFile = path.join(dir, 'public', '_redirects');
    mark('跳转文件', 'public/_redirects', true);
  }

  const siteFile = dataFiles.site
    ? (path.isAbsolute(dataFiles.site) ? dataFiles.site : path.join(dataDir, dataFiles.site))
    : '';
  const meta = siteMetaFrom(siteFile, manifest);
  const baseName = path.basename(dir);
  const name = meta.name || baseName;
  // id 优先用目录名：站点名多是中文，直接 slug 化会只剩零碎字母
  const id = slugifyProjectId(baseName);

  const draft = {
    id,
    name,
    nameEn: meta.nameEn || '',
    source: 'file',
    dataDir: dataDir || '',
    dataFiles: dataFileCount ? dataFiles : undefined,
    manifest: manifest || '',
    articlesDir: articlesDir || '',
    pagesDir: pagesDir || '',
    uploadDir: uploadDir || '',
    productsDir: productsDir || '',
    dealsDir: dealsDir || '',
    redirectsFile: redirectsFile || '',
    siteUrl: meta.siteUrl || '',
    // 外部门录默认按「本地发布」处理：文章写回该目录，不推 GitHub
    publishMode: 'local',
    note: meta.note || `由目录扫描添加：${baseName}`,
  };
  // 空字段不写进配置，避免注册表里一堆 "" 干扰阅读
  for (const [k, v] of Object.entries(draft)) {
    if (v === '' || v === undefined) delete draft[k];
  }
  draft.dir = dir;

  const usable = Boolean(dataDir) && dataFileCount > 0;
  if (!usable) mark('结论', '没认出数据目录，导入后各面板会是空态', false);

  return {
    ok: true,
    dir,
    usable,
    draft,
    evidence,
    // 前端把这几项折叠起来，不让用户改（改了大概率对不上）
    detected: {
      dataDir: dataDir ? rel(dataDir) : '',
      files: Object.keys(dataFiles),
      manifest: rel(manifest),
      articlesDir: rel(articlesDir),
      pagesDir: rel(pagesDir),
      uploadDir: rel(uploadDir),
    },
  };
}

/** 目录浏览：给「导入项目」弹窗做导航，只列子目录 */
export function browseFolders(input) {
  const home = os.homedir();
  const dir = path.resolve(String(input || '').trim() || home);
  let st;
  try { st = fs.statSync(dir); } catch { throw new Error(`目录不存在：${dir}`); }
  if (!st.isDirectory()) throw new Error(`不是目录：${dir}`);

  const roots = [{ name: '主目录', path: home }];
  if (process.platform === 'win32') {
    for (const letter of 'CDEFGHIJ') {
      const drive = letter + ':/';
      if (isDir(drive)) roots.push({ name: letter + ':', path: path.resolve(drive) });
    }
  } else {
    roots.push({ name: '/', path: '/' });
  }

  const dirs = [];
  try {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (dirs.length >= BROWSE_LIMIT) break;
      if (!ent.isDirectory()) continue;
      if (ent.name.startsWith('.') || ent.name === 'node_modules') continue;
      const abs = path.join(dir, ent.name);
      dirs.push({
        name: ent.name,
        path: abs,
        // 顺手标出「看起来是个站点项目」，让用户少点几次
        project: isDir(path.join(abs, 'data')) || isFile(path.join(abs, 'manifest.json')),
      });
    }
  } catch { /* 权限不足就当空目录 */ }
  dirs.sort((a, b) => (Number(b.project) - Number(a.project)) || a.name.localeCompare(b.name));
  return { ok: true, dir, parent: path.dirname(dir) === dir ? '' : path.dirname(dir), roots, dirs };
}

/** id 规则在前后端各校验一次；放这里让 server 只有一处引用 */
export function validProjectId(id) {
  return /^[a-z0-9][a-z0-9_-]{0,40}$/.test(String(id || ''));
}

// ---------------- 项目注册表（读写 / 增删） ----------------
/**
 * 注册表就是「指针清单」：谁是默认项目、有哪些项目、各自指向哪个目录。
 * 写入时保留 _说明、enabled:false 这类加载时会被过滤掉的内容，不做整体覆盖。
 */

function httpError(status, message) { const e = new Error(message); e.status = status; return e; }

/** 读注册表；没有文件就用传入的兜底列表（内置默认项目） */
export function loadRegistry(baseDir) {
  for (const name of ['projects.local.json', 'projects.json']) {
    const file = path.join(baseDir, name);
    if (!fs.existsSync(file)) continue;
    try {
      const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (Array.isArray(cfg.projects)) {
        return {
          source: name,
          defaultProject: cfg.defaultProject || cfg.projects[0]?.id,
          // 顶层 projectSwitcher 可显式覆盖；不写就由服务端按「项目数 / 注册表可写」自动判断
          switcher: typeof cfg.projectSwitcher === 'boolean' ? cfg.projectSwitcher : null,
          projects: cfg.projects.filter((p) => p.id && p.enabled !== false),
        };
      }
    } catch (e) {
      console.error(`[projects] ${name} 读取失败，跳过:`, e.message);
    }
  }
  return { source: 'builtin', switcher: null, defaultProject: 'default', projects: [{ id: 'default', name: '默认项目', dataDir: 'data' }] };
}

/** 写哪一份：已经存在的那份（projects.local.json 优先），都没有就新建 local */
export function registryFileFor(configDir, source) {
  return path.join(configDir, source === 'projects.json' ? 'projects.json' : 'projects.local.json');
}

export function readRegistryRaw(file, fallbackProjects, fallbackDefault) {
  try {
    const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(cfg.projects)) throw new Error('projects 字段不是数组');
    return cfg;
  } catch (e) {
    if (e.code === 'ENOENT') {
      return { defaultProject: fallbackDefault, projects: (fallbackProjects || []).map((p) => ({ ...p })) };
    }
    throw httpError(500, `项目注册表读取失败：${file}（${e.message}）`);
  }
}

export function writeRegistryRaw(file, cfg) {
  const body = JSON.stringify(cfg, null, 2) + '\n';
  const tmp = `${file}.tmp-${process.pid}`;
  try {
    fs.writeFileSync(tmp, body);
    fs.renameSync(tmp, file);
    return;
  } catch { /* 目录不可写时落到原地写 */ }
  try { fs.rmSync(tmp, { force: true }); } catch { /* 临时文件可能没建出来 */ }
  // 主机 shared/ 目录归 root、对服务账号不可写，但文件本身可写时原地写仍能落盘
  try {
    fs.writeFileSync(file, body);
  } catch (e) {
    throw httpError(500, `项目注册表不可写：${file}（${e.code || e.message}）。主机上请先把该文件 chown 给服务账号。`);
  }
}

/** 允许从请求体写进注册表的字段；其余一律忽略，避免把任意键塞进配置 */
const PROJECT_WRITE_FIELDS = [
  'name', 'nameEn', 'note', 'siteUrl', 'source', 'dataDir', 'dataFiles', 'manifest', 'articlesDir', 'articlesRepoDir',
  'pagesDir', 'uploadDir', 'uploadPrefix', 'productsDir', 'productsFile', 'productsMainFile', 'productsVar',
  'dealsDir', 'dealsFile', 'dealsFieldMap', 'dealsReadOnly', 'redirectsFile', 'publishMode', 'github', 'brand',
  'taxonomy', 'appearance', 'fields', 'blockPages', 'blockedReferrers', 'd1', 'enabled', 'locked',
];

/** 校验并挑出可写入的项目字段（空字符串丢掉，注册表里不留 ""） */
export function normalizeProject(input, baseDir) {
  const body = input && typeof input === 'object' ? input : {};
  const id = String(body.id || '').trim();
  if (!validProjectId(id)) throw httpError(400, '项目 ID 只能用小写字母、数字、- 和 _，且以字母或数字开头');
  const name = String(body.name || '').trim();
  if (!name) throw httpError(400, '项目名称不能为空');
  const out = { id, name };
  for (const key of PROJECT_WRITE_FIELDS) {
    const v = body[key];
    if (v === undefined || v === null || v === '') continue;
    out[key] = typeof v === 'string' ? v.trim() : v;
  }
  if (out.source === 'd1') {
    const d1 = out.d1 && typeof out.d1 === 'object' ? out.d1 : {};
    if (!String(d1.accountId || '').trim() || !String(d1.databaseId || '').trim()) {
      throw httpError(400, 'D1 数据源需要 accountId 和 databaseId');
    }
    out.d1 = {
      accountId: String(d1.accountId).trim(),
      databaseId: String(d1.databaseId).trim(),
      tokenEnv: String(d1.tokenEnv || 'CLOUDFLARE_API_TOKEN').trim(),
    };
  } else {
    delete out.d1;
  }
  if (out.dataDir) {
    const dir = path.isAbsolute(out.dataDir) ? out.dataDir : path.resolve(baseDir, out.dataDir);
    let st;
    try { st = fs.statSync(dir); } catch { throw httpError(400, `数据目录不存在：${dir}`); }
    if (!st.isDirectory()) throw httpError(400, `数据目录不是文件夹：${dir}`);
    out.dataDir = dir;
  } else {
    throw httpError(400, '缺少数据目录：D1 项目也要给一个本地数据目录（站点内容仍读文件）');
  }
  return out;
}

/** 新增一条项目指针，返回 { project, cfg } */
export function addProject({ file, baseDir, input, fallbackProjects, fallbackDefault }) {
  const cfg = readRegistryRaw(file, fallbackProjects, fallbackDefault);
  const project = normalizeProject(input, baseDir);
  if (cfg.projects.some((x) => x.id === project.id)) throw httpError(409, `项目 ID 已存在：${project.id}`);
  cfg.projects.push(project);
  if (!cfg.defaultProject) cfg.defaultProject = project.id;
  writeRegistryRaw(file, cfg);
  return { project, cfg };
}

/**
 * 关掉一条项目指针：只动注册表，不碰磁盘上的数据目录。
 * locked（预览用的内置项目）和最后一个项目都不许删。
 */
export function removeProject({ file, id, fallbackProjects, fallbackDefault }) {
  const cfg = readRegistryRaw(file, fallbackProjects, fallbackDefault);
  const idx = cfg.projects.findIndex((x) => x.id === id);
  if (idx < 0) throw httpError(404, `没有这个项目：${id}`);
  const target = cfg.projects[idx];
  if (target.locked === true) throw httpError(400, `「${target.name || id}」是预览用的内置项目，不能关闭`);
  if (cfg.projects.length <= 1) throw httpError(400, '至少要保留一个项目');
  cfg.projects.splice(idx, 1);
  let defaultChanged = false;
  if (cfg.defaultProject === id) {
    cfg.defaultProject = cfg.projects.find((x) => x.enabled !== false)?.id || cfg.projects[0].id;
    defaultChanged = true;
  }
  writeRegistryRaw(file, cfg);
  return { removed: { id, name: target.name || id }, defaultChanged, cfg };
}
