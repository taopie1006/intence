/**
 * appearance.mjs —— 外观数据层：页头导航、页脚、区块（促销位）。
 *
 * qingsong 的编辑源是 src/data/site.ts（SITE / NAV / FOOTER_COLUMNS / SOCIALS）
 * 和 src/data/promos.ts（sidebarBlocks / dealsBannerData）。
 * 只替换数据字面量，interface / 导出函数 / 注释保持不动。
 * 「友情链接 FRIEND_LINKS」属于首页，不在信息架构的页脚项里，这里不碰。
 */

import fs from 'node:fs';
import path from 'node:path';
import { readLiteral, readText, replaceLiteral, updateObjectFields, writeTextAtomic } from './tsdata.mjs';

const isJson = (file) => String(file || '').toLowerCase().endsWith('.json');
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { throw new Error(`读取 JSON 数据失败 ${path.basename(file)}：${e.message}`); }
}
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeTextAtomic(file, JSON.stringify(value, null, 2) + '\n');
}

const SITE_KEYS = ['name', 'author', 'tagline', 'description', 'url', 'logo', 'favicon', 'themeColor', 'themeFont'];
/** 主题字段默认落点：没在 appearance.map.theme 里单独配路径的项目，统一存 site.json 的 theme */
const THEME_PATH = 'theme';
/** 外观 → 样式：8 个语义色，对应后台与两个前台的设计令牌 */
const THEME_COLOR_KEYS = ['primary', 'background', 'text', 'textSecondary', 'heading', 'link', 'onPrimary', 'border'];

/** 主题色只放行常见 CSS 颜色写法；字体栈只放行字母数字、空格、逗号、引号、括号、连字符与横线 */
const SAFE_COLOR = /^(#[0-9a-fA-F]{3,8}|[A-Za-z]{3,20}|(?:rgb|rgba|hsl|hsla|oklch|oklab)\([\d\s.,%a-zA-Z/-]+\))$/;
const SAFE_FONT = /^[\w\s,'"()-]{1,200}$/;
/** Google Fonts CSS2 的 family 查询值：允许 + : ; @ , . _ - 和数字字母，不放行空格/引号/尖括号 */
const SAFE_GOOGLE_FONT = /^[A-Za-z0-9+&;:@,._-]{1,160}$/;
export function cleanThemeColor(v) {
  const s = String(v ?? '').trim();
  return !s || SAFE_COLOR.test(s) ? s : '';
}
export function cleanThemeFont(v) {
  const s = String(v ?? '').trim();
  return !s || SAFE_FONT.test(s) ? s : '';
}
export function cleanGoogleFont(v) {
  const s = String(v ?? '').trim();
  return !s || SAFE_GOOGLE_FONT.test(s) ? s : '';
}
/** 把任意来源的 theme 对象收敛成固定结构；旧 theme.color / theme.font 作为兼容回退 */
export function normalizeTheme(raw, legacySite = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const srcColors = src.colors && typeof src.colors === 'object' ? src.colors : {};
  const colors = {};
  for (const key of THEME_COLOR_KEYS) colors[key] = cleanThemeColor(srcColors[key]);
  let fontBody = cleanThemeFont(src.fontBody || src.font);
  const fontHeading = cleanThemeFont(src.fontHeading);
  if (!colors.primary) colors.primary = cleanThemeColor(src.color || legacySite?.themeColor);
  if (!fontBody) fontBody = cleanThemeFont(legacySite?.themeFont);
  return {
    color: colors.primary,
    font: fontBody,
    colors,
    fontBody,
    fontHeading,
    googleFont: cleanGoogleFont(src.googleFont),
  };
}
function validateThemeSection(v) {
  for (const [key, value] of Object.entries(v?.colors || {})) {
    if (THEME_COLOR_KEYS.includes(key) && value && !SAFE_COLOR.test(String(value).trim())) {
      throw new Error(`颜色格式不合法（${key}）：可用 #hex / rgb() / hsl() / oklch() / 颜色名`);
    }
  }
  for (const key of ['fontBody', 'fontHeading']) {
    const value = String(v?.[key] ?? '').trim();
    if (value && !SAFE_FONT.test(value)) throw new Error(`字体格式不合法（${key}）：用字体名和逗号分隔的字体栈`);
  }
  if (String(v?.googleFont ?? '').trim() && !SAFE_GOOGLE_FONT.test(String(v.googleFont).trim())) {
    throw new Error('Google 字体格式不合法：只允许字体名、+ : ; @ , . _ - 和数字字母');
  }
}
function validateTheme(v) {
  const c = String(v?.themeColor ?? '').trim();
  if (c && !SAFE_COLOR.test(c)) throw new Error('主题色格式不合法（可用 #hex / rgb() / hsl() / oklch() / 颜色名）');
  const f = String(v?.themeFont ?? '').trim();
  if (f && !SAFE_FONT.test(f)) throw new Error('字体格式不合法（用字体名和逗号分隔的字体栈）');
}

/** 项目配置 map 的路径读写：支持 logo.src / menus.primary 这类点路径 */
function getPath(obj, p) {
  if (!p) return undefined;
  return String(p).split('.').reduce((cur, key) => (cur == null ? undefined : cur[key]), obj);
}
function setPath(obj, p, value) {
  const keys = String(p || '').split('.').filter(Boolean);
  if (!keys.length) return obj;
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (!cur[keys[i]] || typeof cur[keys[i]] !== 'object') cur[keys[i]] = {};
    cur = cur[keys[i]];
  }
  cur[keys[keys.length - 1]] = value;
  return obj;
}

/** 社交账号：项目里只存用户名，后台按平台模板拼成完整 URL（模板只放内置通用平台） */
const SOCIAL_URLS = {
  youtube: 'https://youtube.com/@', instagram: 'https://instagram.com/', tiktok: 'https://tiktok.com/@',
  pinterest: 'https://pinterest.com/', facebook: 'https://facebook.com/', twitter: 'https://x.com/',
  linkedin: 'https://linkedin.com/in/', reddit: 'https://reddit.com/user/',
};
const SOCIAL_LABELS = {
  youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', pinterest: 'Pinterest',
  facebook: 'Facebook', twitter: 'X (Twitter)', linkedin: 'LinkedIn', reddit: 'Reddit',
};
function socialKey(s, knownKeys) {
  const label = String(s?.label || '').trim().toLowerCase();
  for (const [key, name] of Object.entries(SOCIAL_LABELS)) {
    if (label === key || label === name.toLowerCase()) return key;
  }
  const href = String(s?.href || '').trim();
  for (const [key, base] of Object.entries(SOCIAL_URLS)) if (href.toLowerCase().startsWith(base)) return key;
  return knownKeys.find((k) => k.toLowerCase() === label) || label.replace(/[^a-z0-9]/g, '') || '';
}
function handleFromSocial(s) {
  const raw = String(s?.href || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      return decodeURIComponent(u.pathname.replace(/\/+$/, '').split('/').pop() || '').replace(/^@/, '');
    } catch { /* 落到裸用户名 */ }
  }
  return raw.replace(/^@/, '').replace(/\/+$/, '');
}
function readMappedSocials(obj) {
  const out = [];
  for (const [key, label] of Object.entries(SOCIAL_LABELS)) {
    const handle = String(obj?.[key] ?? '').replace(/^@/, '').trim();
    if (handle) out.push({ label, href: `${SOCIAL_URLS[key]}${handle}`, icon: key === 'twitter' ? 'x' : key, size: 22, type: 'img' });
  }
  return out;
}
function writeMappedSocials(original, list) {
  const out = { ...(original || {}) };
  const incoming = new Map();
  for (const s of list || []) {
    const key = socialKey(s, Object.keys(out));
    if (key) incoming.set(key, handleFromSocial(s));
  }
  for (const key of Object.keys(out)) if (!incoming.has(key)) out[key] = '';
  for (const [key, handle] of incoming) out[key] = handle;
  return out;
}
function readMappedLinks(nodes, linkKey) {
  return (Array.isArray(nodes) ? nodes : []).map((n) => {
    const row = { label: String(n.label || ''), href: String(n[linkKey] || '') };
    if (n.hot) row.hot = true;
    if (Array.isArray(n.children) && n.children.length) row.children = readMappedLinks(n.children, linkKey);
    return row;
  });
}
/** 写回时以原文件为底：只覆盖 label / 链接键，expanded 等未编辑字段原样保留 */
function writeMappedLinks(original, list, linkKey) {
  const src = Array.isArray(original) ? original : [];
  return (Array.isArray(list) ? list : []).map((n, i) => {
    const row = { ...(src[i] || {}), label: String(n.label || ''), [linkKey]: String(n.href || '') };
    if (n.hot) row.hot = true; else delete row.hot;
    if (Array.isArray(n.children)) row.children = writeMappedLinks(src[i]?.children, n.children, linkKey);
    return row;
  });
}
function readMappedColumns(nodes, linkKey) {
  return (Array.isArray(nodes) ? nodes : []).map((c) => ({
    title: String(c.title || ''), links: readMappedLinks(c.links, linkKey),
  }));
}
function writeMappedColumns(original, list, linkKey) {
  const src = Array.isArray(original) ? original : [];
  return (Array.isArray(list) ? list : []).map((c, i) => ({
    ...(src[i] || {}), title: String(c.title || ''), links: writeMappedLinks(src[i]?.links, c.links, linkKey),
  }));
}

function cleanLink(n) {
  const out = { label: String(n.label || ''), href: String(n.href || '') };
  if (n.hot) out.hot = true;
  if (Array.isArray(n.children) && n.children.length) out.children = n.children.map(cleanLink);
  return out;
}
function validateLinks(nodes, label) {
  if (!Array.isArray(nodes)) throw new Error(`${label} 必须是数组`);
  for (const n of nodes) {
    if (!n.label || !n.href) throw new Error(`${label} 的 label 与 href 都不能为空：${n.label || n.href || '(空)'}`);
    if (n.children) validateLinks(n.children, label);
  }
}
function cleanSocial(s) {
  const out = { label: String(s.label || ''), href: String(s.href || '') };
  if (s.icon) out.icon = String(s.icon);
  out.size = Number(s.size) || 22;
  out.type = s.type === 'rss' ? 'rss' : 'img';
  return out;
}
/** 按清单里的字段定义强制类型，避免后台把 boolean 写成字符串 */
function coerceFields(defs, raw) {
  const out = {};
  for (const def of defs || []) {
    const v = raw?.[def.key];
    if (def.type === 'checkbox') out[def.key] = Boolean(v);
    else if (def.type === 'number') out[def.key] = Number(v) || 0;
    else out[def.key] = String(v ?? '');
  }
  return out;
}

export function createAppearance({ siteFile, promosFile, map = null, linkKey = 'href' }) {
  if (!siteFile) throw new Error('外观数据层需要 siteFile');
  const site = path.resolve(siteFile);
  const promos = promosFile ? path.resolve(promosFile) : null;
  const MAP = map && Object.keys(map).length ? map : null;
  const LINK_KEY = String(linkKey || MAP?.linkKey || 'href');

  function themeFromJson(data, siteObj) {
    return normalizeTheme(getPath(data, MAP?.theme || THEME_PATH), siteObj);
  }
  function themeFromText(text, siteObj) {
    try { return normalizeTheme(readLiteral(text, 'THEME'), siteObj); }
    catch { return normalizeTheme({}, siteObj); }
  }

  function read() {
    if (isJson(site)) {
      const data = readJson(site);
      if (MAP) {
        const siteObj = Object.fromEntries(SITE_KEYS.filter((k) => MAP[k])
          .map((k) => [k, String(getPath(data, MAP[k]) ?? '')]));
        return {
          site: siteObj,
          theme: themeFromJson(data, siteObj),
          nav: readMappedLinks(getPath(data, MAP.nav), LINK_KEY),
          columns: readMappedColumns(getPath(data, MAP.footer), LINK_KEY),
          socials: readMappedSocials(getPath(data, MAP.social)),
          files: { site },
        };
      }
      return {
        site: data.SITE || {}, theme: themeFromJson(data, data.SITE || {}), nav: data.NAV || [],
        columns: data.FOOTER_COLUMNS || [], socials: data.SOCIALS || [],
        files: { site },
      };
    }
    const text = readText(site);
    const siteObj = readLiteral(text, 'SITE');
    return {
      site: siteObj, theme: themeFromText(text, siteObj), nav: readLiteral(text, 'NAV'),
      columns: readLiteral(text, 'FOOTER_COLUMNS'),
      socials: readLiteral(text, 'SOCIALS'),
      files: { site },
    };
  }

  function writeSection(section, value) {
    let sectionValue;
    let themeNext;
    if (section === 'theme') {
      validateThemeSection(value);
      themeNext = normalizeTheme(value);
      sectionValue = themeNext;
    } else if (section === 'site') {
      validateTheme(value);
      sectionValue = {};
      for (const key of SITE_KEYS) if (key in value) sectionValue[key] = String(value[key] ?? '');
      if (!sectionValue.name) throw new Error('站名不能为空');
    } else if (section === 'nav') {
      sectionValue = (value || []).map(cleanLink);
      validateLinks(sectionValue, '页头导航');
    } else if (section === 'columns') {
      sectionValue = (value || []).map((c) => ({
        title: String(c.title || ''), links: (c.links || []).map(cleanLink),
      }));
      validateLinks(sectionValue.flatMap((c) => c.links), '页脚链接');
    } else if (section === 'socials') {
      sectionValue = (value || []).map(cleanSocial);
      for (const s of sectionValue) if (!s.label || !s.href) throw new Error('社交按钮的 label 与 href 都不能为空');
    } else throw new Error(`未知外观分区：${section}`);

    const themePath = MAP?.theme || THEME_PATH;
    if (isJson(site)) {
      const data = readJson(site);
      if (section === 'theme') {
        setPath(data, themePath, { ...(getPath(data, themePath) || {}), ...themeNext });
        writeJson(site, data);
        return { section };
      }
      if (MAP) {
        const next = { ...data };
        if (section === 'site') {
          if (!String(value.name ?? '').trim()) throw new Error('站名不能为空');
          for (const key of SITE_KEYS) {
            const target = MAP[key];
            if (target && key in value) setPath(next, target, String(value[key] ?? ''));
          }
        } else if (section === 'nav') {
          if (!MAP.nav) throw new Error('项目未配置 appearance.map.nav');
          validateLinks(sectionValue, '页头导航');
          setPath(next, MAP.nav, writeMappedLinks(getPath(data, MAP.nav), value, LINK_KEY));
        } else if (section === 'columns') {
          if (!MAP.footer) throw new Error('项目未配置 appearance.map.footer');
          validateLinks(sectionValue.flatMap((c) => c.links), '页脚链接');
          setPath(next, MAP.footer, writeMappedColumns(getPath(data, MAP.footer), value, LINK_KEY));
        } else {
          if (!MAP.social) throw new Error('项目未配置 appearance.map.social');
          setPath(next, MAP.social, writeMappedSocials(getPath(data, MAP.social), value));
        }
        writeJson(site, next);
        return { section };
      }
      const key = { site: 'SITE', nav: 'NAV', columns: 'FOOTER_COLUMNS', socials: 'SOCIALS' }[section];
      const valueToWrite = section === 'site' ? { ...(data.SITE || {}), ...sectionValue } : sectionValue;
      writeJson(site, { ...data, [key]: valueToWrite });
      return { section };
    }

    const text = readText(site);
    let next;
    if (section === 'theme') {
      try { next = replaceLiteral(text, 'THEME', themeNext); }
      catch { next = `${text.trimEnd()}\n\nexport const THEME = ${JSON.stringify(themeNext, null, 2)};\n`; }
      writeTextAtomic(site, next);
      return { section };
    }
    if (section === 'site') next = updateObjectFields(text, 'SITE', sectionValue);
    else if (section === 'nav') next = replaceLiteral(text, 'NAV', sectionValue);
    else if (section === 'columns') next = replaceLiteral(text, 'FOOTER_COLUMNS', sectionValue);
    else next = replaceLiteral(text, 'SOCIALS', sectionValue);
    writeTextAtomic(site, next);
    return { section };
  }

  function blockFile(file) {
    if (!file) throw new Error('该项目未配置区块文件');
    return path.isAbsolute(file) ? file : path.resolve(file);
  }
  function readBlock(def) {
    const file = blockFile(def.file);
    const value = isJson(file)
      ? (getPath(readJson(file), def.varName) ?? (def.kind === 'list' ? [] : {}))
      : readLiteral(readText(file), def.varName);
    return { ...def, file, value };
  }
  function writeBlock(def, value) {
    const file = blockFile(def.file);
    const nextValue = def.kind === 'list'
      ? (Array.isArray(value) ? value.map((x) => coerceFields(def.fields, x)) : [])
      : coerceFields(def.fields, value);
    if (isJson(file)) {
      const data = readJson(file);
      setPath(data, def.varName, nextValue);
      writeJson(file, data);
    } else {
      writeTextAtomic(file, replaceLiteral(readText(file), def.varName, nextValue));
    }
    return { slug: def.slug, count: def.kind === 'list' ? nextValue.length : 1 };
  }

  return { read, writeSection, readBlock, writeBlock, files: { site, promos } };
}
