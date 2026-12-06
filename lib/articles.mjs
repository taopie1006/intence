/**
 * 文章数据层 —— 从 qingsong-astro/src/lib/articles-store.ts 搬解析/序列化/草稿逻辑。
 *
 * 草稿存 dataDir/articles/*.json（本地，不进 git）；
 * 发布时经 GitHub Contents API 写回项目仓库 articlesRepoDir/<slug>.md，
 * 由项目自己的 CI + 主机 pull 生效。Intence 不改前台文件本身。
 *
 * createArticles({ articlesDir, articlesRepoDir, draftsDir, github, tagsRepoFile })
 */

import fs from 'node:fs';
import path from 'node:path';

const SLUG_RE = /^[\p{L}\p{N}_\-？，、：！（）]+$/u;

const FIELD_ALIASES = {
  date: 'pubDate', created: 'pubDate', publishdate: 'pubDate', datepublished: 'pubDate',
  modified: 'updatedDate', updated: 'updatedDate', lastmodified: 'updatedDate',
  summary: 'description', excerpt: 'description', desc: 'description',
  cover: 'image', thumbnail: 'image', coverimage: 'image', featuredimage: 'image',
  seotitle: 'seoTitle',
};
const FIELD_ORDER = [
  'title', 'description', 'pubDate', 'updatedDate', 'category', 'categories',
  'tags', 'keywords', 'seoTitle', 'noindex', 'canonical', 'image', 'author', 'sidebar', 'draft',
];

function canonicalKey(key) {
  if (FIELD_ORDER.includes(key)) return key;
  const k = key.toLowerCase().replace(/[-_\s]/g, '');
  return FIELD_ALIASES[k] || key;
}

// 项目字段表：配置里的键是「字段角色」，值是该项目 frontmatter 的原键名。
// date/excerpt 是 Intence 内部 pubDate/description 的角色别名；其余角色与内部键同名。
const ROLE_TO_INTERNAL = { date: 'pubDate', excerpt: 'description' };

function normalizeFieldMap(fields) {
  if (!fields || typeof fields !== 'object' || !Object.keys(fields).length) return null;
  const internalToPhysical = {};
  const physicalToInternal = {};
  for (const [role, physical] of Object.entries(fields)) {
    if (typeof physical !== 'string' || !physical.trim()) continue;
    const internal = ROLE_TO_INTERNAL[role] || role;
    internalToPhysical[internal] = physical;
    physicalToInternal[physical] = internal;
  }
  // status（如 HouseScenery 的 status: published）承担 draft 的写回职责
  if (internalToPhysical.status) internalToPhysical.draft = internalToPhysical.status;
  const keyToInternal = { ...physicalToInternal };
  for (const key of Object.keys(internalToPhysical)) keyToInternal[key] = key;
  return { internalToPhysical, physicalToInternal, keyToInternal, statusKey: internalToPhysical.status || '' };
}

/** 只拆 frontmatter 的键/值行，不改值，供键名往返翻译用 */
function readMdParts(md) {
  const text = String(md || '').replace(/^\uFEFF/, '');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) throw new Error('缺少 frontmatter：文件必须以 --- 包裹的字段块开头');
  const fields = [];
  let current = null;
  for (const line of m[1].split(/\r?\n/)) {
    const item = line.match(/^\s+[-*]\s+(.*)$/);
    if (item && current) { current.lines.push(line); continue; }
    const i = line.indexOf(':');
    if (i < 1) { current = null; continue; }
    current = { key: line.slice(0, i).trim(), value: line.slice(i + 1).trim(), lines: [line] };
    fields.push(current);
  }
  return { fields, body: text.slice(m[0].length) };
}

function renderMdParts(parts) {
  const head = parts.fields.flatMap((f) => f.lines).join('\n');
  return `---\n${head}\n---\n\n${String(parts.body || '').replace(/^\n+/, '').replace(/\s*$/, '')}\n`;
}

function renameLine(line, key, value) {
  const indent = (line.match(/^\s*/) || [''])[0];
  return `${indent}${key}: ${value}`;
}
function unquote(v) {
  const s = String(v ?? '').trim();
  const m = s.match(/^(["'])([\s\S]*)\1$/);
  return m ? m[2] : s;
}
/** 值被编辑器改过后，沿用原文件该键的引号风格（"2026-10-13" 不要变成裸值） */
function keepQuoteStyle(value, originalValue) {
  const m = String(originalValue || '').trim().match(/^(["'])([\s\S]*)\1$/);
  if (!m) return String(value).trim();
  const raw = unquote(value);
  return `${m[1]}${raw}${m[1]}`;
}

/**
 * source → editor：原键名换成 Intence 内部键名（编辑器表单能读到值）；
 * editor → source：内部键名换回项目原键名，并按原文件键序保留未提交的字段。
 * 未配置字段表时完全原样返回，qingsong 行为不变。
 */
function translateMd(md, map, direction, originalMd = null) {
  if (!map) return String(md || '');
  const parts = readMdParts(md);
  if (direction === 'editor') {
    const fields = parts.fields.map((f) => {
      let key = map.physicalToInternal[f.key] || f.key;
      let value = f.value;
      if (map.statusKey && f.key === map.statusKey) {
        key = 'draft';
        value = f.value === 'draft' ? 'true' : 'false';
      } else if (map.internalToPhysical.pubDate && f.key === map.internalToPhysical.pubDate) {
        value = keepQuoteStyle(normalizeDateValue(unquote(value)), value);
      }
      return { ...f, key, value, lines: [renameLine(f.lines[0], key, value), ...f.lines.slice(1)] };
    });
    return renderMdParts({ ...parts, fields });
  }
  const original = originalMd ? readMdParts(originalMd) : { fields: [] };
  const originalByKey = new Map(original.fields.map((f) => [f.key, f]));
  const supplied = new Map();
  for (const f of parts.fields) {
    const physical = map.internalToPhysical[f.key] || f.key;
    // 编辑器专有键（category/keywords/sidebar…）不写进项目文件；
    // 已有文章只改原文件里存在的键，不凭空补 excerpt 之类的新字段（新文件不受此限）
    if (!originalByKey.has(physical) && (original.fields.length || !map.physicalToInternal[physical])) continue;
    let value = f.value;
    if (map.statusKey && physical === map.statusKey && f.key === 'draft') {
      value = value === 'true' ? 'draft' : 'published';
    } else if (map.internalToPhysical.pubDate && physical === map.internalToPhysical.pubDate) {
      const before = unquote(originalByKey.get(physical)?.value);
      const now = unquote(value);
      if (/^\d{4}-\d{2}-\d{2}$/.test(before) && /^\d{4}-\d{2}-\d{2}T00:00(?::00)?\+08:00$/.test(now)) value = now.slice(0, 10);
    }
    value = keepQuoteStyle(value, originalByKey.get(physical)?.value);
    supplied.set(physical, { key: physical, value, lines: [renameLine(f.lines[0], physical, value), ...f.lines.slice(1)] });
  }
  const fields = [];
  const used = new Set();
  for (const f of original.fields) {
    if (supplied.has(f.key)) { fields.push(supplied.get(f.key)); used.add(f.key); }
    else fields.push(f);
  }
  for (const [key, f] of supplied) if (!used.has(key)) fields.push(f);
  return renderMdParts({ ...parts, fields });
}

/** 供 pages.mjs 复用：按项目字段表做 frontmatter 键名往返翻译，值原样保留 */
export function translateMarkdownFields(md, fields, direction, originalMd = null) {
  return translateMd(md, normalizeFieldMap(fields), direction, originalMd);
}

function parseValue(raw) {
  const v = String(raw).trim();
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v === 'null' || v === '~') return null;
  if (v.startsWith('[') && v.endsWith(']')) {
    const inside = v.slice(1, -1).trim();
    if (!inside) return [];
    try {
      const parsed = JSON.parse(v);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch { /* 落到单引号 / 裸值兼容 */ }
    return inside.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  }
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1).replace(/""/g, '"').replace(/''/g, "'");
  }
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  return v;
}

/** 已预约：pubDate 在未来且不是草稿（本地与 GitHub 模式共用同一口径） */
function isScheduled(item) {
  const time = Date.parse(String(item?.pubDate || ''));
  return Number.isFinite(time) && time > Date.now() && item.draft !== true;
}
function isDue(item) {
  const time = Date.parse(String(item?.pubDate || ''));
  return Number.isFinite(time) && time <= Date.now() && item.draft !== true;
}

function normalizeDateValue(v) {
  const s = String(v ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s}T00:00:00+08:00`;
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s)) {
    return `${s.replace(' ', 'T')}${s.length === 16 ? ':00' : ''}+08:00`;
  }
  return v;
}

function extractSummary(body, max = 120) {
  const text = String(body || '')
    .replace(/!\[[^\]]*\]\(([^)]*)\)/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\[([^\]]+)\]\(([^)]*)\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const chars = [...text];
  return chars.length <= max ? text : `${chars.slice(0, max).join('')}…`;
}

export function parseArticle(md, fields = null) {
  const map = normalizeFieldMap(fields);
  const text = String(md || '').replace(/^\uFEFF/, '');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) throw new Error('缺少 frontmatter：文件必须以 --- 包裹的字段块开头');
  const data = {};
  let listKey = null;
  const list = [];
  const flush = () => {
    if (listKey) data[listKey] = list.map(String);
    listKey = null;
    list.length = 0;
  };
  for (const line of m[1].split(/\r?\n/)) {
    const item = line.match(/^\s+[-*]\s+(.*)$/);
    if (item && listKey) { list.push(String(parseValue(item[1]))); continue; }
    flush();
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf(':');
    if (i < 1) continue;
    const rawKey = t.slice(0, i).trim();
    const key = map ? (map.keyToInternal[rawKey] || rawKey) : canonicalKey(rawKey);
    const raw = t.slice(i + 1);
    if (!raw.trim()) { listKey = key; continue; }
    data[key] = parseValue(raw);
  }
  flush();
  if ('pubDate' in data) data.pubDate = normalizeDateValue(data.pubDate);
  if ('updatedDate' in data) data.updatedDate = normalizeDateValue(data.updatedDate);
  if (map?.statusKey && typeof data.status === 'string') data.draft = data.status === 'draft';
  if (data.status === 'draft') data.draft = true;
  const body = text.slice(m[0].length);
  if (!String(data.description || '').trim()) data.description = extractSummary(body);
  // HouseScenery 只有 categories（裸数组），列表/校验仍按 Intence 的主类目口径取第一个
  if (map && !data.category && Array.isArray(data.categories) && data.categories.length) data.category = String(data.categories[0]);
  return { data, body };
}

function formatValue(v) {
  if (typeof v === 'string' || Array.isArray(v)) return JSON.stringify(v);
  if (typeof v === 'boolean' || typeof v === 'number') return String(v);
  return JSON.stringify(String(v ?? ''));
}

export function serializeArticle(data, body, fields = null) {
  const map = normalizeFieldMap(fields);
  const lines = [];
  const used = new Set();
  const keys = [...FIELD_ORDER.filter((k) => k in data), ...Object.keys(data).filter((k) => !FIELD_ORDER.includes(k))];
  for (const key of keys) {
    if (data[key] === undefined) continue;
    const outKey = map ? (map.internalToPhysical[key] || key) : key;
    if (map && !map.physicalToInternal[outKey]) continue; // 项目字段表里没有的键不写回
    if (used.has(outKey)) continue;
    used.add(outKey);
    let value = data[key];
    if (map && outKey === map.statusKey && key === 'draft') value = value === true ? 'draft' : 'published';
    lines.push(`${outKey}: ${formatValue(value)}`);
  }
  return `---\n${lines.join('\n')}\n---\n\n${String(body || '').replace(/^\n+/, '').replace(/\s*$/, '')}\n`;
}

export function validateSlug(slug) {
  const s = String(slug || '').trim();
  if (!s || !SLUG_RE.test(s)) {
    throw new Error('slug 只能用中英文、数字、_、- 及全角标点（？，、：！（））');
  }
  if (s.length > 120) throw new Error('slug 不能超过 120 个字符');
  return s;
}

export function slugFromTitle(title) {
  const s = String(title || '')
    .replace(/[\\/:*?"<>|]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return validateSlug(s.slice(0, 120) || 'untitled');
}

export function validateArticle(data, body, knownTags) {
  const errors = [];
  if (!String(data.title || '').trim()) errors.push('标题必填');
  if (!String(data.description || '').trim()) errors.push('摘要必填');
  if (String(data.title || '').length > 200) errors.push('标题过长（>200）');
  if (String(data.description || '').length > 500) errors.push('摘要过长（>500）');
  const pub = new Date(String(data.pubDate || ''));
  if (!String(data.pubDate || '') || Number.isNaN(pub.getTime())) errors.push('发布时间无效');
  if (data.updatedDate && Number.isNaN(new Date(String(data.updatedDate)).getTime())) errors.push('更新时间无效');
  const image = String(data.image || '').trim();
  if (image && !/^(\/wp-content\/uploads\/|\/assets\/|https?:\/\/)/.test(image)) {
    errors.push('封面路径必须是 /wp-content/uploads/、/assets/ 或完整 URL');
  }
  if (!String(body || '').trim()) errors.push('正文不能为空');
  const badImages = new Set();
  for (const m of String(body || '').matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) {
    const url = m[1].trim().split(/\s+/)[0];
    if (!url || /^(https?:\/\/|\/wp-content\/|\/assets\/|data:|#)/.test(url)) continue;
    if (/\.(png|jpe?g|webp|gif|svg|avif|bmp)$/i.test(url)) badImages.add(url);
  }
  if (badImages.size) {
    errors.push(`正文含 ${badImages.size} 个未上传的本地图片（${[...badImages].slice(0, 3).join('、')}${badImages.size > 3 ? '…' : ''}）`);
  }
  return errors;
}

export function tagSlug(name) {
  return /^[\x00-\x7F]+$/.test(name)
    ? name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    : name;
}

/**
 * 文章实例
 * @param {object} cfg {
 *   articlesRepoDir: 仓库内文章目录（如 src/content/articles），用于发布路径
 *   tagsRepoFile: 仓库内 tags.ts 路径（可选）
 *   draftsDir: 本地草稿目录绝对路径
 *   github: createGithub 实例（发布时必需）
 *   repoArticlesDir: 本地仓库文章目录绝对路径（用于读线上文章正文，可选）
 *   fields: 项目字段表（fields.article），解析/写回按此翻译键名，不改项目文件
 * }
 */
export function createArticles(cfg) {
  const MODE = cfg.publishMode || 'github'; // local = 保存即写本地 md；github = 草稿→发布两步
  const REPO_ARTICLES = cfg.articlesRepoDir || 'src/content/articles';
  const TAGS_FILE = cfg.tagsRepoFile || 'src/data/tags.ts';
  const DRAFTS = path.resolve(cfg.draftsDir);
  const LOCAL_REPO = cfg.repoArticlesDir ? path.resolve(cfg.repoArticlesDir) : null;
  const FIELD_MAP = normalizeFieldMap(cfg.fields?.article || cfg.fields || null);
  const parse = (md) => parseArticle(md, cfg.fields?.article || cfg.fields || null);

  /** 前端拿到的是内部键名 md，落盘前换回项目原键名；原文件里前端不编辑的键保留 */
  function toSourceMd(slug, submittedMd) {
    if (!FIELD_MAP) return String(submittedMd || '');
    const safe = validateSlug(slug);
    let original = null;
    try {
      const draft = readDraft(safe);
      if (draft?.md) original = draft.md;
      else if (LOCAL_REPO) {
        const file = path.join(LOCAL_REPO, safe + '.md');
        if (fs.existsSync(file)) original = fs.readFileSync(file, 'utf8');
      }
    } catch { /* 读不到原文就按新文件处理 */ }
    return translateMd(submittedMd, FIELD_MAP, 'source', original);
  }
  function toEditorMd(sourceMd) {
    return translateMd(sourceMd, FIELD_MAP, 'editor');
  }

  // 列表缓存：概览与文章面板共用，避免 318 篇 md 每次请求重读重解析。
  // 签名只看文件名/大小/mtime，不读正文；本进程写文件时显式失效。
  let listCache = null;
  function invalidateList() { listCache = null; }
  function dirSignature(dir, ext) {
    let out = '';
    try {
      for (const name of fs.readdirSync(dir)) {
        if (!name.endsWith(ext)) continue;
        try {
          const st = fs.statSync(path.join(dir, name));
          out += `${name}:${st.size}:${Math.round(st.mtimeMs)};`;
        } catch { /* 文件刚好被删/改，忽略这一项 */ }
      }
    } catch { /* 目录不存在 */ }
    return out;
  }
  function listSignature() {
    const repo = LOCAL_REPO && fs.existsSync(LOCAL_REPO) ? LOCAL_REPO : '';
    return `${dirSignature(repo, '.md')}|${dirSignature(DRAFTS, '.json')}`;
  }

  // ---- 草稿 ----
  const draftPath = (slug) => path.join(DRAFTS, validateSlug(slug) + '.json');
  function listDrafts() {
    try {
      return fs.readdirSync(DRAFTS).filter((n) => n.endsWith('.json')).map((n) => {
        try { return JSON.parse(fs.readFileSync(path.join(DRAFTS, n), 'utf8')); }
        catch { return null; }
      }).filter((d) => d && d.slug).sort((a, b) => String(b.savedAt || '').localeCompare(String(a.savedAt || '')));
    } catch { return []; }
  }
  function readDraft(slug) {
    try { return JSON.parse(fs.readFileSync(draftPath(slug), 'utf8')); }
    catch { return null; }
  }
  function saveDraft(draft) {
    fs.mkdirSync(DRAFTS, { recursive: true });
    const dest = draftPath(draft.slug);
    const tmp = dest + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(draft, null, 2), 'utf8');
    fs.renameSync(tmp, dest);
    invalidateList();
  }
  function deleteDraft(slug) {
    try {
      fs.unlinkSync(draftPath(slug));
      invalidateList();
    } catch { /* 忽略 */ }
  }

  // ---- 线上文章（从本地 git 仓库的源码目录读，作为"已发布"版本） ----
  function list() {
    const sig = listSignature();
    if (listCache && listCache.sig === sig) return listCache.items;
    const drafts = listDrafts();
    const draftMap = new Map(drafts.map((d) => [d.slug, d]));
    const items = [];
    // 先列本地仓库文章
    if (LOCAL_REPO && fs.existsSync(LOCAL_REPO)) {
      for (const name of fs.readdirSync(LOCAL_REPO).filter((n) => n.endsWith('.md'))) {
        const slug = name.replace(/\.md$/, '');
        const d = draftMap.get(slug);
        try {
          const md = fs.readFileSync(path.join(LOCAL_REPO, name), 'utf8');
          const { data } = parse(md);
          items.push({
            slug,
            title: String(data.title || d?.title || slug),
            pubDate: String(data.pubDate || d?.pubDate || ''),
            category: String(data.category || ''),
            tags: Array.isArray(data.tags) ? data.tags : [],
            draft: data.draft === true,
            source: 'repo',
            hasDraft: Boolean(d),
            savedAt: d?.savedAt || '',
            publishedAt: d?.publishedAt || '',
          });
        } catch {
          items.push({ slug, title: slug, source: 'repo', error: '解析失败', hasDraft: Boolean(d) });
        }
        draftMap.delete(slug);
      }
    }
    // 剩余的草稿（线上没有对应文件）：草稿状态取 md 里的 draft 字段，
    // 否则「pubDate 未来 + draft:false」的预约草稿会被一律当成草稿，预约清单永远为空。
    for (const d of draftMap.values()) {
      let draftFlag = true;
      try { draftFlag = parse(d.md || '').data.draft === true; } catch { /* 解析失败按草稿处理 */ }
      const pubDate = String(d.pubDate || (() => { try { return parse(d.md || '').data.pubDate || ''; } catch { return ''; } })());
      items.push({
        slug: d.slug, title: d.title || d.slug, pubDate,
        category: d.category || '', tags: [], draft: draftFlag, source: 'draft',
        hasDraft: true, savedAt: d.savedAt || '', publishedAt: d.publishedAt || '',
      });
    }
    for (const item of items) item.scheduled = isScheduled(item);
    items.sort((a, b) => (a.pubDate < b.pubDate ? 1 : -1));
    listCache = { sig, items };
    return items;
  }

  /** 待发布清单：pubDate 在未来 + 非草稿，按时间升序 */
  function scheduled() {
    return list().filter((x) => x.scheduled).sort((a, b) => String(a.pubDate).localeCompare(String(b.pubDate)));
  }

  /** 读文章：优先草稿，否则读本地仓库已发布版本 */
  function read(slug) {
    const d = readDraft(slug);
    if (d) return { md: toEditorMd(d.md), source: 'draft', draft: d };
    if (LOCAL_REPO) {
      const file = path.join(LOCAL_REPO, validateSlug(slug) + '.md');
      if (fs.existsSync(file)) return { md: toEditorMd(fs.readFileSync(file, 'utf8')), source: 'repo', draft: null };
    }
    return null;
  }

  /** local 模式写盘：保存与定时到期共用，避免两套写文件逻辑 */
  function writeLocal(safeSlug, md) {
    if (!LOCAL_REPO) throw new Error('local 模式需要配置 repoArticlesDir（本地文章目录）');
    fs.mkdirSync(LOCAL_REPO, { recursive: true });
    const file = path.join(LOCAL_REPO, safeSlug + '.md');
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, md, 'utf8');
    fs.renameSync(tmp, file);
    invalidateList();
    return { ok: true, slug: safeSlug, mode: 'local', bytes: Buffer.byteLength(md, 'utf8') };
  }

  /** 明确存为草稿（local 模式也只写草稿 JSON，不直接写 md）；定时发布用这条 */
  function saveAsDraft(slug, md, sha) {
    const safeSlug = validateSlug(slug);
    const source = toSourceMd(slug, md);
    const { data, body } = parse(source);
    const errors = validateArticle(data, body);
    if (errors.length) throw new Error('校验失败：' + errors.join('；'));
    const previous = readDraft(safeSlug);
    const draft = {
      slug: safeSlug, md: source,
      title: String(data.title || ''),
      category: String(data.category || ''),
      pubDate: String(data.pubDate || ''),
      savedAt: new Date().toISOString(),
      publishedAt: previous?.publishedAt,
      publishedSha: typeof sha === 'string' && sha ? sha : previous?.publishedSha,
    };
    saveDraft(draft);
    return { ok: true, slug: safeSlug, mode: 'draft', draft };
  }

  /** 保存：local 模式直接写本地 md（pnpm dev 立刻生效）；github 模式存草稿 */
  function save(slug, md, sha, clearDraft = false) {
    const safeSlug = validateSlug(slug);
    const source = toSourceMd(slug, md);
    const { data, body } = parse(source);
    const errors = validateArticle(data, body);
    if (errors.length) throw new Error('校验失败：' + errors.join('；'));

    if (MODE === 'local') {
      const r = writeLocal(safeSlug, source);
      if (clearDraft) deleteDraft(safeSlug); // 本地发布后清掉旧草稿，避免重复预约
      return r;
    }
    const r = saveAsDraft(safeSlug, md, sha);
    return { ...r, mode: 'github' };
  }

  /** 历史回滚：不校验当前表单，直接把原文写回（回滚前服务端已存当前版快照） */
  function restore(slug, md) {
    const safeSlug = validateSlug(slug);
    const source = toSourceMd(safeSlug, md);
    if (MODE === 'local') return writeLocal(safeSlug, source);
    const previous = readDraft(safeSlug);
    let data = {};
    try { data = parse(source).data; } catch { /* 保留原草稿元信息 */ }
    saveDraft({
      slug: safeSlug, md: source, title: String(data.title || safeSlug),
      category: String(data.category || ''), pubDate: String(data.pubDate || ''),
      savedAt: new Date().toISOString(), publishedAt: previous?.publishedAt, publishedSha: previous?.publishedSha,
    });
    return { ok: true, slug: safeSlug, mode: 'github' };
  }

  /** 发布/更新：草稿 commit 到 GitHub；已有文章判断为更新 */
  async function publish(slug, overwrite) {
    if (MODE === 'local') throw new Error('本地模式保存即生效，无需发布。部署到线上时改 publishMode 为 github');
    if (!cfg.github) throw new Error('该项目未配置 github，无法发布');
    const safeSlug = validateSlug(slug);
    const draft = readDraft(safeSlug);
    if (!draft) throw new Error('草稿不存在，请先保存');
    const { data, body } = parse(draft.md);
    const errors = validateArticle(data, body);
    if (errors.length) throw new Error('校验失败：' + errors.join('；'));

    const repoPath = `${REPO_ARTICLES}/${safeSlug}.md`;
    const remote = await cfg.github.getTextFile(repoPath);
    // 内容与仓库一字不差就跳过提交
    if (remote && remote.content.replace(/\r\n/g, '\n').trim() === draft.md.replace(/\r\n/g, '\n').trim()) {
      saveDraft({ ...draft, publishedSha: remote.sha, publishedAt: draft.publishedAt || new Date().toISOString() });
      return { ok: true, url: `/${safeSlug}/`, sha: remote.sha, unchanged: true };
    }
    if (remote && !draft.publishedSha && !overwrite) {
      throw new Error('该 slug 已存在，确认覆盖请带 overwrite=true');
    }

    // 新标签合并成一次 commit
    let tagUpdate = null;
    try {
      const tagsFile = await cfg.github.getTextFile(TAGS_FILE);
      if (tagsFile) {
        const known = new Set([...tagsFile.content.matchAll(/\{ name: "([^"]+)", slug:/g)].map((x) => x[1]));
        const newTags = [...new Set(Array.isArray(data.tags) ? data.tags.map(String) : [])].filter((t) => !known.has(t));
        if (newTags.length) {
          const block = /(export const TAGS: Tag\[\] = \[)([\s\S]*?)(\n\];)/;
          const m = tagsFile.content.match(block);
          if (m) {
            const additions = newTags.map((t) => `  { name: ${JSON.stringify(t)}, slug: ${JSON.stringify(tagSlug(t))}, count: 0 },`);
            const next = tagsFile.content.replace(block, `${m[1]}${m[2]}\n${additions.join('\n')}${m[3]}`);
            tagUpdate = { path: TAGS_FILE, content: next, sha: tagsFile.sha };
          }
        }
      }
    } catch { /* tags.ts 读取失败不阻断发布 */ }

    const files = [{ path: repoPath, base64: Buffer.from(draft.md, 'utf8').toString('base64') }];
    if (tagUpdate) files.push({ path: tagUpdate.path, base64: Buffer.from(tagUpdate.content, 'utf8').toString('base64') });
    const committed = await cfg.github.commitFiles(files, `intence: ${draft.publishedAt ? '更新' : '发布'} ${String(data.title || safeSlug)}`);
    const fileSha = committed.shas[repoPath] || committed.sha;
    saveDraft({ ...draft, publishedAt: new Date().toISOString(), publishedSha: fileSha });
    return { ok: true, url: `/${safeSlug}/`, sha: fileSha, newTags: tagUpdate ? 1 : 0 };
  }

  /**
   * 到点发布：只处理已经到期的草稿（pubDate <= now，draft !== true）。
   * local 模式把草稿 md 写进项目目录并删草稿；github 模式走现有 publish 提交。
   * 不使用进程内定时器（重启会丢），由主机 cron 调接口。
   */
  async function publishDue() {
    const due = list().filter((x) => x.source === 'draft' && isDue(x));
    const results = [];
    for (const item of due) {
      try {
        const draft = readDraft(item.slug);
        if (!draft) continue;
        if (MODE === 'local') {
          writeLocal(item.slug, draft.md);
          deleteDraft(item.slug);
        } else {
          await publish(item.slug, Boolean(draft.publishedAt));
        }
        results.push({ slug: item.slug, ok: true });
      } catch (e) {
        results.push({ slug: item.slug, ok: false, error: e.message });
      }
    }
    return { checked: due.length, published: results.filter((x) => x.ok).length, results };
  }

  function remove(slug) {
    const safeSlug = validateSlug(slug);
    deleteDraft(safeSlug);
    if (LOCAL_REPO) {
      const file = path.join(LOCAL_REPO, safeSlug + '.md');
      if (fs.existsSync(file)) { fs.unlinkSync(file); invalidateList(); return 'repo'; }
    }
    return 'draft';
  }

  /** 轻量计数：只列目录，不读/解析正文；与 list() 一样按 slug 去重 */
  function count(drafts = listDrafts()) {
    const mdSlugs = new Set();
    if (LOCAL_REPO && fs.existsSync(LOCAL_REPO)) {
      try {
        for (const name of fs.readdirSync(LOCAL_REPO)) {
          if (name.endsWith('.md')) mdSlugs.add(name.slice(0, -3));
        }
      } catch { /* 目录读不到就只数草稿 */ }
    }
    return mdSlugs.size + drafts.filter((d) => d?.slug && !mdSlugs.has(d.slug)).length;
  }

  function describe() {
    const drafts = listDrafts();
    return {
      mode: MODE,
      draftsDir: DRAFTS, drafts: drafts.length,
      repoArticles: REPO_ARTICLES, localRepoDir: LOCAL_REPO,
      total: count(drafts),
    };
  }

  return { list, count, read, save, saveAsDraft, restore, publish, scheduled, publishDue, remove, describe, listDrafts, readDraft, saveDraft, deleteDraft };
}
