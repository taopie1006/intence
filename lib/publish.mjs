/**
 * 发布链路 —— 把主机后台已经写好的内容文件提交到项目 GitHub 仓库。
 *
 * 只提交「后台相对发布基线改过」的文件：主机工作副本可能落后于线上（仓库在
 * 别处直接 push 过），不能拿陈旧副本整批覆盖线上；线上的变化也不驱动后台发布。
 * 基线存 dataDir/.publish-baseline.json，记录每个仓库路径上次同步时的本地 / 线上
 * blob sha；首次发布只建立基线不提交；后台与线上都改过同一文件时拒绝发布。
 *
 * 不在这里重新生成内容，也不读取运行时数据（store.json / users.json / 草稿）。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const CONTENT_KEYS = ['site', 'categories', 'tags', 'deals', 'tools', 'products', 'promos', 'pages', 'systemPages'];
const MAX_FILES = 1000;
const MAX_BYTES = 80 * 1024 * 1024;
const BASELINE_FILE = '.publish-baseline.json';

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

/** GitHub 上历史 API 提交可能存了 CRLF blob（绕过 git 归一化）：原始哈希也算同一内容 */
function shaMatches(remoteSha, f) {
  return Boolean(remoteSha) && (remoteSha === f.sha || remoteSha === f.rawSha);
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
  if (!cfg.dataDir) throw new Error('发布需要 dataDir（用于保存发布基线）');

  const baselinePath = path.join(cfg.dataDir, BASELINE_FILE);

  function candidates(includeUploads = cfg.includeUploads === true) {
    const out = [];
    const seen = new Set();
    const add = (local, repo, label, text = true) => {
      if (!local || !fs.existsSync(local) || !fs.statSync(local).isFile()) return;
      const repoPath = posix(repo);
      if (!repoPath || seen.has(repoPath)) return;
      seen.add(repoPath);
      const buf = fs.readFileSync(local);
      out.push({ local, repo: repoPath, label, text, sha: gitBlobSha(buf, text), rawSha: gitBlobSha(buf, false), bytes: buf.length });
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

  function loadBaseline() {
    try {
      const parsed = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null; // 基线不存在或读坏：按首次处理
    }
  }

  function saveBaseline(baseline) {
    fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2) + '\n', 'utf8');
  }

  async function publish({ dryRun = false, includeUploads } = {}) {
    const tree = await cfg.github.getTree();
    if (tree.truncated) throw new Error('GitHub tree 返回不完整，拒绝发布，避免漏掉文件');
    if (!tree.files || typeof tree.files !== 'object') throw new Error('GitHub tree 格式异常');

    const all = candidates(includeUploads === undefined ? undefined : includeUploads);
    const remoteSha = (repo) => (typeof tree.files[repo] === 'string' ? tree.files[repo] : '');

    const baseline = loadBaseline();
    if (!baseline) {
      // 首次发布：只把当前后台内容与线上状态记为基线，不提交任何文件。
      if (dryRun) {
        return { ok: true, dryRun: true, scanned: all.length, changed: 0, groups: {}, bytes: 0, files: [],
          message: '发布基线不存在：正式发布一次会先建立基线（本次不提交）。' };
      }
      const seed = {};
      for (const f of all) seed[f.repo] = { localSha: f.sha, localRawSha: f.rawSha, remoteSha: remoteSha(f.repo) };
      saveBaseline(seed);
      return { ok: true, baselineCreated: true, dryRun: false, scanned: all.length, changed: 0, groups: {}, bytes: 0, files: [],
        message: '已建立发布基线（记录当前后台内容与线上状态），本次不提交；之后只提交后台改过的文件。' };
    }

    // 后台改过的文件：工作副本与基线不一致（基线里没有的路径按新增处理）。
    const edited = all.filter((f) => {
      const b = baseline[f.repo];
      if (!b) return true;
      return b.localSha !== f.sha && b.localRawSha !== f.rawSha;
    });
    // 冲突：后台改过的文件在线上也变了（仓库被其它途径 push 过），拒绝发布以免覆盖线上。
    const conflicts = edited.filter((f) => {
      const b = baseline[f.repo];
      if (!b || !b.remoteSha) return false;
      const gh = remoteSha(f.repo);
      return gh && gh !== b.remoteSha && !shaMatches(gh, f);
    });
    if (conflicts.length) {
      const list = conflicts.slice(0, 30).map((f) => f.repo).join(', ');
      throw new Error(`发布被拒绝：${conflicts.length} 个文件后台与线上都有改动（${list}）。请先在后台同步线上最新版本，或联系站点管理员处理，避免覆盖线上内容。`);
    }
    // 只提交后台改过、且与线上不同的文件；线上已与后台内容一致时无需重复提交。
    const changed = edited.filter((f) => !shaMatches(remoteSha(f.repo), f));
    for (const f of changed) f.useRaw = remoteSha(f.repo) === f.rawSha;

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
      base64: (f.useRaw ? fs.readFileSync(f.local) : blobContent(fs.readFileSync(f.local), f.text)).toString('base64'),
    }));
    const committed = await cfg.github.commitFiles(
      files,
      `intence: 发布 ${changed.length} 个内容文件（${Object.keys(groups).join('/')}）`,
    );
    const sha = String(committed?.sha || '');
    // 提交成功：把本次写入的本地 / 线上 sha 推进到基线。
    for (const f of changed) {
      baseline[f.repo] = { localSha: f.sha, localRawSha: f.rawSha, remoteSha: f.useRaw ? f.rawSha : f.sha };
    }
    saveBaseline(baseline);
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
