/**
 * contenttypes.mjs —— 用户自定义内容类型（CPT 式）的注册表 + 记录读写。
 *
 * 模型：
 * - 类型由用户在后台「内容类型」里自己建（字段、唯一键都自己定），代码里不预设任何站点类型。
 * - 类型可以绑定存储（storage），让同一个类型去管站点已有的数据文件：
 *     json  单 JSON 文件（{ DEALS: [...] } 或纯数组）
 *     dir   多文件目录（flat / grouped），可带字段映射与只读
 *     links store.json 的 links 映射（运行时点击计数仍留在 store.json，不随内容走）
 *     ts    TS 文件里的 `export const X: T[] = [...]` 数组字面量，只替换数组字面量（storage.file + storage.varName）
 *   不写 storage 就用默认存储：dataDir/content-types/<slug>.json（纯数组）。
 * - 记录的读写统一走 lib/collections.mjs，四种存储对上层是同一套 CRUD。
 * - 可选的 tree 视图：type.tree = { section, format: 'nodes' | 'groups' }，把某个区块以树形编辑；
 *   section 自动登记进 sections（没写映射时原始键 = 区块名）。
 *
 * 分层（别混）：
 * - 通用版自带的内容入口 —— 页面、文章、分类 / 标签、媒体、评论 —— 各有专用面板与数据层
 *   （pages.mjs / articles.mjs / taxonomy.mjs …），不走这里，也不该被自建类型顶掉。
 * - 这里只管「站点自己定义的内容」：优惠活动、工具、联盟产品、联盟链接这类，用户按需建类型、
 *   绑自己的数据文件；通用代码里不出现任何站点类型名。
 *
 * 边界：
 * - 只做「类型定义 + 记录」的通用管理，不假设站点框架怎么消费；站点要展示时自己读数据。
 * - slug 创建后不可改（改 slug 等于换类型，记录文件也会对不上）；字段 key 必须唯一且是合法标识符。
 */

import fs from 'node:fs';
import path from 'node:path';
import { writeTextAtomic } from './tsdata.mjs';
import { createCollection } from './collections.mjs';

// 通用版自带的内容入口，自建类型不能与之撞名（否则菜单与记录会跟专用面板抢数据）
const RESERVED = new Set(['posts', 'articles', 'pages', 'categories', 'tags', 'comments', 'media']);
const FIELD_TYPES = new Set(['text', 'textarea', 'number', 'checkbox', 'date', 'url', 'list', 'select', 'image']);
const STORAGE_KINDS = new Set(['json', 'dir', 'links', 'ts']);
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { throw new Error(`读取 ${path.basename(file)} 失败：${e.message}`); }
}

/** 字段选项走轻量路线：只认自己命名的几个开关，不引入别家 CMS 的 validation/widget */
function normalizeFieldOptions(f, type) {
  const out = {};
  if (f.required === true) out.required = true;
  const placeholder = String(f.placeholder ?? '').trim();
  if (placeholder) out.placeholder = placeholder;
  const rawDefault = f.defaultValue;
  if (rawDefault !== undefined && rawDefault !== null && rawDefault !== '') {
    if (type === 'checkbox') out.defaultValue = rawDefault === true || String(rawDefault).toLowerCase() === 'true';
    else if (type === 'select' && f.multiple === true) {
      out.defaultValue = (Array.isArray(rawDefault) ? rawDefault : String(rawDefault).split(','))
        .map((x) => String(x).trim()).filter(Boolean);
    } else if (type === 'number' && Number.isFinite(Number(rawDefault))) out.defaultValue = Number(rawDefault);
    else out.defaultValue = rawDefault;
  }
  if (type === 'textarea') {
    const rows = Number(f.rows);
    if (Number.isInteger(rows) && rows > 0) out.rows = rows;
  }
  if (type === 'number' && f.integer === true) out.integer = true;
  if (type === 'date' && f.withTime === true) out.withTime = true;
  // image 是独立字段类型；值仍是媒体库路径字符串。兼容旧配置里的 media:true 写法
  if (type === 'image' || f.media === true || f.image === true) out.media = true;
  if (type === 'select') {
    if (f.multiple === true) out.multiple = true;
    if (Array.isArray(f.options)) {
      // 界面里一行一个选项；也兼容已有配置里的 { value, label }
      out.options = f.options.map((o) => (o && typeof o === 'object' && !Array.isArray(o)
        ? { value: String(o.value ?? ''), label: String(o.label ?? o.value ?? '') }
        : String(o))).filter((o) => (typeof o === 'string' ? o : o.value) !== '');
    }
  }
  return out;
}

function normalizeFields(fields) {
  if (!Array.isArray(fields) || !fields.length) throw new Error('至少要有 1 个字段');
  const seen = new Set();
  return fields.map((f, i) => {
    const key = String(f?.key || '').trim();
    if (!KEY_RE.test(key)) throw new Error(`第 ${i + 1} 个字段的 key 只能用字母 / 数字 / 下划线，且不能以数字开头`);
    if (seen.has(key)) throw new Error(`字段 key 重复：${key}`);
    seen.add(key);
    const label = String(f?.label || '').trim();
    if (!label) throw new Error(`字段 ${key} 缺少名称`);
    const type = String(f?.type || 'text');
    if (!FIELD_TYPES.has(type)) throw new Error(`字段 ${key} 的类型不支持：${type}`);
    return { key, label, labelEn: String(f?.labelEn || label), type, ...normalizeFieldOptions(f, type) };
  });
}

/**
 * 存储绑定：只做形状校验，路径留到读写时按项目 dataDir 解析。
 * 绝对路径也允许（站点数据常在源码目录里），能改类型的只有管理员。
 */
function normalizeStorage(input) {
  if (input === undefined || input === null) return { kind: 'json' };
  if (typeof input !== 'object' || Array.isArray(input)) throw new Error('storage 必须是对象');
  const kind = String(input.kind || 'json');
  if (!STORAGE_KINDS.has(kind)) throw new Error(`存储类型不支持：${kind}`);
  const out = { kind };
  for (const key of ['file', 'dir', 'itemKey', 'groupKey', 'defaultFile', 'readOnlyMessage', 'varName']) {
    const value = input[key];
    if (value === undefined || value === null || value === '') continue;
    out[key] = value;
  }
  if (input.fieldMap !== undefined) {
    if (typeof input.fieldMap !== 'object' || Array.isArray(input.fieldMap)) throw new Error('storage.fieldMap 必须是对象');
    out.fieldMap = { ...input.fieldMap };
  }
  if (input.readOnly === true) out.readOnly = true;
  if (kind === 'dir' && !out.dir) throw new Error('dir 存储需要 storage.dir');
  if (kind !== 'dir' && !out.file) throw new Error(`${kind} 存储需要 storage.file`);
  if (kind === 'ts') {
    if (!out.varName || !KEY_RE.test(String(out.varName))) {
      throw new Error('ts 存储需要 storage.varName（TS 里的 const 变量名，如 PRODUCTS）');
    }
    out.varName = String(out.varName);
  }
  return out;
}

/** 可选树形视图的声明：只描述数据在哪、长什么样，不写任何函数 */
function normalizeTree(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('tree 必须是对象');
  const section = String(input.section || '').trim();
  if (!section) throw new Error('tree.section 必填（树数据所在的区块名）');
  const format = String(input.format || 'nodes');
  if (!['nodes', 'groups'].includes(format)) throw new Error('tree.format 只支持 nodes / groups');
  const out = { section, format };
  if (format === 'nodes') {
    for (const [key, fallback] of [['idKey', 'slug'], ['labelKey', 'name'], ['childrenKey', 'children']]) {
      const value = String(input[key] ?? fallback).trim();
      if (!KEY_RE.test(value)) throw new Error(`tree.${key} 只能用字母 / 数字 / 下划线`);
      out[key] = value;
    }
  }
  return out;
}

/** 树形区块写入前的基本校验（nodes：唯一 id + 名称；groups：分组名 → 字符串数组） */
function validateTreeValue(tree, value) {
  const label = `树形区块「${tree.section}」`;
  if (tree.format === 'groups') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label}必须是对象（分组名 → 子项数组）`);
    for (const [group, items] of Object.entries(value)) {
      if (!String(group).trim()) throw new Error(`${label}存在空的分组名`);
      if (!Array.isArray(items)) throw new Error(`${label}的分组「${group}」必须是数组`);
      items.forEach((item, i) => {
        if (typeof item !== 'string' || !item.trim()) throw new Error(`${label}的分组「${group}」第 ${i + 1} 项必须是非空文本`);
      });
    }
    return;
  }
  if (!Array.isArray(value)) throw new Error(`${label}必须是数组`);
  const idKey = tree.idKey || 'slug';
  const labelKey = tree.labelKey || 'name';
  const childrenKey = tree.childrenKey || 'children';
  const seen = new Set();
  const walk = (nodes, trail) => {
    if (!Array.isArray(nodes)) throw new Error(`${label}的 ${childrenKey} 必须是数组：${trail || '(根)'}`);
    for (const node of nodes) {
      if (!node || typeof node !== 'object' || Array.isArray(node)) throw new Error(`${label}的节点必须是对象`);
      const id = String(node[idKey] ?? '').trim();
      const name = String(node[labelKey] ?? '').trim();
      if (!id) throw new Error(`${label}有节点缺少 ${idKey}（${trail || '根'}）`);
      if (!name) throw new Error(`${label}的节点 ${id} 缺少 ${labelKey}`);
      if (seen.has(id)) throw new Error(`${label}的 ${idKey} 重复：${id}`);
      seen.add(id);
      if (node[childrenKey] !== undefined) {
        walk(node[childrenKey], trail ? `${trail} › ${name}` : name);
      }
    }
  };
  walk(value, '');
}

function normalizeType(input, { isNew }) {
  const slug = String(input?.slug || '').trim();
  if (!SLUG_RE.test(slug)) throw new Error('slug 只能用小写字母 / 数字 / 短横线，且不能以短横线开头');
  if (isNew && RESERVED.has(slug)) throw new Error(`${slug} 是通用版自带的内容入口（页面 / 文章 / 分类 / 标签 / 媒体 / 评论），换一个 slug`);
  const name = String(input?.name || '').trim();
  if (!name) throw new Error('类型名称必填');
  const keyField = String(input?.keyField || 'slug').trim();
  if (!KEY_RE.test(keyField)) throw new Error('唯一键 keyField 只能用字母 / 数字 / 下划线');
  const type = {
    slug,
    name,
    nameEn: String(input?.nameEn || name).trim() || name,
    keyField,
    fields: normalizeFields(input?.fields),
  };
  if (input?.storage !== undefined) type.storage = normalizeStorage(input.storage);
  if (input?.sections !== undefined) {
    if (!input.sections || typeof input.sections !== 'object' || Array.isArray(input.sections)) throw new Error('sections 必须是对象');
    type.sections = { ...input.sections };
  }
  if (input?.dates !== undefined) {
    if (!Array.isArray(input.dates)) throw new Error('dates 必须是数组');
    type.dates = input.dates.map(String);
  }
  if (input?.validate !== undefined) {
    if (!Array.isArray(input.validate)) throw new Error('validate 必须是数组');
    type.validate = input.validate;
  }
  if (input?.import !== undefined) {
    if (!input.import || typeof input.import !== 'object' || Array.isArray(input.import)) throw new Error('import 必须是对象');
    type.import = input.import;
  }
  if (input?.tree !== undefined) type.tree = normalizeTree(input.tree);
  // 树形视图声明的区块自动并入 sections：没写映射时原始键 = 区块名（JSON 顶层键 / TS 同名 const）
  if (type.tree) {
    const kind = type.storage?.kind || 'json';
    const sectionCapable = kind === 'ts' || (kind === 'json' && Boolean(type.storage?.itemKey));
    if (!sectionCapable) throw new Error('树形视图需要绑定 ts 存储，或带 itemKey（记录所在键）的 json 存储');
    const sections = { ...(type.sections || {}) };
    if (!Object.values(sections).includes(type.tree.section)) sections[type.tree.section] = type.tree.section;
    type.sections = sections;
  }
  return type;
}

export function createContentTypes({ dataDir }) {
  if (!dataDir) return null;
  const baseDir = path.resolve(dataDir);
  const registryFile = path.join(baseDir, 'content-types.json');
  const recordsDir = path.join(baseDir, 'content-types');

  function readRegistry() {
    const data = readJson(registryFile, { version: 1, types: [] });
    return { version: 1, types: Array.isArray(data?.types) ? data.types : [] };
  }
  function writeRegistry(types) {
    writeTextAtomic(registryFile, JSON.stringify({ version: 1, types }, null, 2) + '\n');
  }
  function list() {
    return { types: readRegistry().types, dir: recordsDir, file: registryFile };
  }
  function get(slug) {
    return readRegistry().types.find((x) => x.slug === slug) || null;
  }

  /** 存储路径按 dataDir 解析；默认存储落在 content-types/<slug>.json */
  function resolveStorage(type) {
    const storage = type.storage ? { ...type.storage } : { kind: 'json' };
    if (storage.kind === 'json' && !storage.file) storage.file = path.join(recordsDir, `${type.slug}.json`);
    for (const key of ['file', 'dir']) {
      if (storage[key] && !path.isAbsolute(storage[key])) storage[key] = path.resolve(baseDir, storage[key]);
    }
    return storage;
  }

  function collectionFor(type) {
    return createCollection({
      slug: type.slug,
      itemsKey: 'records',
      keyField: type.keyField || 'slug',
      fields: type.fields,
      storage: resolveStorage(type),
      sections: type.sections,
      dates: type.dates,
      validate: type.validate,
      import: type.import,
    });
  }

  function saveType(input, originalSlug = '') {
    const registry = readRegistry();
    const isNew = !originalSlug;
    const type = normalizeType(input, { isNew });
    if (isNew) {
      if (registry.types.some((x) => x.slug === type.slug)) throw new Error(`类型 ${type.slug} 已存在`);
      registry.types.push(type);
    } else {
      const at = registry.types.findIndex((x) => x.slug === originalSlug);
      if (at < 0) throw new Error(`类型 ${originalSlug} 不存在`);
      if (type.slug !== originalSlug) throw new Error('类型 slug 创建后不能修改');
      registry.types[at] = type;
    }
    writeRegistry(registry.types);
    // 只有默认存储才需要初始化空文件；绑定了站点已有数据的类型绝不能在这里落盘（否则会把原数据清空）
    if (isNew && !type.storage) writeItems(type.slug, []);
    return { type, types: registry.types };
  }
  function removeType(slug, deleteData = true) {
    const registry = readRegistry();
    const at = registry.types.findIndex((x) => x.slug === slug);
    if (at < 0) throw new Error(`类型 ${slug} 不存在`);
    const type = registry.types[at];
    registry.types.splice(at, 1);
    writeRegistry(registry.types);
    if (deleteData) {
      // 只删默认存储（该类型自己的记录文件）；绑定了站点数据的不动站点文件
      const own = path.join(recordsDir, `${slug}.json`);
      const storage = resolveStorage(type);
      const target = storage.kind === 'json' ? storage.file : '';
      if (target && target.startsWith(recordsDir + path.sep)) { try { fs.unlinkSync(target); } catch { /* 没有记录文件 */ } }
      else { try { fs.unlinkSync(own); } catch { /* 没有记录文件 */ } }
    }
    return { types: registry.types, removedData: deleteData };
  }

  function readItems(slug) {
    const type = get(slug);
    if (!type) throw new Error(`类型 ${slug} 不存在`);
    const data = collectionFor(type).read();
    const out = { type, items: data.records, file: data.file, dir: data.dir, files: data.files, source: data.source, readOnly: data.readOnly };
    for (const alias of Object.values(type.sections || {})) {
      if (alias in data && !(alias in out)) out[alias] = data[alias];
    }
    return out;
  }

  function writeItems(slug, items, patch = {}) {
    const type = get(slug);
    if (!type) throw new Error(`类型 ${slug} 不存在`);
    if (!Array.isArray(items)) throw new Error('记录列表必须是数组');
    const aliasSet = new Set(Object.values(type.sections || {}));
    const cleanPatch = {};
    if (patch !== undefined && patch !== null) {
      if (typeof patch !== 'object' || Array.isArray(patch)) throw new Error('区块数据 patch 必须是对象');
      for (const [alias, value] of Object.entries(patch)) {
        if (!aliasSet.has(alias)) throw new Error(`类型没有声明区块：${alias}`);
        cleanPatch[alias] = value;
      }
    }
    if (type.tree && Object.prototype.hasOwnProperty.call(cleanPatch, type.tree.section)) {
      validateTreeValue(type.tree, cleanPatch[type.tree.section]);
    }
    // 必填只做「有没有值」这一层，不做正则 / 长度校验（轻量版刻意不提供那套面板）
    for (const f of (type.fields || []).filter((x) => x.required)) {
      for (let i = 0; i < items.length; i++) {
        const v = items[i]?.[f.key];
        const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
        if (empty && f.type !== 'checkbox') throw new Error(`第 ${i + 1} 条记录缺少必填字段「${f.label}」`);
      }
    }
    // 默认存储是类型自己的记录文件：缺的字段补空值，保证前台拿到的结构稳定；
    // 绑定站点数据时不动原记录，避免把无关字段写进站点文件。
    let rows = items;
    if (!type.storage) {
      const keys = new Set(type.fields.map((f) => f.key));
      rows = items.map((row, i) => {
        if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`第 ${i + 1} 条记录不是对象`);
        const clean = {};
        for (const [k, v] of Object.entries(row)) {
          if (k === '_row') continue;
          clean[k] = v; // 保留类型里没声明的旧字段，避免改字段定义时误删数据
        }
        for (const k of keys) if (!(k in clean)) clean[k] = '';
        return clean;
      });
    }
    const count = collectionFor(type).write(rows, { patch: cleanPatch });
    const storage = resolveStorage(type);
    return { count, file: storage.file, dir: storage.dir };
  }

  return { list, get, saveType, removeType, readItems, writeItems, registryFile, recordsDir };
}
