/**
 * deals.mjs —— 优惠活动数据层。两种数据源：
 *
 * - qingsong：单文件 data/deals.json（DEALS 数组）或 deals.csv（构建前转 deals.ts）
 *   CSV 规则照搬 qingsong scripts/deals-csv2ts.mjs：UTF-8（带 BOM）读取；缺列按空值；
 *   列名不区分大小写、顺序随意；日期可写 2026-11-23 / 2026/11/23 / Excel 序号；
 *   content 里的 | 转换行；id 必填唯一、title 必填、link 以 /goto/ 或 http(s):// 开头。
 * - HouseScenery：dealsDir 多文件（src/data/deals/*.json，每文件 [{campaign, deals: [...]}]），
 *   按 dealsFieldMap 映射到后台统一字段；读时保留项目原键名，写回也用原键名。
 *   源数据是 CSV 生成的品牌文件，配置 dealsReadOnly:true 时后台只读，写接口直接拒绝。
 */

import fs from 'node:fs';
import path from 'node:path';
import { parseRows } from './import.mjs';

const FIELDS = {
  id: ['id'],
  title: ['title'],
  campaign: ['campaign', 'brand'],
  coupon: ['coupon_code', 'coupon', 'code'],
  href: ['link', 'href', 'url'],
  startDate: ['start_date', 'startdate', 'start'],
  endDate: ['end_date', 'enddate', 'end'],
  content: ['content', 'description', 'note'],
  image: ['image', 'img', 'thumbnail', 'thumb'],
};
/** CSV 表头用 snake_case 列名 */
const HEADER = { id: 'id', title: 'title', campaign: 'campaign', coupon: 'coupon_code', href: 'link', startDate: 'start_date', endDate: 'end_date', content: 'content', image: 'image' };
/** 多文件模式没写 dealsFieldMap 时的兜底映射（项目应显式声明，避免通用模板猜键名） */
const DIR_FIELDS = {
  id: 'id', title: 'title', campaign: 'campaign', coupon: 'coupon_code',
  href: 'link', startDate: 'start_date', endDate: 'end_date',
  content: 'content', image: 'mobile_image',
};
const DROP = /\.dropped\.json$/i;

/** 逐字符解析 CSV → 二维数组（支持引号包裹、双引号转义） */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\r') { /* 交给 \n 收行 */ }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** 序列化一行：含逗号/引号/换行的字段加引号包裹 */
function csvField(value) {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const normKey = (s) => String(s ?? '').trim().toLowerCase().replace(/^\uFEFF/, '').replace(/[\s-]+/g, '_');

function buildIndex(header) {
  const normalized = header.map(normKey);
  const index = {};
  for (const [field, aliases] of Object.entries(FIELDS)) {
    const at = normalized.findIndex((h) => aliases.includes(h));
    if (at >= 0) index[field] = at;
  }
  return index;
}

/** 2026/11/23、2026.11.23、Excel 序号 → 2026-11-23；无法识别返回 null */
function toIsoDate(raw) {
  const value = String(raw ?? '').trim();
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

/** CSV/JSON 单文件模式写回前严格校验日期；多文件模式读时只对能识别的做归一化 */
function normalizeDate(raw, column, lineNo) {
  const value = String(raw ?? '').trim();
  const iso = toIsoDate(value);
  if (iso || !value) return iso;
  throw new Error(`第 ${lineNo} 行 ${column} 日期无法识别：${value}（应为 2026-11-23 或 2026/11/23）`);
}

/** 行对象 → 标准 deal 结构（单文件 CSV 校验，会抛错） */
function rowToDeal(cells, index, lineNo) {
  const cell = (field) => (index[field] === undefined ? '' : String(cells[index[field]] ?? '').trim());
  const id = cell('id');
  const title = cell('title');
  const href = cell('href');
  const startDate = normalizeDate(cell('startDate'), 'start_date', lineNo) || '';
  const endDate = normalizeDate(cell('endDate'), 'end_date', lineNo) || '';

  if (!id) throw new Error(`第 ${lineNo} 行 id 不能为空`);
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error(`第 ${lineNo} 行 id 只能用字母数字下划线连字符：${id}`);
  if (!title) throw new Error(`第 ${lineNo} 行 title 不能为空`);
  if (!/^(\/goto\/|https?:\/\/)/i.test(href)) throw new Error(`第 ${lineNo} 行 link 须以 /goto/ 或 http(s):// 开头：${href || '(空)'}`);
  if (endDate && startDate && endDate < startDate) throw new Error(`第 ${lineNo} 行 end_date（${endDate}）早于 start_date（${startDate}）`);

  return {
    id, title,
    content: cell('content').replace(/\s*\|\s*/g, '\n'),
    campaign: cell('campaign') || null,
    coupon: cell('coupon') || null,
    href,
    startDate,
    endDate: endDate || null,
    image: cell('image') || null,
  };
}

function getPath(obj, p) {
  if (p === undefined || p === null || p === '') return obj;
  return String(p).split('.').reduce((cur, key) => (cur == null ? undefined : cur[key]), obj);
}

/**
 * 多文件模式：原始品牌文件记录 → 后台统一结构。
 * 字段映射之外的键原样保留（coupon_discount / location / image / coupons[] …），
 * 不把 HouseScenery 的 date/excerpt 那类键改成 qingsong 的名字。
 */
function fromMapped(raw, group, groupIndex, file, map) {
  const mappedKeys = new Set(Object.values(map).map(String));
  const out = {};
  for (const [key, value] of Object.entries(raw || {})) {
    if (!mappedKeys.has(key)) out[key] = value; // 未知键保留
  }
  for (const [canon, rawKey] of Object.entries(map)) {
    let value = canon === 'campaign'
      ? (getPath(group, rawKey) ?? getPath(raw, rawKey) ?? '')
      : getPath(raw, rawKey);
    if (canon === 'startDate' || canon === 'endDate') {
      value = toIsoDate(value) || String(value ?? '').trim();
    } else if (typeof value === 'string') {
      value = value.trim();
    } else if (value === undefined || value === null) {
      value = '';
    }
    if (['campaign', 'coupon', 'image'].includes(canon) && !value) value = null;
    out[canon] = value;
  }
  out._file = file;
  out._group = groupIndex;
  return out;
}

/** 统一结构 → 原始品牌文件记录（写回仍用项目自己的键名） */
function toMapped(row, original, map) {
  const out = { ...(original || {}) };
  delete out._file;
  delete out._group;
  delete out._new;
  for (const [canon, rawKey] of Object.entries(map)) {
    if (canon === 'campaign') continue; // 外层品牌名，不动单条记录
    if (rawKey.includes('.')) {
      const keys = rawKey.split('.');
      let cur = out;
      for (const k of keys.slice(0, -1)) {
        if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
        cur = cur[k];
      }
      cur[keys[keys.length - 1]] = row[canon] ?? '';
    } else {
      out[rawKey] = row[canon] ?? '';
    }
  }
  return out;
}

/**
 * @param {object} cfg
 *   csvFile?: string          单文件 CSV / JSON（qingsong）
 *   dealsDir?: string         多文件 JSON 目录（HouseScenery），优先于 csvFile
 *   fieldMap?: object         后台字段 -> 项目原始键名（点路径可用）
 *   readOnly?: boolean        只读模式：读和导入预览可用，写回拒绝
 */
export function createDeals({ csvFile, dealsDir, fieldMap, readOnly = false } = {}) {
  const dir = dealsDir ? path.resolve(dealsDir) : '';
  const file = !dir && csvFile ? path.resolve(csvFile) : '';
  if (!dir && !file) return null;
  const jsonMode = Boolean(file) && file.toLowerCase().endsWith('.json');
  const map = { ...DIR_FIELDS, ...(fieldMap || {}) };

  function dirFiles() {
    if (!dir) return [];
    try {
      return fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !DROP.test(f)).sort();
    } catch { return []; }
  }

  function writeJson(rows) {
    const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    const out = Array.isArray(data) ? rows : { ...data, DEALS: rows };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n', 'utf8');
  }

  function parseText(text, { startLine = 1 } = {}) {
    const rows = parseCsv(text.replace(/^\uFEFF/, '')).filter((r) => r.some((c) => String(c).trim() !== ''));
    if (!rows.length) throw new Error('CSV 是空的');
    const index = buildIndex(rows[0]);
    for (const field of ['id', 'title', 'href']) {
      if (index[field] === undefined) throw new Error(`CSV 缺少必需的列：${HEADER[field]}`);
    }
    const deals = [];
    const seen = new Set();
    rows.slice(1).forEach((row, i) => {
      const deal = rowToDeal(row, index, startLine + i + 1);
      if (seen.has(deal.id)) throw new Error(`第 ${startLine + i + 1} 行 id 重复：${deal.id}`);
      seen.add(deal.id);
      deals.push(deal);
    });
    return deals;
  }

  function readMapped() {
    const files = dirFiles();
    const deals = [];
    for (const name of files) {
      let data;
      try { data = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')); }
      catch (e) { throw new Error(`读取优惠文件失败 ${name}：${e.message}`); }
      const groups = Array.isArray(data) ? data : [];
      groups.forEach((group, gi) => {
        for (const raw of (Array.isArray(group?.deals) ? group.deals : [])) {
          deals.push(fromMapped(raw, group, gi, name, map));
        }
      });
    }
    return { deals, exists: fs.existsSync(dir), dir, files, source: 'dir', readOnly };
  }

  function read() {
    if (dir) return readMapped();
    if (!fs.existsSync(file)) return { deals: [], exists: false, source: jsonMode ? 'json' : 'csv', readOnly };
    if (jsonMode) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const rows = Array.isArray(data) ? data : (data.DEALS || []);
      parseText(serialize(rows)); // 复用 CSV 校验规则，保证后台写出的 JSON 不会破坏前台
      return { deals: rows, exists: true, source: 'json', readOnly };
    }
    const text = fs.readFileSync(file, 'utf8'); // 文件应为 UTF-8（带或不带 BOM）
    return { deals: parseText(text), exists: true, source: 'csv', readOnly };
  }

  function serialize(deals) {
    const keys = Object.keys(HEADER);
    const lines = [keys.map((k) => HEADER[k]).join(',')];
    for (const d of deals) {
      lines.push(keys.map((k) => {
        let v = d[k];
        if (k === 'content') v = String(v ?? '').replace(/\n+/g, '|'); // Excel 单元格里不便打换行
        if (k === 'endDate' || k === 'campaign' || k === 'coupon' || k === 'image') v = v || '';
        return csvField(v ?? '');
      }).join(','));
    }
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  /** 多文件写回：按 _file/_group 分组，组内按 id 找回原始记录补回未知键 */
  function writeMapped(deals) {
    const byFile = new Map();
    const seen = new Set();
    for (const row of deals) {
      const id = String(row?.id ?? '').trim();
      if (!id) throw new Error('优惠 id 不能为空');
      if (seen.has(id)) throw new Error(`优惠 id 重复：${id}`);
      seen.add(id);
      const name = String(row?._file || dirFiles()[0] || '').replace(/\\/g, '/');
      if (!name || /[\\/]/.test(name) || !dirFiles().includes(name)) throw new Error(`非法优惠文件名：${name}`);
      const groupIndex = Number(row?._group ?? 0);
      const key = `${name}|${groupIndex}`;
      if (!byFile.has(key)) byFile.set(key, { name, groupIndex, rows: [] });
      byFile.get(key).rows.push(row);
    }
    for (const { name, groupIndex, rows } of byFile.values()) {
      const full = path.join(dir, name);
      const data = JSON.parse(fs.readFileSync(full, 'utf8'));
      if (!Array.isArray(data)) throw new Error(`${name} 顶层必须是数组`);
      if (!data[groupIndex]) throw new Error(`${name} 没有第 ${groupIndex + 1} 个品牌分组`);
      const originals = (data[groupIndex].deals || []).map((raw) => ({ ...raw, _id: String(raw?.[map.id] ?? '') }));
      const used = new Set();
      // 提交的是全量：按 id 找回原记录补回未知键，未提交的旧条目视为删除
      data[groupIndex].deals = rows.map((row) => {
        const orig = originals.find((o) => o._id === String(row.id) && !used.has(o));
        if (orig) used.add(orig);
        const base = { ...(orig || {}) };
        delete base._id;
        return toMapped(row, base, map);
      });
      const tmp = full + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
      fs.renameSync(tmp, full);
    }
    // 提交里完全没出现的品牌文件清空，保留文件不删
    for (const name of dirFiles()) {
      if ([...byFile.values()].some((g) => g.name === name)) continue;
      const full = path.join(dir, name);
      const data = JSON.parse(fs.readFileSync(full, 'utf8'));
      if (!Array.isArray(data)) continue;
      for (const group of data) group.deals = [];
      fs.writeFileSync(full, JSON.stringify(data, null, 2) + '\n', 'utf8');
    }
    return deals.length;
  }

  /** 全量保存（覆盖写） */
  function write(deals, { allowReadOnly = false } = {}) {
    if (!Array.isArray(deals)) throw new Error('deals 必须是数组');
    if (readOnly && !allowReadOnly) throw new Error('该项目优惠数据是 CSV 生成的品牌文件（dealsDir），后台只读');
    if (dir) return writeMapped(deals);
    // 单文件模式保存前整体校验一遍（复用解析器的校验逻辑）
    const text = serialize(deals);
    parseText(text);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (jsonMode) writeJson(deals);
    else fs.writeFileSync(file, text, 'utf8');
    return deals.length;
  }

  /** JSON 导入：对象键名兼容后台字段和 CSV 表头（含大小写 / 下划线差异） */
  function parseImport(text) {
    const raw = String(text || '').trim();
    if (!raw.startsWith('[') && !raw.startsWith('{')) return parseText(text, { startLine: 0 });
    const rows = parseRows(raw);
    if (!rows.length) throw new Error('JSON 里没有可导入的优惠');
    return rows.map((row, i) => {
      const keys = new Map(Object.keys(row).map((k) => [normKey(k), k]));
      const get = (field) => {
        for (const alias of FIELDS[field]) { const k = keys.get(normKey(alias)); if (k && String(row[k] ?? '').trim()) return String(row[k]).trim(); }
        return '';
      };
      const id = get('id'), title = get('title'), href = get('href');
      if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) throw new Error(`第 ${i + 1} 条 id 不合法：${id || '(空)'}`);
      if (!title) throw new Error(`第 ${i + 1} 条 title 不能为空`);
      if (!/^(\/goto\/|https?:\/\/)/i.test(href)) throw new Error(`第 ${i + 1} 条 link 须以 /goto/ 或 http(s):// 开头：${href || '(空)'}`);
      const startDate = get('startDate'), endDate = get('endDate');
      if (startDate && !toIsoDate(startDate)) throw new Error(`第 ${i + 1} 条 start_date 无法识别：${startDate}`);
      if (endDate && !toIsoDate(endDate)) throw new Error(`第 ${i + 1} 条 end_date 无法识别：${endDate}`);
      return {
        id, title,
        content: get('content').replace(/\s*\|\s*/g, '\n'),
        campaign: get('campaign') || null,
        coupon: get('coupon') || null,
        href,
        startDate: startDate ? toIsoDate(startDate) : '',
        endDate: endDate ? toIsoDate(endDate) : null,
        image: get('image') || null,
      };
    });
  }

  /**
   * 粘贴/文件导入：按 id 合并（新覆盖旧），不删已有条目。
   * allowReadOnly=true 仅供后台显式导入使用（会先打快照）；其它写入仍受 readOnly 约束。
   */
  function importText(text, existing = null, { allowReadOnly = false, snapshot } = {}) {
    if (readOnly && !allowReadOnly) throw new Error('该项目优惠数据是 CSV 生成的品牌文件（dealsDir），后台只读');
    const incoming = parseImport(text);
    const base = existing ? existing.map((d) => ({ ...d })) : read().deals;
    const byId = new Map(base.map((d) => [d.id, d]));
    const firstFile = dirFiles()[0];
    const fileByCampaign = new Map();
    for (const d of base) {
      const campaign = String(d.campaign || '');
      if (campaign && !fileByCampaign.has(campaign)) fileByCampaign.set(campaign, { _file: d._file, _group: d._group ?? 0 });
    }
    for (const d of incoming) {
      const hit = fileByCampaign.get(String(d.campaign || ''));
      const old = byId.get(d.id);
      // 导入没写的字段沿用旧值，避免把优惠码 / 正文 / 配图清空
      if (old) for (const field of Object.keys(FIELDS)) if (!d[field] && old[field]) d[field] = old[field];
      if (old && snapshot && JSON.stringify(old) !== JSON.stringify({ ...d, _file: old._file, _group: old._group })) {
        snapshot('deals', old.id, JSON.stringify(old, null, 2));
      }
      byId.set(d.id, dir ? { ...d, _file: hit?._file || old?._file || firstFile, _group: hit?._group ?? old?._group ?? 0 } : d);
    }
    const merged = [...byId.values()];
    write(merged, { allowReadOnly });
    return { imported: incoming.length, total: merged.length };
  }

  function describe() {
    return dir
      ? { source: 'dir', kind: 'deals', dir, files: dirFiles().length, readOnly }
      : { source: jsonMode ? 'json' : 'csv', kind: 'deals', file, readOnly };
  }

  return { read, write, importText, serialize, describe, file, dir, readOnly };
}
