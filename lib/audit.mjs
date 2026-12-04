/**
 * audit.mjs —— 一行一条 JSON 的写操作日志（dataDir/audit.log）。
 * 只记谁 / 什么时候 / 改了什么，不记请求体（避免把密码写进日志）。
 */

import fs from 'node:fs';
import path from 'node:path';

export function createAudit({ dataDir }) {
  const file = path.join(path.resolve(dataDir), 'audit.log');
  return {
    file,
    write({ user = 'anonymous', action = '', project = '', detail = '' }) {
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.appendFileSync(file, JSON.stringify({
          at: new Date().toISOString(), user, project, action, detail: String(detail).slice(0, 300),
        }) + '\n', 'utf8');
      } catch { /* 日志失败不影响主流程 */ }
    },
  };
}
