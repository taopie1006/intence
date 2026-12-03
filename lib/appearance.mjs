/**
 * appearance.mjs —— 外观数据层：页头导航、页脚、区块（促销位）。
 *
 * qingsong 的编辑源是 src/data/site.ts（SITE / NAV / FOOTER_COLUMNS / SOCIALS）
 * 和 src/data/promos.ts（sidebarBlocks / dealsBannerData）。
 * 只替换数据字面量，interface / 导出函数 / 注释保持不动。
 * 「友情链接 FRIEND_LINKS」属于首页，不在信息架构的页脚项里，这里不碰。
 */

import path from 'node:path';
import { readLiteral, readText, replaceLiteral, updateObjectFields, writeTextAtomic } from './tsdata.mjs';

const SITE_KEYS = ['name', 'author', 'tagline', 'description', 'url', 'logo', 'favicon'];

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
    const text = readText(site);
    let next;
    if (section === 'site') {
      const values = {};
      for (const key of SITE_KEYS) if (key in value) values[key] = String(value[key] ?? '');
      if (!values.name) throw new Error('站名不能为空');
      next = updateObjectFields(text, 'SITE', values);
    } else if (section === 'nav') {
      const nav = (value || []).map(cleanLink);
      validateLinks(nav, '页头导航');
      next = replaceLiteral(text, 'NAV', nav);
    } else if (section === 'columns') {
      const columns = (value || []).map((c) => ({
        title: String(c.title || ''), links: (c.links || []).map(cleanLink),
      }));
      validateLinks(columns.flatMap((c) => c.links), '页脚链接');
      next = replaceLiteral(text, 'FOOTER_COLUMNS', columns);
    } else if (section === 'socials') {
      const socials = (value || []).map(cleanSocial);
      for (const s of socials) if (!s.label || !s.href) throw new Error('社交按钮的 label 与 href 都不能为空');
      next = replaceLiteral(text, 'SOCIALS', socials);
    } else throw new Error(`未知外观分区：${section}`);
    writeTextAtomic(site, next);
    return { section };
  }

  function blockFile(file) {
    if (!file) throw new Error('该项目未配置区块文件');
    return path.isAbsolute(file) ? file : path.resolve(file);
  }
  function readBlock(def) {
    const file = blockFile(def.file);
    return { ...def, file, value: readLiteral(readText(file), def.varName) };
  }
  function writeBlock(def, value) {
    const file = blockFile(def.file);
    const nextValue = def.kind === 'list'
      ? (Array.isArray(value) ? value.map((x) => coerceFields(def.fields, x)) : [])
      : coerceFields(def.fields, value);
    const next = replaceLiteral(readText(file), def.varName, nextValue);
    writeTextAtomic(file, next);
    return { slug: def.slug, count: def.kind === 'list' ? nextValue.length : 1 };
  }

  return { read, writeSection, readBlock, writeBlock, files: { site, promos } };
}
