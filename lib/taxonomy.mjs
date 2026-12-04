/**
 * taxonomy.mjs —— 分类（类目树 + 标签）数据层。
 *
 * qingsong 的编辑源是 src/data/categories.ts（TREE）和 src/data/tags.ts（TAGS）。
 * 这里只改数据字面量，文件里的 interface / flatten / BY_KEY 等样板保持不动：
 * path 与 parent 由 qingsong 的 flatten 派生，不在后台编辑。
 *
 * 同时向 /api/taxonomy 提供文章编辑器点选用的扁平结构（沿用 data/categories.json 的格式）。
 */

import fs from 'node:fs';
import path from 'node:path';
import { literalBounds, readLiteral, readText, replaceLiteral, writeTextAtomic } from './tsdata.mjs';

const CAT_KEYS = ['slug', 'name', 'legacyPath', 'legacyAliases', 'description', 'aliases', 'children'];

const isJson = (file) => String(file || '').toLowerCase().endsWith('.json');
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { throw new Error(`读取 JSON 数据失败 ${path.basename(file)}：${e.message}`); }
}
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeTextAtomic(file, JSON.stringify(value, null, 2) + '\n');
}

function cleanCategory(node) {
  const out = {};
  for (const k of CAT_KEYS) {
    if (!(k in node)) continue;
    if (k === 'children') continue;
    const v = node[k];
    if (v === undefined || v === null || v === '') continue;
    if ((k === 'aliases' || k === 'legacyAliases') && (!Array.isArray(v) || !v.length)) continue;
    out[k] = v;
  }
  if (Array.isArray(node.children)) {
    const children = node.children.map(cleanCategory);
    if (children.length) out.children = children;
  }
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
    if (!Number.isInteger(tag.count) || tag.count < 0) throw new Error(`标签 ${tag.name} 的 count 必须是非负整数`);
  }
}

/** 按 qingsong 原来的单行格式重生成 TAGS 数组，保持 articles.mjs 里的新标签正则可用 */
function replaceTagArray(text, tags) {
  const [start, end] = literalBounds(text, 'TAGS');
  const rows = tags.map((t) => `  { name: ${JSON.stringify(t.name)}, slug: ${JSON.stringify(t.slug)}, count: ${t.count} }`);
  return text.slice(0, start) + `[\n${rows.join(',\n')},\n]` + text.slice(end);
}

export function createTaxonomy({ categoriesFile, tagsFile, taxonomyFile }) {
  if (!categoriesFile || !tagsFile) throw new Error('分类数据层需要 categoriesFile 与 tagsFile');
  const catFile = path.resolve(categoriesFile);
  const tagFile = path.resolve(tagsFile);

  function read() {
    const tree = isJson(catFile)
      ? (readJson(catFile).TREE || [])
      : readLiteral(readText(catFile), 'TREE');
    const tags = isJson(tagFile)
      ? (readJson(tagFile).TAGS || [])
      : readLiteral(readText(tagFile), 'TAGS');
    return { tree, tags, files: { categories: catFile, tags: tagFile } };
  }

  /** 文章编辑器点选用：扁平类目 + 标签名数组 */
  function picker() {
    const { tree, tags } = read();
    return { categories: flattenTree(tree), tags: tags.map((t) => t.name) };
  }

  function write(data) {
    const tree = (data.tree || []).map(cleanCategory);
    const tags = (data.tags || []).map((t) => ({
      name: String(t.name || '').trim(),
      slug: String(t.slug || '').trim(),
      count: Number.isInteger(t.count) && t.count >= 0 ? t.count : 0,
    }));
    validate(tree, tags);

    if (isJson(catFile)) writeJson(catFile, { ...readJson(catFile), TREE: tree });
    else writeTextAtomic(catFile, replaceLiteral(readText(catFile), 'TREE', tree));
    if (isJson(tagFile)) writeJson(tagFile, { ...readJson(tagFile), TAGS: tags });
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
