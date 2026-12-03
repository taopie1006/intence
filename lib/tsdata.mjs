/**
 * tsdata.mjs —— 读取 / 替换 Astro 项目 TS 数据文件里的纯数据字面量。
 *
 * 这些文件（site.ts / tags.ts / promos.ts / categories.ts）都是「固定样板 + 数据字面量」：
 * Intence 只替换 const XXX = ... 里的数据，注释、interface、导出函数原样保留。
 * 字面量允许 TS 风格：key 不加引号、单引号、尾逗号、块注释，解析时统一规整成 JSON。
 */

import fs from 'node:fs';
import path from 'node:path';

/** 从 start 处的 [ 或 { 找到配对结束位置，跳过字符串字面量 */
function bracketEnd(text, start) {
  const open = text[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inStr = null;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  throw new Error(`括号不配对：${open} 没有找到对应的 ${close}`);
}

/** 定位 const NAME = 后面的数据字面量，返回 [start, end) */
export function literalBounds(text, name) {
  const re = new RegExp(`(?:export\\s+)?const\\s+${name}\\b[^=]*?=\\s*`);
  const m = re.exec(text);
  if (!m) throw new Error(`数据文件里没有找到 const ${name}`);
  const start = m.index + m[0].length;
  if (text[start] !== '[' && text[start] !== '{') {
    throw new Error(`const ${name} 不是 { } 或 [ ] 数据字面量`);
  }
  return [start, bracketEnd(text, start)];
}

/** TS 风格对象/数组字面量 → JSON.parse 能接受的形式 */
function toJsonLiteral(src) {
  let out = '';
  let inStr = null;
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (inStr) {
      out += ch;
      if (ch === '\\') { out += src[i + 1] ?? ''; i += 2; continue; }
      if (ch === inStr) inStr = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; out += ch; i++; continue; }
    if (ch === '/' && src[i + 1] === '/') {
      i += 2;
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_$]/.test(src[j])) j++;
      let k = j;
      while (k < src.length && /\s/.test(src[k])) k++;
      if (src[k] === ':') {
        out += `"${src.slice(i, j)}"${src.slice(j, k)}`;
        i = k;
        continue;
      }
      out += src.slice(i, j);
      i = j;
      continue;
    }
    if (ch === ',') {
      let k = i + 1;
      while (k < src.length && /\s/.test(src[k])) k++;
      if (src[k] === '}' || src[k] === ']') { i = k; continue; }
    }
    out += ch;
    i++;
  }
  return out;
}

/** 读取 const NAME = {…} / […] 的值（返回普通 JS 对象/数组） */
export function readLiteral(text, name) {
  const [start, end] = literalBounds(text, name);
  try { return JSON.parse(toJsonLiteral(text.slice(start, end))); }
  catch (e) { throw new Error(`解析 const ${name} 失败：${e.message}`); }
}

/** 替换 const NAME = … 的数据部分，其余文件内容和注释不动 */
export function replaceLiteral(text, name, value) {
  const [start, end] = literalBounds(text, name);
  return text.slice(0, start) + JSON.stringify(value, null, 2) + text.slice(end);
}

/** 只改对象最外层的几个字段值，保留 SITE 里的注释与字段顺序 */
export function updateObjectFields(text, name, fields) {
  const [start, end] = literalBounds(text, name);
  let lines = text.slice(start, end).split('\n');
  for (const [key, value] of Object.entries(fields)) {
    const next = JSON.stringify(value);
    const at = lines.findIndex((line) => new RegExp(`^\\s*${key}\\s*:`).test(line));
    if (at >= 0) {
      // 值可能换行（description:\n  "..."），找到这一字段结束的那一行整段替换
      let until = at;
      while (until < lines.length - 1 && !/[},]\s*$/.test(lines[until])) until++;
      const indent = (lines[at].match(/^\s*/) || [''])[0];
      lines.splice(at, until - at + 1, `${indent}${key}: ${next},`);
    } else {
      const last = lines.length - 1;
      lines[last] = lines[last].replace(/,?(\s*\}\s*)$/, `,\n  ${key}: ${next}\n}`);
    }
  }
  return text.slice(0, start) + lines.join('\n') + text.slice(end);
}

export function readText(file) {
  return fs.readFileSync(path.resolve(file), 'utf8');
}

/** 临时文件 + 原子重命名，避免写一半被构建进程读到坏文件 */
export function writeTextAtomic(file, text) {
  const full = path.resolve(file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const tmp = `${full}.intence-${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, full);
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* 已 rename */ }
  }
}
