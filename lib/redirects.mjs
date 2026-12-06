/**
 * redirects.mjs —— Cloudflare Workers Static Assets 的 public/_redirects 文件数据源。
 *
 * 格式：`from  to  [status]`，一行一条；`#` 开头是注释，空行原样保留。
 * 写回只替换命中的规则行（或删除该行），不动注释、顺序和别的规则；
 * 文件里没有点击统计，hits 固定 0，仅为兼容后台列表展示。
 */

import fs from 'node:fs';
import path from 'node:path';
import { writeTextAtomic } from './tsdata.mjs';

/** 解析文件：返回行数组（保留注释/空行）与规则在行数组中的下标 */
function parse(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = String(text).split(/\r?\n/);
  const rules = [];
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    // 状态码可省略（默认 301）；行尾若有 # 注释，原样保留
    const m = trimmed.match(/^(\S+)\s+(\S+)(?:\s+(\d{3}))?(?:\s*#.*)?$/);
    if (!m) return; // 不认识的行不当规则，写回时原样保留
    rules.push({ from: m[1], to: m[2], code: m[3] ? Number(m[3]) : 301, line: i, hits: 0 });
  });
  return { lines, eol, rules };
}

function publicRule(r) {
  return { from: r.from, to: r.to, code: r.code, hits: 0 };
}

function formatRule(rule, raw = '') {
  const indent = String(raw).match(/^\s*/)?.[0] || '';
  const comment = String(raw).match(/\s+#.*$/)?.[0] || '';
  return `${indent}${rule.from}  ${rule.to}  ${rule.code}${comment}`;
}

/** 保持行尾风格；原子写避免半截文件被 CF 构建读到 */
function save(file, lines, eol) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeTextAtomic(file, lines.join(eol));
}

function validate(rule) {
  const from = String(rule?.from ?? '').trim();
  const to = String(rule?.to ?? '').trim();
  const code = Number(rule?.code ?? 301);
  if (!from.startsWith('/') || /\s/.test(from)) throw new Error('from 必须以 / 开头且不含空格');
  if (!(/^https?:\/\/\S+$/i.test(to) || /^\/\S*$/.test(to))) throw new Error('to 必须是 /path 或完整 URL');
  if (!Number.isInteger(code) || code < 100 || code > 599) throw new Error('状态码必须是 100–599 的整数');
  return { from, to, code };
}

/** 静态 2000 / 动态(*）100 是 CF 的硬限制，写前挡一下 */
function checkLimits(rules) {
  const dynamic = rules.filter((r) => r.from.includes('*') || r.to.includes('*')).length;
  if (rules.length > 2000) throw new Error(`静态跳转 ${rules.length} 条，超过 Cloudflare _redirects 的 2000 条上限`);
  if (dynamic > 100) throw new Error(`带 * 的动态跳转 ${dynamic} 条，超过 Cloudflare _redirects 的 100 条上限`);
}

export function createRedirects({ file }) {
  if (!file) return null;
  const target = path.resolve(file);

  function state() {
    if (!fs.existsSync(target)) return { lines: [], eol: '\n', rules: [] };
    return parse(fs.readFileSync(target, 'utf8'));
  }

  function read() {
    const s = state();
    return { redirects: s.rules.map(publicRule), exists: fs.existsSync(target), file: target, source: 'file' };
  }

  /** 新增或按 from 覆盖一条；命中已有行时只改那一行 */
  function put(rule) {
    const clean = validate(rule);
    const s = state();
    const all = s.rules.map((r) => ({ ...r }));
    const at = all.findIndex((r) => r.from === clean.from);
    if (at >= 0) {
      all[at] = { ...all[at], ...clean };
      checkLimits(all);
      s.lines[s.rules[at].line] = formatRule(clean, s.lines[s.rules[at].line]);
    } else {
      all.push(clean);
      checkLimits(all);
      if (s.lines.length && s.lines[s.lines.length - 1] !== '') s.lines.push('');
      s.lines.push(formatRule(clean));
    }
    save(target, s.lines, s.eol);
    return clean;
  }

  /** 删除一条；注释行不动 */
  function remove(from) {
    const s = state();
    const at = s.rules.findIndex((r) => r.from === String(from));
    if (at < 0) return false;
    s.lines[s.rules[at].line] = null;
    save(target, s.lines.filter((line) => line !== null), s.eol);
    return true;
  }

  /** 全量写回：先摘掉所有旧规则行，再把提交列表追加到末尾（注释保留） */
  function write(rules) {
    if (!Array.isArray(rules)) throw new Error('redirects 必须是数组');
    const clean = rules.map(validate);
    const seen = new Set();
    for (const r of clean) {
      if (seen.has(r.from)) throw new Error(`跳转来源重复：${r.from}`);
      seen.add(r.from);
    }
    checkLimits(clean);
    const s = state();
    const ruleLines = new Set(s.rules.map((r) => r.line));
    const out = s.lines.filter((_, i) => !ruleLines.has(i));
    while (out.length && out[out.length - 1] === '') out.pop();
    if (out.length) out.push('');
    for (const r of clean) out.push(formatRule(r));
    save(target, out, s.eol);
    return clean.length;
  }

  function describe() {
    return { source: 'file', file: target, rules: state().rules.length };
  }

  return { read, put, remove, write, describe, file: target };
}
