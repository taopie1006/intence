/**
 * contenttypes.mjs —— 自建内容类型（CPT 式）的注册表与记录读写。
 *
 * 存储（都在项目的 dataDir 下，属于项目数据，不进 Intence 仓库）：
 * - dataDir/content-types.json          类型定义：{ version, types: [{ slug, name, nameEn, fields }] }
 * - dataDir/content-types/<slug>.json   该类型的记录数组
 *
 * 边界：
 * - 只做「类型定义 + 记录」的通用管理，不假设站点框架怎么消费；站点要展示时自己读这两个文件。
 * - 内置类型（优惠活动 / 工具 / 联盟产品 / 联盟链接）不写进注册表，避免和清单抢定义。
 * - slug 创建后不可改（改 slug 等于换类型，记录文件也会对不上）；字段 key 必须唯一且是合法标识符。
 */

import fs from 'node:fs';
import path from 'node:path';
import { writeTextAtomic } from './tsdata.mjs';

const RESERVED = new Set(['deals', 'tools', 'products', 'affiliate', 'posts', 'pages', 'articles', 'comments']);
const FIELD_TYPES = new Set(['text', 'textarea', 'number', 'checkbox', 'date', 'url']);
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { throw new Error(`读取 ${path.basename(file)} 失败：${e.message}`); }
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
    return { key, label, labelEn: String(f?.labelEn || label), type };
  });
}

function normalizeType(input, { isNew }) {
  const slug = String(input?.slug || '').trim();
  if (!SLUG_RE.test(slug)) throw new Error('slug 只能用小写字母 / 数字 / 短横线，且不能以短横线开头');
  if (isNew && RESERVED.has(slug)) throw new Error(`slug ${slug} 是内置类型保留字，换一个`);
  const name = String(input?.name || '').trim();
  if (!name) throw new Error('类型名称必填');
  return {
    slug,
    name,
    nameEn: String(input?.nameEn || name).trim() || name,
    fields: normalizeFields(input?.fields),
  };
}

export function createContentTypes({ dataDir }) {
  if (!dataDir) return null;
  const registryFile = path.join(dataDir, 'content-types.json');
  const recordsDir = path.join(dataDir, 'content-types');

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
    if (isNew) writeItems(type.slug, []);
    return { type, types: registry.types };
  }
  function removeType(slug, deleteData = true) {
    const registry = readRegistry();
    const at = registry.types.findIndex((x) => x.slug === slug);
    if (at < 0) throw new Error(`类型 ${slug} 不存在`);
    registry.types.splice(at, 1);
    writeRegistry(registry.types);
    const file = path.join(recordsDir, `${slug}.json`);
    if (deleteData) { try { fs.unlinkSync(file); } catch { /* 没有记录文件 */ } }
    return { types: registry.types, removedData: deleteData };
  }
  function recordFile(slug) {
    if (!SLUG_RE.test(slug)) throw new Error('类型 slug 不合法');
    return path.join(recordsDir, `${slug}.json`);
  }
  function readItems(slug) {
    const type = get(slug);
    if (!type) throw new Error(`类型 ${slug} 不存在`);
    const items = readJson(recordFile(slug), []);
    if (!Array.isArray(items)) throw new Error(`${slug}.json 不是数组`);
    return { type, items, file: recordFile(slug) };
  }
  function writeItems(slug, items) {
    const type = get(slug);
    if (!type) throw new Error(`类型 ${slug} 不存在`);
    if (!Array.isArray(items)) throw new Error('记录列表必须是数组');
    const keys = new Set(type.fields.map((f) => f.key));
    const rows = items.map((row, i) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`第 ${i + 1} 条记录不是对象`);
      const clean = {};
      for (const [k, v] of Object.entries(row)) {
        if (k === '_row') continue;
        // 保留类型里没声明的旧字段，避免改字段定义时误删数据
        clean[k] = v;
      }
      for (const k of keys) if (!(k in clean)) clean[k] = '';
      return clean;
    });
    writeTextAtomic(recordFile(slug), JSON.stringify(rows, null, 2) + '\n');
    return { count: rows.length, file: recordFile(slug) };
  }

  return { list, get, saveType, removeType, readItems, writeItems, registryFile, recordsDir };
}
