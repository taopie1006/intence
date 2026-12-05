/**
 * codes.mjs —— 站点自建代码配置（data/code.json）。
 *
 * 与站点信息分开：这里只放要原样输出到前台 HTML 的代码片段，
 * 目前分三类：统计脚本（head）、头部代码（meta/link 等）、底部脚本（body 末尾）。
 * 以后要加新位置，只需在 KEYS 里加键，并在前后台各加一个 Tab。
 */

import fs from 'node:fs';
import path from 'node:path';
import { writeTextAtomic } from './tsdata.mjs';

const KEYS = ['statsCode', 'headCode', 'bodyCode'];

function blank() {
  const out = {};
  for (const key of KEYS) out[key] = '';
  return out;
}

export function createCodes({ file }) {
  if (!file) throw new Error('代码配置数据层需要 file');
  const target = path.resolve(file);

  function read() {
    let data = {};
    try {
      data = JSON.parse(fs.readFileSync(target, 'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT') return { values: blank(), file: target };
      throw new Error(`读取代码配置失败 ${path.basename(target)}：${e.message}`);
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error(`代码配置格式不对：${path.basename(target)}`);
    }
    const values = blank();
    for (const key of KEYS) values[key] = String(data[key] ?? '');
    return { values, file: target };
  }

  function write(values) {
    const out = blank();
    for (const key of KEYS) out[key] = String(values?.[key] ?? '');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    writeTextAtomic(target, JSON.stringify(out, null, 2) + '\n');
    return { values: out, file: target };
  }

  return { read, write, keys: KEYS, file: target };
}
