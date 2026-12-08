/**
 * import.mjs —— 后台 CSV / JSON 导入的共用解析器。
 * 只负责把文本变成对象数组；字段语义由各数据层（products / deals）自己决定。
 */

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const src = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && !cell.trim()) quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return rows;
}

/** 文本 → 对象数组：JSON（数组或 {products|deals|items:[]}）优先，否则 CSV */
export function parseRows(text) {
  const raw = String(text || '').trim().replace(/^\uFEFF/, '');
  if (!raw) return [];
  if (raw[0] === '[' || raw[0] === '{') {
    let data;
    try { data = JSON.parse(raw); }
    catch (e) { throw new Error('JSON 解析失败：' + e.message); }
    const arr = Array.isArray(data)
      ? data
      : (data.products || data.deals || data.items || data.rows || []);
    if (!Array.isArray(arr)) throw new Error('JSON 里没有 products / deals / items 数组');
    return arr.filter((x) => x && typeof x === 'object').map((x) => ({ ...x }));
  }
  const table = parseCsv(raw);
  if (table.length < 2) throw new Error('CSV 至少要表头 + 一行数据');
  const header = table[0].map((h) => String(h).trim());
  return table.slice(1).filter((r) => r.some((x) => String(x || '').trim())).map((r) => {
    const out = {};
    header.forEach((h, i) => { if (h) out[h] = String(r[i] ?? '').trim(); });
    return out;
  });
}

/** 别名取首个非空值 */
export function pick(row, keys) {
  for (const k of keys) {
    const v = row?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== '') return v;
  }
  return undefined;
}

/** "a|b,c" / ["a","b"] → 干净的字符串数组 */
export function splitList(value) {
  if (Array.isArray(value)) return value.map((x) => String(x).trim()).filter(Boolean);
  if (value === undefined || value === null || value === '') return [];
  if (typeof value === 'object') {
    try { return splitList(JSON.parse(JSON.stringify(value))); } catch { return []; }
  }
  return String(value).split(/[|,]/).map((x) => x.trim()).filter(Boolean);
}
