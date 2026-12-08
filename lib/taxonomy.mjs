/**
 * taxonomy.mjs —— 分类（类目树 + 标签）数据层。
 *
 * qingsong 的编辑源是 src/data/categories.json 的 TREE 与 tags.json 的 TAGS。
 * 项目配置 taxonomy.treePath / tagsPath 可改成任意点路径；空字符串表示根节点就是数组
 * （HouseScenery 的 product-categories.json 是数组，标签在 taxonomy.json#tags）。
 * 写回时以提交数据为准，但按 slug 从原节点补回未知键（image / featured 等），保留外层结构。
 *
 * 同时向 /api/taxonomy 提供文章编辑器点选用的扁平结构（沿用 data/categories.json 的格式）。
 */

import fs from 'node:fs';
import path from 'node:path';
import { literalBounds, readLiteral, readText, replaceLiteral, writeTextAtomic } from './tsdata.mjs';

// order / label / products 供联盟类目标签页写入（与 susilky 的词条格式对齐），
// 本站前台只读 name/slug/description/order，多出来的字段不会破坏构建。
const CAT_KEYS = ['slug', 'name', 'label', 'order', 'products', 'legacyPath', 'legacyAliases', 'description', 'aliases', 'children'];
const TAG_KEYS = ['name', 'slug', 'label', 'order', 'products', 'count'];

const isJson = (file) => String(file || '').toLowerCase().endsWith('.json');
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { throw new Error(`读取 JSON 数据失败 ${path.basename(file)}：${e.message}`); }
}
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeTextAtomic(file, JSON.stringify(value, null, 2) + '\n');
}

/** 点路径读写：p 为空表示整个 JSON 就是目标值（根节点即数组） */
function getPath(obj, p, fallback) {
  if (p === undefined || p === null) return obj?.[fallback] ?? [];
  if (p === '') return obj ?? [];
  return String(p).split('.').reduce((cur, key) => (cur == null ? undefined : cur[key]), obj) ?? [];
}
function setPath(obj, p, fallback, value) {
  if (p === undefined || p === null) return { ...(obj || {}), [fallback]: value };
  if (p === '') return value;
  const keys = String(p).split('.').filter(Boolean);
  if (!keys.length) return value;
  let cur = obj && typeof obj === 'object' ? obj : {};
  for (let i = 0; i < keys.length - 1; i++) {
    if (!cur[keys[i]] || typeof cur[keys[i]] !== 'object') cur[keys[i]] = {};
    cur = cur[keys[i]];
  }
  cur[keys[keys.length - 1]] = value;
  return cur;
}

/**
 * 以提交节点为准，按 slug 找回原节点，补回字段表之外的键（HouseScenery 的 image / featured 等）。
 * 不认识的新键也保留，避免编辑一次就把项目特有字段抹掉。
 */
function cleanCategory(node, original) {
  const base = (original || {}).slug === node.slug ? original : {};
  const out = {};
  // 只补回字段表之外的项目键；字段表内的键被前端清空时就该删掉，不能被补回来。
  for (const k of Object.keys(base)) if (!CAT_KEYS.includes(k)) out[k] = base[k];
  for (const k of CAT_KEYS) {
    if (!(k in node) || k === 'children') continue;
    const v = node[k];
    if (v === undefined || v === null || v === '') continue;
    if ((k === 'aliases' || k === 'legacyAliases') && (!Array.isArray(v) || !v.length)) continue;
    out[k] = v;
  }
  if (Array.isArray(node.children)) {
    const originals = Array.isArray(base.children) ? base.children : [];
    const children = node.children.map((c) => cleanCategory(c, originals.find((o) => o.slug === c.slug)));
    if (children.length) out.children = children;
  }
  return out;
}

/** 标签同理：补回 name/slug/count 之外的项目字段；项目没有 count 就不凭空加 */
function cleanTag(tag, original) {
  const base = (original || {}).slug === tag.slug ? original : {};
  const out = {};
  for (const k of Object.keys(base)) if (!TAG_KEYS.includes(k)) out[k] = base[k];
  out.name = String(tag.name || '').trim();
  out.slug = String(tag.slug || '').trim();
  if (Number.isInteger(tag.count) && tag.count >= 0) out.count = tag.count;
  for (const k of ['label', 'description', 'parent']) {
    if (tag[k] !== undefined && tag[k] !== null && String(tag[k]).trim()) out[k] = String(tag[k]).trim();
  }
  if (tag.order !== undefined && tag.order !== '' && Number.isFinite(Number(tag.order))) out.order = Number(tag.order);
  if (Array.isArray(tag.products)) out.products = tag.products.map((x) => String(x)).filter(Boolean);
  return out;
}

/** 树 → 扁平列表（文章编辑器点选用；保持 data/categories.json 的字段格式） */
export function flattenTree(tree, parentPath = [], out = []) {
  for (const node of tree) {
    const item = {
      name: node.name,
      slug: node.slug,
      path: [...parentPath, node.name],
      aliases: node.aliases || [],
    };
    out.push(item);
    flattenTree(node.children || [], item.path, out);
  }
  return out;
}

function validate(tree, tags) {
  if (!Array.isArray(tree)) throw new Error('类目数据必须是数组');
  if (!Array.isArray(tags)) throw new Error('标签数据必须是数组');
  const keys = new Map();
  const slugs = new Set();
  function walk(nodes, trail) {
    for (const n of nodes) {
      const where = [...trail, n.name || n.slug || '(未命名)'].join(' › ');
      if (!String(n.slug || '').trim()) throw new Error(`类目 slug 不能为空：${where}`);
      if (!String(n.name || '').trim()) throw new Error(`类目名称不能为空：${where}`);
      if (slugs.has(n.slug)) throw new Error(`类目 slug 重复：${n.slug}`);
      slugs.add(n.slug);
      for (const key of [n.slug, n.name, ...(Array.isArray(n.aliases) ? n.aliases : [])]) {
        const hit = keys.get(key);
        if (hit && hit !== n.slug) throw new Error(`类目标识重复："${key}" 同时指向 ${hit} 与 ${n.slug}`);
        keys.set(key, n.slug);
      }
      if (n.children) walk(n.children, [...trail, n.name]);
    }
  }
  walk(tree, []);
  const tagNames = new Set();
  const tagSlugs = new Set();
  for (const tag of tags) {
    if (!String(tag.name || '').trim()) throw new Error('标签名称不能为空');
    if (!String(tag.slug || '').trim()) throw new Error(`标签 slug 不能为空：${tag.name}`);
    if (tagNames.has(tag.name)) throw new Error(`标签名称重复：${tag.name}`);
    if (tagSlugs.has(tag.slug)) throw new Error(`标签 slug 重复：${tag.slug}`);
    tagNames.add(tag.name);
    tagSlugs.add(tag.slug);
    if (tag.count !== undefined && (!Number.isInteger(tag.count) || tag.count < 0)) throw new Error(`标签 ${tag.name} 的 count 必须是非负整数`);
  }
}

/** 按 qingsong 原来的单行格式重生成 TAGS 数组，保持 articles.mjs 里的新标签正则可用 */
function replaceTagArray(text, tags) {
  const [start, end] = literalBounds(text, 'TAGS');
  const rows = tags.map((t) => `  { name: ${JSON.stringify(t.name)}, slug: ${JSON.stringify(t.slug)}${t.count === undefined ? '' : `, count: ${t.count}`} }`);
  return text.slice(0, start) + `[\n${rows.join(',\n')},\n]` + text.slice(end);
}

export function createTaxonomy({ categoriesFile, tagsFile, taxonomyFile, treePath, tagsPath }) {
  if (!categoriesFile || !tagsFile) throw new Error('分类数据层需要 categoriesFile 与 tagsFile');
  const catFile = path.resolve(categoriesFile);
  const tagFile = path.resolve(tagsFile);

  function read() {
    const tree = isJson(catFile)
      ? getPath(readJson(catFile), treePath, 'TREE')
      : readLiteral(readText(catFile), 'TREE');
    const tags = isJson(tagFile)
      ? getPath(readJson(tagFile), tagsPath, 'TAGS')
      : readLiteral(readText(tagFile), 'TAGS');
    return { tree, tags, files: { categories: catFile, tags: tagFile } };
  }

  /** 文章编辑器点选用：扁平类目 + 标签名数组 */
  function picker() {
    const { tree, tags } = read();
    return { categories: flattenTree(tree), tags: tags.map((t) => t.name) };
  }

  function write(data) {
    const existing = read();
    const originals = new Map(existing.tree.map((n) => [n.slug, n]));
    const originalTags = new Map(existing.tags.map((t) => [t.slug, t]));
    const tree = (data.tree || []).map((n) => cleanCategory(n, originals.get(n.slug)));
    const tags = (data.tags || []).map((t) => cleanTag(t, originalTags.get(t.slug)));
    validate(tree, tags);

    if (isJson(catFile)) writeJson(catFile, setPath(readJson(catFile), treePath, 'TREE', tree));
    else writeTextAtomic(catFile, replaceLiteral(readText(catFile), 'TREE', tree));
    if (isJson(tagFile)) writeJson(tagFile, setPath(readJson(tagFile), tagsPath, 'TAGS', tags));
    else writeTextAtomic(tagFile, replaceTagArray(readText(tagFile), tags));

    // 点选控件读的 JSON 副本也同步，避免两处数据打架。
    if (taxonomyFile) {
      const copy = path.resolve(taxonomyFile);
      fs.mkdirSync(path.dirname(copy), { recursive: true });
      writeTextAtomic(copy, JSON.stringify({ categories: flattenTree(tree), tags: tags.map((t) => t.name) }, null, 2) + '\n');
    }
    return { categories: flattenTree(tree).length, tags: tags.length };
  }

  return { read, picker, write, validate, files: { categories: catFile, tags: tagFile } };
}
