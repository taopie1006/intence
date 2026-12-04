/**
 * deals.mjs —— 优惠活动数据层：直接读写项目的 deals.csv（前台构建链的编辑源）。
 *
 * CSV 规则照搬 qingsong scripts/deals-csv2ts.mjs（构建前会把 CSV 转成 deals.ts）：
 * - UTF-8（带 BOM）读取；缺列按空值；列名不区分大小写、顺序随意
 * - 日期接受 2026-11-23 / 2026/11/23 / 2026.11.23 / Excel 日期序号（如 46389）
 * - content 里的 | 转成换行（写回时换行转回 |）
 * - 校验：id 必填唯一且为字母数字下划线连字符、title 必填、link 以 /goto/ 或 http(s):// 开头、end >= start
 */

import fs from 'node:fs';
import path from 'node:path';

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

/** 2026/11/23、2026.11.23、Excel 序号 → 2026-11-23；非法返回 null 或抛错 */
function normalizeDate(raw, column, lineNo) {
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
  throw new Error(`第 ${lineNo} 行 ${column} 日期无法识别：${value}（应为 2026-11-23 或 2026/11/23）`);
}

/** 行对象 → 标准 deal 结构（会做格式校验并抛错） */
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

export function createDeals({ csvFile }) {
  const file = path.resolve(csvFile);
  const jsonMode = file.toLowerCase().endsWith('.json');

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

  function read() {
    if (!fs.existsSync(file)) return { deals: [], exists: false };
    if (jsonMode) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const rows = Array.isArray(data) ? data : (data.DEALS || []);
      parseText(serialize(rows)); // 复用 CSV 校验规则，保证后台写出的 JSON 不会破坏前台
      return { deals: rows, exists: true };
    }
    const text = fs.readFileSync(file, 'utf8'); // 文件应为 UTF-8（带或不带 BOM）
    return { deals: parseText(text), exists: true };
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

  /** 全量保存（覆盖写） */
  function write(deals) {
    if (!Array.isArray(deals)) throw new Error('deals 必须是数组');
    // 保存前整体校验一遍（复用解析器的校验逻辑）
    const text = serialize(deals);
    parseText(text);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (jsonMode) writeJson(deals);
    else fs.writeFileSync(file, text, 'utf8');
    return deals.length;
  }

  /** 粘贴/文件导入：按 id 合并（新覆盖旧），不删已有条目 */
  function importText(text, existing = null) {
    const incoming = parseText(text, { startLine: 0 });
    const base = existing ? existing.map((d) => ({ ...d })) : read().deals;
    const byId = new Map(base.map((d) => [d.id, d]));
    for (const d of incoming) byId.set(d.id, d);
    const merged = [...byId.values()];
    write(merged);
    return { imported: incoming.length, total: merged.length };
  }

  return { read, write, importText, serialize, file };
}
