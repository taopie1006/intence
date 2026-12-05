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

const SITE_KEYS = ['name', 'author', 'tagline', 'description', 'url', 'logo', 'favicon', 'analyticsCode'];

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

export function createAppearance({ siteFile, promosFile }) {
  if (!siteFile) throw new Error('外观数据层需要 siteFile');
  const site = path.resolve(siteFile);
  const promos = promosFile ? path.resolve(promosFile) : null;

  function read() {
    if (isJson(site)) {
      const data = readJson(site);
      return {
        site: data.SITE || {}, nav: data.NAV || [],
        columns: data.FOOTER_COLUMNS || [], socials: data.SOCIALS || [],
        files: { site },
      };
    }
    const text = readText(site);
    return {
      site: readLiteral(text, 'SITE'),
      nav: readLiteral(text, 'NAV'),
      columns: readLiteral(text, 'FOOTER_COLUMNS'),
      socials: readLiteral(text, 'SOCIALS'),
      files: { site },
    };
  }

  function writeSection(section, value) {
    let sectionValue;
    if (section === 'site') {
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

    if (isJson(site)) {
      const data = readJson(site);
      const key = { site: 'SITE', nav: 'NAV', columns: 'FOOTER_COLUMNS', socials: 'SOCIALS' }[section];
      const valueToWrite = section === 'site' ? { ...(data.SITE || {}), ...sectionValue } : sectionValue;
      writeJson(site, { ...data, [key]: valueToWrite });
      return { section };
    }

    const text = readText(site);
    let next;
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
      ? (readJson(file)[def.varName] ?? (def.kind === 'list' ? [] : {}))
      : readLiteral(readText(file), def.varName);
    return { ...def, file, value };
  }
  function writeBlock(def, value) {
    const file = blockFile(def.file);
    const nextValue = def.kind === 'list'
      ? (Array.isArray(value) ? value.map((x) => coerceFields(def.fields, x)) : [])
      : coerceFields(def.fields, value);
    if (isJson(file)) {
      writeJson(file, { ...readJson(file), [def.varName]: nextValue });
    } else {
      writeTextAtomic(file, replaceLiteral(readText(file), def.varName, nextValue));
    }
    return { slug: def.slug, count: def.kind === 'list' ? nextValue.length : 1 };
  }

  return { read, writeSection, readBlock, writeBlock, files: { site, promos } };
}
