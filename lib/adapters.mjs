/**
 * adapters.mjs —— 统一内容引擎的三种存储适配器。
 *
 * 适配器只负责「文件 ↔ 单元数组」的搬运，不解释业务字段：
 * - json  ：单 JSON 文件，文件本身是数组或带分节（{ DEALS: [...] } / { CATEGORY_TREE, FEATURED_SLUGS, TOOLS }）
 * - dir   ：多文件目录；flat = 每文件一个数组，grouped = 每文件 [{ campaign, deals: [...] }]
 * - links ：store.json 里的 links 映射（slug -> { title, note, url }）
 * - ts    ：TS 文件里的 `export const X: T[] = [...]` 数组字面量（只换数组，类型 / 注释 / 其余导出原样保留）
 * - text  ：单文本文件（CSV / TS），序列化规则由调用方给（内部通道，配置里不写函数）
 *
 * 单元（unit）= { data, file?, groupIndex?, group? }
 *   data       原始记录（站点文件里原本的样子）
 *   file       来自哪个文件（目录型）
 *   groupIndex 第几个分组（分组型目录）
 *   group      分组对象（分组型目录，用于取外层字段，如优惠的 campaign）
 *
 * 写回统一按「提交即全量」处理：没出现在提交里的文件 / 分组会被清空（保留文件本身），
 * 与原 deals / products 数据层的行为一致，避免删条目后旧数据残留。
 */

import fs from 'node:fs';
import path from 'node:path';
import { readLiteral, replaceLiteral, writeTextAtomic } from './tsdata.mjs';

const DROPPED = /\.dropped\.json$/i;

function readDoc(file) {
  const text = fs.readFileSync(file, 'utf8');
  return JSON.parse(text);
}

/**
 * 单 JSON 文件适配器。
 * @param {object} cfg
 *   file    绝对路径
 *   itemKey 记录数组所在的顶层键（DEALS / PRODUCTS / TOOLS）；文件本身是数组时可留空
 */
export function jsonAdapter({ file, itemKey = '' }) {
  const full = path.resolve(file);

  function read() {
    if (!fs.existsSync(full)) {
      return { kind: 'json', file: full, exists: false, arrayDoc: !itemKey, items: [], units: [], doc: {} };
    }
    let doc;
    try { doc = readDoc(full); }
    catch (e) { throw new Error(`读取 ${path.basename(full)} 失败：${e.message}`); }
    // 文件本身是数组（老格式）时忽略 itemKey，读写都保持数组形态
    if (Array.isArray(doc)) {
      return { kind: 'json', file: full, exists: true, arrayDoc: true, items: doc, units: doc.map((data) => ({ data })), doc };
    }
    // 分节缺失时给空数组，具体「解析不到数据」的报错交给类型自己，文案才和原来一致
    const items = Array.isArray(doc?.[itemKey]) ? doc[itemKey] : [];
    return { kind: 'json', file: full, exists: true, arrayDoc: false, items, units: items.map((data) => ({ data })), doc };
  }

  /**
   * 写回记录数组。
   * @param {object[]} units
   * @param {object} patch 需要一并更新的其它顶层分节（如 tools 的 CATEGORY_TREE / FEATURED_SLUGS）
   */
  function write(units, patch = {}) {
    const rows = units.map((u) => u.data);
    let cur = {};
    if (fs.existsSync(full)) {
      try { cur = readDoc(full); }
      catch (e) { throw new Error(`读取 ${path.basename(full)} 失败：${e.message}`); }
    }
    // 展开原文档再覆盖，既保留未知顶层键，也保持键的原顺序
    const next = !itemKey ? rows : (Array.isArray(cur) ? rows : { ...cur, ...patch, [itemKey]: rows });
    writeTextAtomic(full, JSON.stringify(next, null, 2) + '\n');
    return rows.length;
  }

  return { kind: 'json', file: full, read, write };
}

/**
 * 多文件目录适配器。
 * @param {object} cfg
 *   dir       目录绝对路径
 *   groupKey  分组键：给了就是 grouped（每文件 [{ [groupKey]: [...] }]），留空就是 flat
 *   readError (文件名, 错误) => Error  读取失败时的报错文案，按类型定制
 *   defaultFile 新记录没带文件名时的落点（默认取目录里第一个文件）
 *   allowNewFiles 允许写到目录里还没有的文件（products 允许按品牌新建，deals 不允许）
 */
export function dirAdapter({ dir, groupKey = '', readError, defaultFile = '', allowNewFiles = false }) {
  const root = path.resolve(dir);

  function files() {
    try {
      return fs.readdirSync(root).filter((f) => f.endsWith('.json') && !DROPPED.test(f)).sort();
    } catch { return []; }
  }

  function read() {
    const list = files();
    const units = [];
    for (const name of list) {
      let doc;
      try { doc = readDoc(path.join(root, name)); }
      catch (e) { throw readError ? readError(name, e) : new Error(`读取文件失败 ${name}：${e.message}`); }
      if (groupKey) {
        const groups = Array.isArray(doc) ? doc : [];
        groups.forEach((group, groupIndex) => {
          const rows = Array.isArray(group?.[groupKey]) ? group[groupKey] : [];
          for (const data of rows) units.push({ data, file: name, groupIndex, group });
        });
      } else if (Array.isArray(doc)) {
        for (const data of doc) units.push({ data, file: name });
      }
    }
    return { kind: 'dir', dir: root, files: list, exists: fs.existsSync(root), units };
  }

  function write(units) {
    const list = files();
    const buckets = new Map(); // `${file}|${groupIndex}` -> { file, groupIndex, units: [] }
    for (const unit of units) {
      // 防目录穿越：文件名不能带路径分隔符，且必须是目录里已有的文件（允许新建时除外）
      const name = String(unit.file || defaultFile || list[0] || '').replace(/\\/g, '/');
      if (!name || /[\\/]/.test(name) || (!allowNewFiles && !list.includes(name))) throw new Error(`非法文件名：${name}`);
      const groupIndex = groupKey ? Number(unit.groupIndex ?? 0) : 0;
      if (groupKey && (!Number.isInteger(groupIndex) || groupIndex < 0)) throw new Error(`非法分组序号：${unit.groupIndex}`);
      const key = `${name}|${groupIndex}`;
      if (!buckets.has(key)) buckets.set(key, { file: name, groupIndex, units: [] });
      buckets.get(key).units.push(unit);
    }

    for (const bucket of buckets.values()) {
      const full = path.join(root, bucket.file);
      if (groupKey) {
        const doc = readDoc(full);
        if (!Array.isArray(doc)) throw new Error(`${bucket.file} 顶层必须是数组`);
        if (!doc[bucket.groupIndex]) throw new Error(`${bucket.file} 没有第 ${bucket.groupIndex + 1} 个分组`);
        doc[bucket.groupIndex][groupKey] = bucket.units.map((u) => u.data);
        writeTextAtomic(full, JSON.stringify(doc, null, 2) + '\n');
      } else {
        writeTextAtomic(full, JSON.stringify(bucket.units.map((u) => u.data), null, 2) + '\n');
      }
    }

    // 提交里完全没出现的文件清空（保留文件，不删）
    const touched = new Set([...buckets.values()].map((b) => b.file));
    for (const name of list) {
      if (touched.has(name)) continue;
      const full = path.join(root, name);
      if (groupKey) {
        const doc = readDoc(full);
        if (!Array.isArray(doc)) continue;
        for (const group of doc) group[groupKey] = [];
        writeTextAtomic(full, JSON.stringify(doc, null, 2) + '\n');
      } else {
        writeTextAtomic(full, '[]\n');
      }
    }
    return units.length;
  }

  return { kind: 'dir', dir: root, files, read, write };
}

/**
 * TS 字面量适配器：记录数组来自 `(export) const <varName> = [...]`。
 * 写回只替换该变量的数据字面量，类型定义、其它 const 与注释原样保留；
 * sectionNames 是同一个文件里需要一并读写的其它 const（如分类树 / 精选名单）。
 */
export function tsAdapter({ file, varName, sectionNames = [] }) {
  const full = path.resolve(file);
  return {
    kind: 'ts',
    file: full,
    read() {
      if (!fs.existsSync(full)) throw new Error(`文件不存在：${path.basename(full)}`);
      const text = fs.readFileSync(full, 'utf8');
      const data = readLiteral(text, varName);
      if (!Array.isArray(data)) throw new Error(`${path.basename(full)} 里的 const ${varName} 不是数组`);
      const doc = {};
      for (const name of sectionNames) doc[name] = readLiteral(text, name);
      return { kind: 'ts', file: full, exists: true, units: data.map((row) => ({ data: row })), doc };
    },
    write(units, patch = {}) {
      if (!fs.existsSync(full)) throw new Error(`文件不存在：${path.basename(full)}`);
      const text = fs.readFileSync(full, 'utf8');
      let next = replaceLiteral(text, varName, units.map((u) => u.data));
      for (const [rawKey, value] of Object.entries(patch)) next = replaceLiteral(next, rawKey, value);
      writeTextAtomic(full, next);
      return units.length;
    },
  };
}

/**
 * 单文本文件适配器（CSV / TS 字面量）。解析与序列化由调用方给，
 * 这样 CSV 的列规则、TS 的样板模板都留在类型自己那里。
 */
export function textAdapter({ file, parse, serialize, missingOk = false }) {
  const full = path.resolve(file);
  return {
    kind: 'text',
    file: full,
    read() {
      if (!fs.existsSync(full)) {
        if (missingOk) return { kind: 'text', file: full, exists: false, units: [] };
        fs.readFileSync(full, 'utf8'); // 保持和旧行为一致的 ENOENT 报错
      }
      const parsed = parse(fs.readFileSync(full, 'utf8'));
      // 解析结果可以是数组（CSV / TS 数组），也可以整份文档（tools.ts 的分类树 + 精选 + 工具）
      const docs = Array.isArray(parsed) ? parsed : [parsed];
      if (!Array.isArray(parsed) && (!parsed || typeof parsed !== 'object')) throw new Error('解析结果既不是数组也不是对象');
      return { kind: 'text', file: full, exists: true, units: docs.map((data) => ({ data })) };
    },
    write(units) {
      writeTextAtomic(full, serialize(units.map((u) => u.data)));
      return units.length;
    },
  };
}

const titleFromSlug = (slug) => slug.replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** store.json 里的单个链接条目 → 标准结构；不合法返回 null */
export function normalizeLink(slug, value) {
  if (typeof value === 'string') return { title: titleFromSlug(slug), note: '', url: value };
  if (value && typeof value === 'object' && typeof value.url === 'string') {
    return {
      title: String(value.title || '').trim() || titleFromSlug(slug),
      note: String(value.note || '').trim(),
      url: String(value.url),
    };
  }
  return null;
}

/**
 * store.json 的 links 适配器。只动 links 这一个映射，store.json 里其它运行时数据原样保留。
 * 点击计数 clicks 属于运行时数据，这里不读不写，按 slug 关联。
 */
export function linksAdapter({ file }) {
  const full = path.resolve(file);

  function read() {
    if (!fs.existsSync(full)) return { kind: 'links', file: full, exists: false, units: [], links: {} };
    const doc = readDoc(full);
    const links = {};
    for (const [slug, value] of Object.entries(doc?.links || {})) {
      const entry = normalizeLink(slug, value);
      if (entry) links[slug] = entry;
    }
    return { kind: 'links', file: full, exists: true, links, units: Object.entries(links).map(([slug, e]) => ({ data: { slug, ...e } })) };
  }

  function write(units) {
    const links = {};
    for (const unit of units) {
      const slug = String(unit?.data?.slug || '').trim();
      if (!/^[a-zA-Z0-9_-]+$/.test(slug)) throw new Error('非法 slug: ' + slug);
      const entry = normalizeLink(slug, {
        title: unit.data.title, note: unit.data.note, url: String(unit.data.url || '').trim(),
      });
      if (!entry || !entry.url) throw new Error('缺少目标链接: ' + slug);
      if (!/^https?:\/\//.test(entry.url)) throw new Error('非法目标链接: ' + entry.url);
      links[slug] = entry;
    }
    const doc = fs.existsSync(full) ? readDoc(full) : {};
    writeTextAtomic(full, JSON.stringify({ ...doc, links }, null, 2) + '\n');
    return Object.keys(links).length;
  }

  return { kind: 'links', file: full, read, write };
}
