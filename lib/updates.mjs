/**
 * 后台自更新：检查 GitHub Releases + 自动更新设置。
 *
 * 设计约束：
 * - 仓库是私有的，令牌只从环境变量读（INTENCE_UPDATE_TOKEN > GITHUB_TOKEN），不落盘、不回传前端。
 * - 结果内存缓存 10 分钟，避免每次打开后台都打 GitHub；force=1 可强制刷新。
 * - 任何失败（没令牌 / 网络 / 404）都降级成带 error 的正常响应，不让后台打不开。
 * - 这里只做「检查」和「设置」，真正升级由主机 scripts/self-update.sh 执行。
 */

import fs from 'node:fs';

const DEFAULT_REPO = 'taopie1006/intence';
const DEFAULT_CACHE_MS = 10 * 60 * 1000;

/** 0.5.10 > 0.5.9；忽略 v 前缀与 -beta 之类的后缀 */
export function cleanVersion(v) {
  return String(v || '').trim().replace(/^v/i, '').split(/[-+]/)[0];
}

/** a > b 返回 1，a < b 返回 -1，相等返回 0 */
export function compareVersions(a, b) {
  const pa = cleanVersion(a).split('.').map((x) => Number.parseInt(x, 10) || 0);
  const pb = cleanVersion(b).split('.').map((x) => Number.parseInt(x, 10) || 0);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

export function createUpdater(options = {}) {
  const repo = options.repo || process.env.INTENCE_REPO || DEFAULT_REPO;
  const tokenEnvs = options.tokenEnvs || ['INTENCE_UPDATE_TOKEN', 'GITHUB_TOKEN'];
  const cacheMs = Number.isFinite(options.cacheMs) ? options.cacheMs : DEFAULT_CACHE_MS;
  const fetchImpl = options.fetchImpl || fetch;
  const now = options.now || Date.now;
  let cache = null;

  function token() {
    for (const name of tokenEnvs) {
      const value = String(process.env[name] || '').trim();
      if (value) return value;
    }
    return '';
  }

  function compare(release, current, cached) {
    const latest = cleanVersion(release.tag);
    return {
      current: String(current || ''),
      latest,
      available: Boolean(latest) && compareVersions(latest, current) > 0,
      tag: release.tag,
      name: release.name || release.tag,
      body: release.body || '',
      publishedAt: release.publishedAt || '',
      url: release.url || `https://github.com/${repo}/releases`,
      repo,
      checkedAt: new Date(now()).toISOString(),
      cached: Boolean(cached),
      error: null,
    };
  }

  function fail(message, current = '') {
    return {
      current: String(current || ''), latest: '', available: false,
      tag: '', name: '', body: '', publishedAt: '', url: `https://github.com/${repo}/releases`,
      repo, checkedAt: new Date(now()).toISOString(),
      cached: Boolean(cache), error: message,
    };
  }

  async function check({ force = false, current = '' } = {}) {
    const fresh = cache && (now() - cache.at) < cacheMs;
    if (cache && !force && fresh) return compare(cache.data, current, true);

    const t = token();
    if (!t) return fail(`未配置 GitHub 令牌（${tokenEnvs.join(' / ')}），无法检查更新`, current);

    let res;
    try {
      res = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: {
          Authorization: `Bearer ${t}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        signal: AbortSignal.timeout(8000),
      });
    } catch (e) {
      return fail('GitHub 请求失败：' + (e?.message || String(e)), current);
    }
    if (!res.ok) {
      let detail = '';
      try { detail = String((await res.json())?.message || ''); } catch { /* 忽略 */ }
      return fail(`GitHub API ${res.status}${detail ? ': ' + detail : ''}`, current);
    }
    try {
      const j = await res.json();
      const data = {
        tag: String(j.tag_name || ''),
        name: String(j.name || j.tag_name || ''),
        body: String(j.body || ''),
        publishedAt: String(j.published_at || ''),
        url: String(j.html_url || ''),
      };
      cache = { at: now(), data };
      return compare(data, current, false);
    } catch (e) {
      return fail('解析 GitHub 响应失败：' + (e?.message || String(e)), current);
    }
  }

  return { check, repo, tokenConfigured: () => Boolean(token()) };
}

/** 自动更新开关：存安装目录（本地项目根 / 主机 shared/），升级版本不覆盖。
 *  主机 shared/ 目录对运行用户只读，需预建 updates.json 并属主 intence:nogroup。 */
export function createUpdateSettings({ file, fsImpl = fs }) {
  function read() {
    try {
      const j = JSON.parse(fsImpl.readFileSync(file, 'utf8'));
      return { autoUpdate: j.autoUpdate === true };
    } catch {
      return { autoUpdate: false };
    }
  }
  function save(value) {
    const next = { autoUpdate: value?.autoUpdate === true };
    // 主机 shared/ 目录对 intence 用户不可写：原地写预建好的文件，不用 tmp+rename。
    fsImpl.writeFileSync(file, JSON.stringify(next, null, 2) + '\n');
    return next;
  }
  return { read, save, file };
}
