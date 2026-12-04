/**
 * GitHub Contents API 客户端 —— 从 qingsong-astro/src/lib/github-api.ts 搬来。
 * 改成配置驱动：每个项目自己的 owner/repo/branch/token，不硬编码。
 * token 只从 process.env 读，永不写日志或响应。
 */

const encPath = (p) => String(p).split('/').map((s) => encodeURIComponent(s)).join('/');

/**
 * @param {object} cfg { owner, repo, branch, token }
 */
export function createGithub(cfg) {
  const OWNER = cfg.owner, REPO = cfg.repo, BRANCH = cfg.branch || 'main';
  const API_ROOT = `https://api.github.com/repos/${OWNER}/${REPO}`;
  // token 优先级：项目配置里指定环境变量名 > 全局 GITHUB_TOKEN
  function token() {
    const name = cfg.tokenEnv || 'GITHUB_TOKEN';
    return String(process.env[name] || process.env.GITHUB_TOKEN || '').trim();
  }

  async function apiRequest(fullPath, init = {}) {
    const t = token();
    if (!t) throw new Error(`未配置 GitHub token（环境变量 ${cfg.tokenEnv || 'GITHUB_TOKEN'}）`);
    let res;
    try {
      res = await fetch(`${API_ROOT}/${fullPath}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${t}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
          ...(init.headers || {}),
        },
      });
    } catch (e) {
      throw new Error('GitHub 请求失败：' + e.message);
    }
    if (!res.ok) {
      let detail = '';
      try {
        const j = await res.json();
        detail = j?.message ? String(j.message) : '';
      } catch { detail = await res.text().catch(() => ''); }
      const err = new Error(`GitHub API ${res.status}: ${detail || res.statusText}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  const request = (p, init) => apiRequest(`contents/${encPath(p)}`, init);

  /** 递归读取分支 tree，用于一次请求拿到全部路径与 blob sha（发布差异比对） */
  async function getTree() {
    const data = await apiRequest(`git/trees/${encodeURIComponent(BRANCH)}?recursive=1`);
    const files = {};
    for (const item of Array.isArray(data?.tree) ? data.tree : []) {
      if (item.type === 'blob' && item.path) files[item.path] = String(item.sha || '');
    }
    return {
      sha: String(data?.sha || ''),
      truncated: Boolean(data?.truncated),
      files,
      count: Object.keys(files).length,
    };
  }

  async function getTextFile(p) {
    try {
      const data = await apiRequest(`contents/${encPath(p)}?ref=${encodeURIComponent(BRANCH)}`);
      if (typeof data?.content !== 'string' || data.encoding !== 'base64') return null;
      return {
        path: p,
        sha: String(data.sha),
        content: Buffer.from(data.content.replace(/\s/g, ''), 'base64').toString('utf8'),
        htmlUrl: String(data.html_url || ''),
      };
    } catch (e) {
      if (String(e.message).includes('404')) return null;
      throw e;
    }
  }

  async function putTextFile(p, content, message, sha) {
    const data = await request(p, {
      method: 'PUT',
      body: JSON.stringify({
        message,
        content: Buffer.from(content, 'utf8').toString('base64'),
        branch: BRANCH,
        ...(sha ? { sha } : {}),
      }),
    });
    return { sha: String(data?.content?.sha || ''), htmlUrl: String(data?.content?.html_url || '') };
  }

  async function deleteFile(p, message, sha) {
    await request(p, { method: 'DELETE', body: JSON.stringify({ message, sha, branch: BRANCH }) });
  }

  /** 一次 commit 提交多个文件（Git Data API），只触发一次 CI */
  async function commitFiles(files, message) {
    if (!files.length) throw new Error('没有待提交的文件');
    const ref = await apiRequest(`git/ref/heads/${BRANCH}`);
    const headSha = String(ref?.object?.sha || '');
    if (!headSha) throw new Error('读取分支 HEAD 失败');
    const head = await apiRequest(`git/commits/${headSha}`);
    const baseTree = String(head?.tree?.sha || '');
    if (!baseTree) throw new Error('读取分支 tree 失败');
    const entries = [];
    const shas = {};
    for (const f of files) {
      const blob = await apiRequest('git/blobs', {
        method: 'POST',
        body: JSON.stringify({ content: f.base64.replace(/\s/g, ''), encoding: 'base64' }),
      });
      const blobSha = String(blob?.sha || '');
      if (!blobSha) throw new Error(`创建 blob 失败：${f.path}`);
      entries.push({ path: f.path, mode: '100644', type: 'blob', sha: blobSha });
      shas[f.path] = blobSha;
    }
    const tree = await apiRequest('git/trees', {
      method: 'POST',
      body: JSON.stringify({ base_tree: baseTree, tree: entries }),
    });
    const newTreeSha = String(tree?.sha || '');
    if (!newTreeSha) throw new Error('创建 tree 失败');
    const commit = await apiRequest('git/commits', {
      method: 'POST',
      body: JSON.stringify({ message, tree: newTreeSha, parents: [headSha] }),
    });
    const commitSha = String(commit?.sha || '');
    if (!commitSha) throw new Error('创建 commit 失败');
    await apiRequest(`git/refs/heads/${BRANCH}`, {
      method: 'PATCH', body: JSON.stringify({ sha: commitSha, force: false }),
    });
    return { sha: commitSha, shas };
  }

  function describe() {
    return {
      repo: `${OWNER}/${REPO}`, branch: BRANCH,
      tokenConfigured: Boolean(token()),
    };
  }

  return { getTree, getTextFile, putTextFile, deleteFile, commitFiles, describe, token };
}
