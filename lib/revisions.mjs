/**
 * revisions.mjs —— 保存前快照 / 历史列表 / 原文 / 回滚。
 *
 * 快照存 dataDir/revisions/<type>/<slug>/<ISO时间>.<ext>，每个 slug 最近 20 份。
 * 回滚本身也会先存一份当前版，所以回滚操作同样可追溯。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const KEEP = 20;
const safe = (s) => String(s ?? '').replace(/[\\/:*?"<>|]/g, '_').slice(0, 100) || 'untitled';
const ID_RE = /^[0-9A-Za-z_.-]+$/;

export function createRevisions({ dataDir }) {
  const root = path.join(path.resolve(dataDir), 'revisions');
  const dirFor = (type, slug) => path.join(root, safe(type), safe(slug));

  function snapshot(type, slug, content, ext = 'md') {
    if (content === undefined || content === null || content === '') return null;
    const dir = dirFor(type, slug);
    fs.mkdirSync(dir, { recursive: true });
    const id = `${new Date().toISOString().replace(/:/g, '-')}-${crypto.randomBytes(3).toString('hex')}`;
    const file = path.join(dir, `${id}.${ext === 'json' ? 'json' : 'md'}`);
    fs.writeFileSync(file, String(content), 'utf8');
    const old = fs.readdirSync(dir).filter((n) => n.endsWith('.md') || n.endsWith('.json')).sort();
    while (old.length > KEEP) {
      try { fs.unlinkSync(path.join(dir, old.shift())); } catch { /* 已删 */ }
    }
    return { id, createdAt: id.slice(0, 23).replace(/-/g, (m, i) => (i === 10 || i === 13 ? ':' : m)), file };
  }

  function list(type, slug) {
    const dir = dirFor(type, slug);
    let names;
    try { names = fs.readdirSync(dir).filter((n) => ID_RE.test(n) && /\.(md|json)$/.test(n)); }
    catch { return []; }
    return names.sort().reverse().map((name) => {
      let st;
      try { st = fs.statSync(path.join(dir, name)); } catch { return null; }
      return { id: name.replace(/\.(md|json)$/, ''), ext: name.split('.').pop(), bytes: st.size };
    }).filter(Boolean);
  }

  function read(type, slug, id) {
    if (!ID_RE.test(String(id || ''))) throw new Error('历史版本 id 不合法');
    const dir = dirFor(type, slug);
    const file = path.join(dir, `${id}.md`);
    const alt = path.join(dir, `${id}.json`);
    const hit = fs.existsSync(file) ? file : (fs.existsSync(alt) ? alt : null);
    if (!hit || !hit.startsWith(dir + path.sep)) throw new Error('历史版本不存在');
    return { id, ext: hit.split('.').pop(), content: fs.readFileSync(hit, 'utf8') };
  }

  return { snapshot, list, read, dir: root };
}
