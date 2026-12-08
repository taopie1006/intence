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

/**
 * 一键升级通道（后台只投递请求，root 侧执行）。
 *
 * 为什么不在进程里升级：后台以非 root 运行，写不了 releases/、切不了 current 软链、chown 不了、
 * 也 restart 不了自己的 systemd 单元；自己重启还会把正在处理的这条请求一起杀掉。
 * 所以后台只把请求写进安装目录下预建的 update-request.json，主机上的 systemd path 单元
 * 一看到文件出现就用 root 跑 self-update.sh，结果回写 update-status.json（root 写、后台只读）。
 * 服务重启那几秒接口会短暂不可用，属预期，前端按「重启中」继续轮询。
 */
export function createUpdateChannel({ requestFile, statusFile, fsImpl = fs, now = Date.now, maxLog = 6000 } = {}) {
  const ID_RE = /^[a-z0-9][a-z0-9-]{5,63}$/i;
  const VER_RE = /^[0-9]+\.[0-9]+\.[0-9]+$/;
  const RUNNING_TTL = 20 * 60 * 1000;

  function readJson(file) {
    try { return JSON.parse(fsImpl.readFileSync(file, 'utf8')); } catch { return null; }
  }

  /** 通道是否装好：请求文件存在且运行用户可写（安装脚本预建并改属主） */
  function installed() {
    try { fsImpl.accessSync(requestFile, fs.constants.W_OK); return true; } catch { return false; }
  }

  function tail(text) {
    const s = String(text || '');
    return s.length > maxLog ? s.slice(-maxLog) : s;
  }

  /** 当前通道状态：请求是否排队、上次执行到哪一步、日志尾部。
   *  请求文件常驻（占位 id 为空），靠改写触发 PathModified；
   *  所以「排队」= 请求 id 与状态文件里的 id 不一致（还没被处理过）。 */
  function status() {
    const st = readJson(statusFile);
    const req = readJson(requestFile);
    const reqId = req && typeof req === 'object' ? String(req.id || '') : '';
    const stId = st && typeof st === 'object' ? String(st.id || '') : '';
    const started = st && st.startedAt ? Date.parse(st.startedAt) : NaN;
    const fresh = Number.isFinite(started) && now() - started < RUNNING_TTL;
    const running = Boolean(st && st.state === 'running' && fresh && (!reqId || reqId === stId));
    return {
      installed: installed(),
      queued: Boolean(reqId && reqId !== stId),
      request: reqId ? req : null,
      status: st && typeof st === 'object' ? st : null,
      running,
      log: tail(st?.log),
    };
  }

  /** 投递升级请求：校验版本、拒绝降级、防重复 */
  function request(target, { user = '', version = '' } = {}) {
    if (!installed()) {
      return { error: '升级通道未安装：请在主机执行 scripts/install-update-channel.sh 后再用' };
    }
    const ver = cleanVersion(target);
    if (!VER_RE.test(ver)) return { error: '版本号不合法：' + String(target || '') };
    const current = cleanVersion(version);
    if (current && compareVersions(ver, current) <= 0) {
      return { error: `目标 v${ver} 不比当前 v${current} 新，拒绝升级` };
    }
    const prev = status();
    if (prev.running) return { error: '上一次升级还在执行，请稍后再试' };
    if (prev.queued && cleanVersion(prev.request?.target) === ver) {
      return { ok: true, queued: true, id: prev.request.id, target: prev.request.target };
    }
    const id = `${now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    if (!ID_RE.test(id)) return { error: '请求编号生成失败' };
    const payload = {
      id,
      target: 'v' + ver,
      requestedAt: new Date(now()).toISOString(),
      requestedBy: String(user || ''),
    };
    try {
      // shared/ 对运行用户不可写：只原地覆盖预建好的文件，绝不 tmp+rename
      fsImpl.writeFileSync(requestFile, JSON.stringify(payload, null, 2) + '\n');
    } catch (e) {
      return { error: '写入升级请求失败：' + (e?.message || String(e)) };
    }
    return { ok: true, id, target: payload.target };
  }

  return { installed, status, request, requestFile, statusFile };
}
