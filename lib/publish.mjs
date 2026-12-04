/**
 * 发布链路 —— 把主机后台已经写好的内容文件一次性提交到项目 GitHub 仓库。
 *
 * 不在这里重新生成内容，也不读取运行时数据（store.json / users.json / 草稿）。
 * 通过 Git tree 的 blob sha 做差异比对：本地目录是主机后台编辑后的当前值，
 * GitHub main 是已发布值；有差异的文件一次 commit，触发一次 CI。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const CONTENT_KEYS = ['site', 'categories', 'tags', 'deals', 'tools', 'products', 'promos', 'pages', 'systemPages'];
const MAX_FILES = 1000;
const MAX_BYTES = 80 * 1024 * 1024;

/** 项目 .gitattributes 设了 text=auto，GitHub 存的是 LF；提交前必须按 Git 的 clean 规则归一化 */
function blobContent(buf, text) {
  return text ? Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8') : buf;
}

function gitBlobSha(buf, text) {
  const content = blobContent(buf, text);
  return crypto.createHash('sha1')
    .update(`blob ${content.length}\0`)
    .update(content)
    .digest('hex');
}

function posix(p) {
  return String(p).replace(/\\/g, '/').replace(/^\/+/, '');
}

function walk(dir, base = '') {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  for (const e of entries) {
    const rel = base ? `${base}/${e.name}` : e.name;
    // dir 已经是当前递归层级，不能再把 base 拼一遍，否则 uploads/2026/2026/12 会 ENOENT
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full, rel));
    else if (e.isFile() && !e.name.startsWith('.') && !e.name.endsWith('.tmp')) out.push({ full, rel });
  }
  return out;
}

/**
 * @param {object} cfg {
 *   github: createGithub 实例,
 *   dataDir, contentFiles: [{ local, repo, label }],
 *   articleDir, articleRepoDir,
 *   uploadDir, uploadRepoDir, includeUploads,
 *   owner, repo
 * }
 */
export function createPublisher(cfg) {
  if (!cfg?.github) throw new Error('发布需要 GitHub 客户端');

  function candidates(includeUploads = cfg.includeUploads === true) {
    const out = [];
    const seen = new Set();
    const add = (local, repo, label, text = true) => {
      if (!local || !fs.existsSync(local) || !fs.statSync(local).isFile()) return;
      const repoPath = posix(repo);
      if (!repoPath || seen.has(repoPath)) return;
      seen.add(repoPath);
      const buf = fs.readFileSync(local);
      out.push({ local, repo: repoPath, label, text, sha: gitBlobSha(buf, text), bytes: buf.length });
    };

    // 显式传入优先；否则按 dataFiles 约定自动推导 data/<key>.json
    if (Array.isArray(cfg.contentFiles) && cfg.contentFiles.length) {
      for (const f of cfg.contentFiles) add(f.local, f.repo, f.label || f.repo);
    } else if (cfg.dataDir) {
      for (const key of CONTENT_KEYS) {
        const local = path.join(cfg.dataDir, `${key}.json`);
        add(local, `data/${key}.json`, key);
      }
    }

    if (cfg.articleDir) {
      const articleRepoDir = posix(cfg.articleRepoDir || 'src/content/articles');
      for (const { full, rel } of walk(cfg.articleDir)) {
        if (rel.toLowerCase().endsWith('.md')) add(full, `${articleRepoDir}/${rel}`, 'articles');
      }
    }

    if (includeUploads && cfg.uploadDir) {
      const uploadRepoDir = posix(cfg.uploadRepoDir || 'public/wp-content/uploads');
      for (const { full, rel } of walk(cfg.uploadDir)) add(full, `${uploadRepoDir}/${rel}`, 'uploads', false);
    }
    return out;
  }

  async function publish({ dryRun = false, includeUploads } = {}) {
    const tree = await cfg.github.getTree();
    if (tree.truncated) throw new Error('GitHub tree 返回不完整，拒绝发布，避免漏掉文件');
    if (!tree.files || typeof tree.files !== 'object') throw new Error('GitHub tree 格式异常');

    const all = candidates(includeUploads === undefined ? undefined : includeUploads);
    const changed = all.filter((f) => tree.files[f.repo] !== f.sha);
    const groups = {};
    for (const f of changed) groups[f.label] = (groups[f.label] || 0) + 1;
    const bytes = changed.reduce((n, f) => n + f.bytes, 0);
    const preview = changed.slice(0, 50).map((f) => f.repo);

    if (dryRun) {
      return { ok: true, dryRun: true, scanned: all.length, changed: changed.length, groups, bytes, files: preview };
    }
    if (!changed.length) {
      return { ok: true, unchanged: true, scanned: all.length, changed: 0, groups: {}, bytes: 0, files: [] };
    }
    if (changed.length > MAX_FILES) {
      throw new Error(`待发布文件 ${changed.length} 个，超过安全上限 ${MAX_FILES}；请先用预览核对`);
    }
    if (bytes > MAX_BYTES) {
      throw new Error(`待发布内容 ${(bytes / 1024 / 1024).toFixed(1)}MB，超过安全上限 ${MAX_BYTES / 1024 / 1024}MB`);
    }

    const files = changed.map((f) => ({
      path: f.repo,
      base64: blobContent(fs.readFileSync(f.local), f.text).toString('base64'),
    }));
    const committed = await cfg.github.commitFiles(
      files,
      `intence: 发布 ${changed.length} 个内容文件（${Object.keys(groups).join('/')}）`,
    );
    const sha = String(committed?.sha || '');
    return {
      ok: true,
      dryRun: false,
      unchanged: false,
      scanned: all.length,
      changed: changed.length,
      groups,
      bytes,
      files: preview,
      sha,
      url: sha && cfg.owner && cfg.repo ? `https://github.com/${cfg.owner}/${cfg.repo}/commit/${sha}` : '',
    };
  }

  return { publish, candidates };
}
