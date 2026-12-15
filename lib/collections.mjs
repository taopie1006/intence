/**
 * collections.mjs —— 内容类型的通用记录引擎。
 *
 * 这里没有任何站点内容类型的名字：一个「类型」= 类型定义（字段 / 唯一键 / 校验 / 导入规则）
 * + 存储绑定（storage）。类型由用户或站点自己声明，引擎按声明去读写。
 *
 * 四种存储适配器（见 adapters.mjs）：
 * - json  ：单 JSON 文件，文件是数组或 { DEALS: [...] } 这样的分节文档
 * - dir   ：多文件目录；flat = 每文件一个数组，grouped = 每文件 [{ campaign, deals: [...] }]
 * - links ：store.json 的 links 映射（slug -> { title, note, url }）
 * - ts    ：TS 文件里的 `export const X: T[] = [...]` 数组字面量；只替换数组，保留类型与注释
 * 不写 storage 时用默认存储：dataDir/content-types/<slug>.json（纯数组）。
 *
 * 声明字段（都可选，除 slug）：
 *   slug / itemsKey      类型 slug；返回结果里记录数组的键名（默认 records）
 *   keyField / titleField 记录唯一键（默认 slug）、标题字段（默认 name）
 *   fields               字段定义，供后台渲染表单
 *   storage              { kind, file|dir, itemKey, varName, groupKey, fieldMap, readOnly, readOnlyMessage, defaultFile }
 *   sections             json 文档里的额外分节：{ 原始键: 返回/补丁用的键 }
 *   dates                需要归一化为 YYYY-MM-DD 的字段
 *   validate             [{ field, label, required, unique, pattern, message }]
 *   import               { columns: { field: [列名别名] }, pipeToNewline: [field], fileByField }
 */

import path from 'node:path';
import { jsonAdapter, dirAdapter, textAdapter, linksAdapter, tsAdapter } from './adapters.mjs';
import { parseRows } from './import.mjs';

const DROP = /\.dropped\.json$/i;

const clean = (v) => String(v ?? '').trim();

function getPath(obj, p) {
  if (p === undefined || p === null || p === '') return obj;
  return String(p).split('.').reduce((cur, key) => (cur == null ? undefined : cur[key]), obj);
}

/** 原始记录 → 统一结构：映射之外的键原样保留（联盟产品字段差异大，不能丢） */
function rawToRow(raw, group, groupIndex, fieldMap) {
  const out = {};
  if (!fieldMap || !Object.keys(fieldMap).length) {
    const copy = { ...(raw || {}) };
    // 分组目录必须带上所在分组序号，写回时才能按 _group 回到原分组
    if (groupIndex !== undefined) copy._group = groupIndex;
    return copy;
  }
  const mappedKeys = new Set(Object.values(fieldMap).map(String));
  for (const [key, value] of Object.entries(raw || {})) {
    if (!mappedKeys.has(key)) out[key] = value;
  }
  for (const [field, rawKey] of Object.entries(fieldMap)) {
    let value = field === 'campaign'
      ? (getPath(group, rawKey) ?? getPath(raw, rawKey))
      : getPath(raw, rawKey);
    if (typeof value === 'string') value = value.trim();
    else if (value === undefined || value === null) value = '';
    out[field] = value;
  }
  if (groupIndex !== undefined) out._group = groupIndex;
  return out;
}

/** 统一结构 → 原始记录（写回沿用项目自己的键名，未在映射里的键保留） */
function rowToRaw(row, original, fieldMap) {
  const out = { ...(original || {}) };
  delete out._file;
  delete out._group;
  delete out._new;
  if (!fieldMap || !Object.keys(fieldMap).length) {
    const copy = { ...row };
    delete copy._file;
    delete copy._group;
    delete copy._new;
    return { ...out, ...copy };
  }
  for (const [field, rawKey] of Object.entries(fieldMap)) {
    if (field === 'campaign') continue; // 外层品牌名，不动单条记录
    if (String(rawKey).includes('.')) {
      const keys = String(rawKey).split('.');
      let cur = out;
      for (const k of keys.slice(0, -1)) {
        if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
        cur = cur[k];
      }
      cur[keys[keys.length - 1]] = row[field] ?? '';
    } else {
      out[rawKey] = row[field] ?? '';
    }
  }
  return out;
}

/** 2026/11/23、2026.11.23、Excel 序号 → 2026-11-23；无法识别返回 null */
export function toIsoDate(raw) {
  const value = clean(raw);
  if (!value) return null;
  if (/^\d{5}$/.test(value)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Number(value) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const m = value.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) {
    const [, y, mo, d] = m;
    const iso = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    const check = new Date(`${iso}T00:00:00Z`);
    if (!Number.isNaN(check.getTime()) && check.toISOString().slice(0, 10) === iso) return iso;
  }
  return null;
}

/** 联盟链接没有 title 时的兜底标题，与 store.mjs 的规则一致 */
const titleFromSlug = (slug) => String(slug ?? '').replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** 只把能识别的日期归一化为 YYYY-MM-DD，识别不了的保持原样（多文件数据常见 2026/11/3） */
function applyDates(row, dates) {
  if (!dates.length) return row;
  const out = { ...row };
  for (const field of dates) {
    const value = clean(out[field]);
    if (!value) continue;
    const iso = toIsoDate(value);
    if (iso) out[field] = iso;
  }
  return out;
}

/** 去掉只给界面用的临时键，别写进数据文件 */
function stripMeta(row) {
  const out = { ...row };
  delete out._file;
  delete out._group;
  delete out._new;
  return out;
}

/**
 * 建一个内容类型的记录引擎。
 * @param {object} decl 类型定义（见文件头）
 */
export function createCollection(decl = {}) {
  const slug = clean(decl.slug);
  if (!slug) throw new Error('内容类型缺少 slug');
  const itemsKey = decl.itemsKey || 'records';
  const keyField = decl.keyField || 'slug';
  const fieldMap = decl.storage?.fieldMap || null;
  const dates = Array.isArray(decl.dates) ? decl.dates : [];
  const rules = Array.isArray(decl.validate) ? decl.validate : [];
  const sections = decl.sections || {};
  const importCfg = decl.import || {};
  const readOnly = decl.storage?.readOnly === true;
  const readOnlyMessage = decl.storage?.readOnlyMessage || '该类型的数据由其它流程生成，后台只读';

  const storage = decl.storage || { kind: 'json' };
  const adapter = (() => {
    if (storage.kind === 'dir') {
      return dirAdapter({
        dir: storage.dir,
        groupKey: storage.groupKey || '',
        defaultFile: storage.defaultFile || '',
        allowNewFiles: storage.allowNewFiles !== false,
      });
    }
    if (storage.kind === 'links') return linksAdapter({ file: storage.file });
    if (storage.kind === 'ts') {
      return tsAdapter({ file: storage.file, varName: storage.varName, sectionNames: Object.keys(sections) });
    }
    if (storage.kind === 'text') {
      if (typeof storage.parse !== 'function' || typeof storage.serialize !== 'function') {
        throw new Error('text 存储需要 parse / serialize');
      }
      return textAdapter({ file: storage.file, parse: storage.parse, serialize: storage.serialize, missingOk: storage.missingOk !== false });
    }
    return jsonAdapter({ file: storage.file, itemKey: storage.itemKey || '' });
  })();

  function validateRows(rows, { strictDates = true } = {}) {
    const seen = new Map();
    const seenKeys = new Set();
    rows.forEach((row, i) => {
      const at = `第 ${i + 1} 条`;
      // 唯一键由写回逻辑依赖（按 key 找回原记录），所以无论有没有声明规则都要保证非空且不重复
      const key = clean(row?.[keyField]);
      if (!key) throw new Error(`${at} ${keyField} 不能为空`);
      if (seenKeys.has(key)) throw new Error(`${keyField} 重复：${key}`);
      seenKeys.add(key);
      for (const rule of rules) {
        const value = clean(row?.[rule.field]);
        const label = rule.label || rule.field;
        if (rule.required && !value) throw new Error(`${at} ${label} 不能为空`);
        if (value && rule.pattern && !new RegExp(rule.pattern).test(value)) {
          throw new Error(rule.message ? `${at} ${rule.message}：${value}` : `${at} ${label} 格式不正确：${value}`);
        }
        if (rule.unique && value) {
          if (seen.has(rule.field + ':' + value)) throw new Error(`${label} 重复：${value}`);
          seen.set(rule.field + ':' + value, true);
        }
      }
      if (strictDates && dates.length) {
        for (const field of dates) {
          const value = clean(row?.[field]);
          if (value && !toIsoDate(value)) throw new Error(`${at} ${field} 日期无法识别：${value}`);
        }
      }
    });
  }

  function read() {
    if (storage.kind === 'links') {
      const { links, exists, file } = adapter.read();
      // 与 store.mjs 的 getLinkTable 同口径：没有 url 的条目不算链接，title 缺了按 slug 兜底
      const items = Object.entries(links)
        .map(([key, e]) => ({ [keyField]: key, title: clean(e?.title) || titleFromSlug(key), note: clean(e?.note), url: clean(e?.url) }))
        .filter((row) => row.url);
      return { [itemsKey]: items, file, source: 'links', exists };
    }

    const res = adapter.read();
    const items = res.units.map((unit) => {
      if (storage.kind !== 'dir') {
        const row = { ...unit.data };
        if (decl.tagFile && storage.file) row._file = path.basename(storage.file);
        return row;
      }
      const row = rawToRow(unit.data, unit.group, unit.groupIndex, fieldMap);
      if (unit.file) row._file = unit.file;
      // 多文件数据的日期写法不统一（2026/11/3），读出来统一成 ISO，写回也就跟着统一了
      return applyDates(row, dates);
    });

    const out = { [itemsKey]: items, source: storage.kind === 'dir' ? 'dir' : storage.kind === 'ts' ? 'ts' : 'json' };
    if (storage.kind === 'dir') {
      out.dir = adapter.dir;
      out.files = adapter.files();
    } else {
      out.file = storage.file;
      for (const [rawKey, alias] of Object.entries(sections)) {
        out[alias] = res.doc?.[rawKey];
      }
    }
    if (storage.kind === 'json' || storage.kind === 'ts') out.exists = res.exists;
    if (readOnly) out.readOnly = true;
    return out;
  }

  /** 全量写回；patch 用于同时更新分节（如分类树 / 精选名单） */
  function write(items, { patch } = {}) {
    if (readOnly) throw new Error(readOnlyMessage);
    if (!Array.isArray(items)) throw new Error(`${itemsKey} 必须是数组`);
    // 多文件目录的数据是站点自己的既有格式（如 1-Nov-26），不强制统一日期；单 JSON 才严格校验
    validateRows(items, { strictDates: storage.kind !== 'dir' });
    const rows = dates.length ? items.map((row) => applyDates(row, dates)) : items;

    if (storage.kind === 'links') {
      const links = {};
      for (const row of items) {
        const key = clean(row?.[keyField]);
        if (!key) throw new Error(`${keyField} 不能为空`);
        links[key] = { title: clean(row.title), note: clean(row.note), url: clean(row.url) };
      }
      return adapter.write(Object.entries(links).map(([key, e]) => ({ data: { slug: key, ...e } })));
    }

    if (storage.kind === 'dir') {
      const { units: current, files } = adapter.read();
      const units = rows.map((row) => {
        const key = clean(row?.[keyField]);
        const file = String(row?._file || storage.defaultFile || files[0] || '').replace(/\\/g, '/');
        if (!file || /[\\/]/.test(file)) throw new Error(`非法文件名：${file}`);
        const groupIndex = storage.groupKey ? Number(row?._group ?? 0) : 0;
        const rawKey = fieldMap?.[keyField] || keyField;
        const original = fieldMap
          ? current.find((u) => u.file === file && (u.groupIndex ?? 0) === groupIndex && clean(u.data?.[rawKey]) === key)
          : undefined;
        return { data: rowToRaw(row, original?.data, fieldMap), file, groupIndex };
      });
      adapter.write(units);
      return rows.length;
    }

    // 单 JSON：分节键按声明映射回原始键名，未声明的顶层键由适配器原样保留
    const rawPatch = {};
    for (const [rawKey, alias] of Object.entries(sections)) {
      if (patch && alias in patch) rawPatch[rawKey] = patch[alias];
    }
    return adapter.write(rows.map((row) => ({ data: stripMeta(row) })), rawPatch);
  }

  /** 文本导入：CSV（带表头）或 JSON 数组，按唯一键合并，空值不覆盖旧值 */
  function importText(text, { snapshot } = {}) {
    if (readOnly) throw new Error(readOnlyMessage);
    const rows = parseRows(text);
    if (!rows.length) throw new Error('没有可导入的记录');
    const columns = importCfg.columns || {};
    const aliases = (field) => (Array.isArray(columns[field]) ? columns[field] : [field]);

    const normalize = (input) => {
      const out = {};
      const lower = new Map(Object.keys(input).map((k) => [String(k).trim().toLowerCase().replace(/[\s-]+/g, '_'), k]));
      for (const [field, list] of Object.entries(columns)) {
        for (const alias of list) {
          const hit = lower.get(String(alias).toLowerCase().replace(/[\s-]+/g, '_'));
          if (hit !== undefined && clean(input[hit])) { out[field] = clean(input[hit]); break; }
        }
      }
      // 声明之外列：原样带入（保留站点自己的附加字段）
      for (const [k, v] of Object.entries(input)) {
        if (!(k in out) && !Object.keys(columns).some((f) => aliases(f).includes(k))) out[k] = v;
      }
      for (const field of dates) if (out[field]) out[field] = toIsoDate(out[field]) || out[field];
      for (const field of importCfg.pipeToNewline || []) {
        if (typeof out[field] === 'string') out[field] = out[field].replace(/\s*\|\s*/g, '\n');
      }
      return out;
    };

    const existing = read()[itemsKey];
    const byKey = new Map(existing.map((row) => [clean(row[keyField]), row]));
    const fileByValue = new Map();
    if (importCfg.fileByField) {
      for (const row of existing) {
        const v = clean(row[importCfg.fileByField]);
        if (v && row._file && !fileByValue.has(v)) fileByValue.set(v, row._file);
      }
    }
    let added = 0, updated = 0;
    for (const raw of rows) {
      const row = normalize(raw);
      const key = clean(row[keyField]);
      if (!key) throw new Error(`导入行缺少 ${keyField}：${JSON.stringify(raw).slice(0, 120)}`);
      const old = byKey.get(key);
      if (old) {
        const next = { ...old };
        for (const [k, v] of Object.entries(row)) {
          if (clean(v) === '') continue; // 空值不覆盖，避免把优惠码 / 正文 / 配图清空
          next[k] = v;
        }
        if (snapshot) snapshot(slug, key, JSON.stringify(old, null, 2));
        existing[existing.indexOf(old)] = next;
        byKey.set(key, next);
        updated++;
      } else {
        const next = { ...row };
        if (storage.kind === 'dir' && importCfg.fileByField) {
          next._file = fileByValue.get(clean(row[importCfg.fileByField])) || storage.defaultFile || existing[0]?._file;
        }
        existing.push(next);
        byKey.set(key, next);
        added++;
      }
    }
    write(existing);
    return { imported: rows.length, added, updated, total: existing.length };
  }

  function describe() {
    if (storage.kind === 'links' || storage.kind === 'dir') {
      return { kind: storage.kind, slug, source: storage.kind, [storage.kind === 'links' ? 'file' : 'dir']: storage.kind === 'links' ? storage.file : storage.dir, readOnly };
    }
    if (storage.kind === 'ts') return { kind: 'ts', slug, source: 'ts', file: storage.file, varName: storage.varName, readOnly };
    return { kind: storage.kind || 'json', slug, source: 'json', file: storage.file, readOnly };
  }

  return { slug, itemsKey, keyField, read, write, importText, describe };
}
