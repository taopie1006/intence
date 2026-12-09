/**
 * housescenery 的 D1 数据源适配层。
 *
 * 对外实现 lib/store.mjs 中被 /api/admin/* 用到的那部分接口，让后台界面不用
 * 关心数据来自 store.json 还是 Cloudflare D1。表结构与 housescenery
 * src/worker/db.ts、links.ts 一致：
 *   comments     评论（key 用 c_<id>）
 *   messages     联系表单留言（/api/contact 落库，status: new | read | spam）
 *   likes        点赞（每个访客一行，后台只读聚合统计，不经 Worker）
 *   manual_links 人工短链（Intence 的「联盟」）；campaign / link_status 界面不显示，保存时保留
 *   link_hits    短链点击数（/go 联盟跳转，后台只读统计）
 *   not_found    404 上报（按 path 聚合后展示）
 *
 * 跳转规则在 D1 里没有对应表（/go 走 manual_links），项目清单里不开放这一项。
 */

import crypto from 'node:crypto';
import { isExcluded, normalizeRules, validRule, cleanRule } from './admin-ips.mjs';
import { isTrackablePath, isJunkReferrer, deadPathsByDay, isDeadPathOn } from './visit-filter.mjs';
import { createDatasets } from './datasets.mjs';

const MAX_NOTFOUNDS = 3000;
const SLUG_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/;
const __ownerEmailHash = (v) => crypto.createHash('sha256').update(String(v || '').trim().toLowerCase()).digest('hex');
const OWNER_LEGACY_EMAIL = 'cbbf7bf5344fa5fde4b23fa2c16c2990ce966d28dae589c16c85d22695c51f4b';

function splitCsvLine(line) {
  const out = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { out.push(cell); cell = ''; }
    else cell += c;
  }
  out.push(cell);
  return out;
}

function parseCsv(text) {
  const lines = String(text).split(/\r?\n/)
    .map((l) => l.replace(/^\uFEFF/, '').trim())
    .filter((l) => l && !l.startsWith('#'));
  if (!lines.length) return {};
  let col = { slug: 0, url: 1, title: 2, note: 3 };
  const head = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  if (head.includes('slug') && (head.includes('url') || head.includes('target_url'))) {
    lines.shift();
    const at = (...names) => {
      for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; }
      return -1;
    };
    col = { slug: at('slug'), url: at('url', 'target_url'), title: at('title'), note: at('note', 'notes') };
  }
  const links = {};
  for (const line of lines) {
    const cells = splitCsvLine(line);
    const slug = String(cells[col.slug] ?? '').trim().replace(/^\/+|\/+$/g, '');
    const url = String(cells[col.url] ?? '').trim();
    if (!slug || !/^https?:\/\//.test(url)) continue;
    links[slug] = {
      title: col.title >= 0 ? String(cells[col.title] ?? '').trim() : '',
      note: col.note >= 0 ? String(cells[col.note] ?? '').trim() : '',
      url,
    };
  }
  return links;
}

export function createD1Store(d1, options = {}) {
  // 访客清洗规则和 JSON 数据源共用；站点身份由项目配置注入，不写死在代码里。
  const OWN_HOSTS = Array.isArray(options.ownHosts) ? options.ownHosts : [];
  const BLOCKED_REFERRERS = Array.isArray(options.blockedReferrers) ? options.blockedReferrers : [];
  // 通用数据集（清单 kind=dataset）：定义与 SQL 都在 lib/datasets.mjs
  const datasets = createDatasets({ d1, ownHosts: OWN_HOSTS });
  // ---------------- 评论 ----------------
  const commentId = (key) => String(key || '').replace(/^c_/, '');

  const isOwnerComment = (c) => c.ip === 'admin' || (c.name === 'Taogor' && __ownerEmailHash(c.email) === OWNER_LEGACY_EMAIL);
  const displayName = (c) => (isOwnerComment(c) ? (process.env.SITE_AUTHOR || '站长') : c.name);

  async function listComments(status = 'all') {
    const sql = status === 'all'
      ? 'SELECT id, collection, content_id, page_title, name, email, body, parent_id, status, ip, created_at FROM comments ORDER BY created_at DESC LIMIT 1000'
      : 'SELECT id, collection, content_id, page_title, name, email, body, parent_id, status, ip, created_at FROM comments WHERE status = ? ORDER BY created_at DESC LIMIT 1000';
    const rows = await d1.all(sql, status === 'all' ? [] : [status]);
    return rows.map((r) => ({
      key: `c_${r.id}`,
      id: r.id,
      slug: r.content_id || '',
      collection: r.collection || 'posts',
      page_title: r.page_title || '',
      name: r.name || '',
      email: r.email || '',
      website: '',
      content: r.body || '',
      status: r.status || 'pending',
      ip: r.ip || '',
      created: r.created_at || '',
      reply_to: r.parent_id || null,
    }));
  }

  async function setCommentStatus(key, status) {
    if (!['pending', 'approved', 'spam'].includes(status)) return false;
    return (await d1.run('UPDATE comments SET status = ? WHERE id = ?', [status, commentId(key)])) > 0;
  }

  async function deleteComment(key) {
    return (await d1.run('DELETE FROM comments WHERE id = ?', [commentId(key)])) > 0;
  }

  /** 站长回复：沿用原评论的 collection / content_id，避免挂到不存在的目标上 */
  async function addComment(rec) {
    let collection = 'posts';
    let slug = rec.slug || '';
    let pageTitle = null;
    if (rec.reply_to) {
      const parent = await d1.all(
        'SELECT collection, content_id, page_title FROM comments WHERE id = ? LIMIT 1',
        [commentId(rec.reply_to)],
      );
      if (parent[0]) {
        collection = parent[0].collection || collection;
        slug = parent[0].content_id || slug;
        pageTitle = parent[0].page_title || null;
      }
    }
    const id = crypto.randomUUID();
    await d1.run(
      `INSERT INTO comments (id, collection, content_id, page_title, name, email, body, parent_id, status, ip, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, collection, slug, pageTitle,
        String(rec.name || '').slice(0, 60), null,
        String(rec.content || '').slice(0, 4000),
        rec.reply_to ? commentId(rec.reply_to) : null,
        rec.status || 'approved', 'admin', rec.created || new Date().toISOString(),
      ],
    );
    return { key: `c_${id}`, id };
  }

  // ---------------- 留言（D1 messages） ----------------
  async function listMessages(status = 'all') {
    const base = `SELECT id, first_name, last_name, email, message, status, ip, created_at
                    FROM messages`;
    const rows = status === 'all'
      ? await d1.all(`${base} ORDER BY created_at DESC LIMIT 1000`)
      : await d1.all(`${base} WHERE status = ? ORDER BY created_at DESC LIMIT 1000`, [status]);
    return rows.map((r) => ({
      key: `m_${r.id}`,
      id: r.id,
      name: `${r.first_name || ''}${r.last_name ? ` ${r.last_name}` : ''}`.trim(),
      first_name: r.first_name || '',
      last_name: r.last_name || '',
      email: r.email || '',
      content: r.message || '',
      message: r.message || '',
      status: r.status || 'new',
      ip: r.ip || '',
      created: r.created_at || '',
    }));
  }

  async function setMessageStatus(id, status) {
    if (!['new', 'read', 'spam'].includes(status)) return false;
    return (await d1.run('UPDATE messages SET status = ? WHERE id = ?', [status, String(id)])) > 0;
  }

  async function deleteMessage(id) {
    return (await d1.run('DELETE FROM messages WHERE id = ?', [String(id)])) > 0;
  }

  // ---------------- 点赞（D1 likes，只读统计） ----------------
  // likes 主键是 (slug, visitor)，每个访客一行；后台按 slug 聚合，不写库、不经过 Worker。
  async function listLikes() {
    const rows = await d1.all(
      'SELECT slug, COUNT(*) AS likes FROM likes GROUP BY slug ORDER BY likes DESC, slug ASC LIMIT 1000',
    );
    return rows.map((r) => ({ slug: r.slug || '', likes: Number(r.likes) || 0 }));
  }

  // ---------------- 通用数据集（清单 kind=dataset，只读） ----------------
  /**
   * 按 id 取数据集：返回 { id, columns, items }，未声明的 id 返回 null。
   * 表不存在 / 令牌权限不足都按空表返回 —— 只读面板不该把整个后台打挂。
   */
  async function listDataset(id) {
    const def = datasets.get(id);
    if (!def) return null;
    try {
      return { id: def.id, columns: def.columns, items: await def.list() };
    } catch (e) {
      console.warn(`[dataset] ${def.id} 读取失败:`, e.message);
      return { id: def.id, columns: def.columns, items: [] };
    }
  }

  // ---------------- 联盟（D1 manual_links） ----------------
  async function linkRows() {
    return d1.all('SELECT slug, title, target_url, campaign, notes, link_status FROM manual_links ORDER BY position, slug');
  }

  async function getLinkTable() {
    const rows = await linkRows();
    const links = {};
    for (const r of rows) {
      if (!r.slug) continue;
      links[r.slug] = {
        title: r.title || '',
        note: r.notes || '',
        url: r.target_url || '',
        // 这两列界面不显示，保存时由 saveLinks 从原行取回，别在编辑中丢掉
        campaign: r.campaign || '',
        link_status: r.link_status || 'active',
      };
    }
    // 点击数只取当前链接的 slug，分块避免撞 D1 的 100 个绑定参数上限
    const clicks = {};
    const slugs = Object.keys(links);
    for (let i = 0; i < slugs.length; i += 90) {
      const chunk = slugs.slice(i, i + 90);
      const marks = chunk.map(() => '?').join(', ');
      const hits = await d1.all(`SELECT slug, hits FROM link_hits WHERE slug IN (${marks})`, chunk);
      for (const h of hits) clicks[h.slug] = Number(h.hits) || 0;
    }
    return { links, clicks };
  }

  /** /go 联盟跳转点击统计：link_hits 每个 slug 一行，后台只读 */
  async function listLinkHits() {
    // 全表返回：点击统计是联盟面板下的 tab，只在这里展示；截断到 1000 行会丢历史 slug 的点击。
    // HouseScenery 现在约 2700 行，D1 读这点行远低于免费额度。
    const rows = await d1.all(
      'SELECT slug, hits, updated_at FROM link_hits ORDER BY hits DESC, slug ASC',
    );
    return rows.map((r) => ({ slug: r.slug || '', hits: Number(r.hits) || 0, updated: r.updated_at || '' }));
  }

  /**
   * 点击统计按页取（后台面板默认只加载第一页）。
   * 全表 2700 行一次回 300KB 是改造前的实测值，这里交给 SQL 的 LIMIT / COUNT。
   */
  async function pageLinkHits({ offset = 0, limit = 30, q = '' } = {}) {
    const where = q ? 'WHERE slug LIKE ?' : '';
    const like = q ? [`%${q}%`] : [];
    const totalRows = await d1.all(`SELECT COUNT(*) AS n FROM link_hits ${where}`, like);
    const sumRows = await d1.all('SELECT COALESCE(SUM(hits), 0) AS s FROM link_hits');
    const rows = await d1.all(
      `SELECT slug, hits, updated_at FROM link_hits ${where}
        ORDER BY hits DESC, slug ASC LIMIT ? OFFSET ?`,
      [...like, limit, offset],
    );
    return {
      items: rows.map((r) => ({ slug: r.slug || '', hits: Number(r.hits) || 0, updated: r.updated_at || '' })),
      total: Number(totalRows[0]?.n) || 0,
      sum: Number(sumRows[0]?.s) || 0,
      offset, limit, page: Math.floor(offset / limit) + 1,
    };
  }

  async function saveLinks(links) {
    if (!links || typeof links !== 'object' || Array.isArray(links)) throw new Error('bad links');
    const existing = new Map((await linkRows()).map((r) => [r.slug, r]));
    const clean = [];
    for (const [slug, v] of Object.entries(links)) {
      const key = String(slug).replace(/^\/+|\/+$/g, '');
      if (!SLUG_PATTERN.test(key)) throw new Error(`非法 slug: ${slug}`);
      const url = String(v?.url || '').trim();
      if (!/^https?:\/\//.test(url)) throw new Error(`非法目标链接: ${slug}`);
      const old = existing.get(key);
      clean.push({
        slug: key,
        title: String(v?.title || '').trim(),
        url,
        notes: String(v?.note || '').trim(),
        campaign: String(v?.campaign ?? old?.campaign ?? '').trim(),
        link_status: String(v?.link_status ?? old?.link_status ?? 'active') || 'active',
      });
    }
    const now = new Date().toISOString();
    const statements = [
      { sql: 'DELETE FROM manual_links_backup' },
      {
        sql: `INSERT INTO manual_links_backup
                (slug, title, target_url, campaign, notes, link_status, position, updated_at)
              SELECT slug, title, target_url, campaign, notes, link_status, position, updated_at
                FROM manual_links`,
      },
      { sql: 'DELETE FROM manual_links' },
    ];
    clean.forEach((link, index) => {
      statements.push({
        sql: `INSERT INTO manual_links
                (slug, title, target_url, campaign, notes, link_status, position, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [link.slug, link.title, link.url, link.campaign, link.notes, link.link_status, index, now],
      });
    });
    await d1.batch(statements);
    return clean.length;
  }

  async function importLinks(text, format) {
    let incoming = {};
    try {
      incoming = format === 'csv'
        ? parseCsv(text)
        : JSON.parse(String(text));
    } catch (e) {
      throw new Error('解析失败：' + e.message);
    }
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      throw new Error('解析失败：需要 slug → 链接 的映射');
    }
    const table = (await getLinkTable()).links;
    let count = 0;
    for (const [slug, v] of Object.entries(incoming)) {
      const url = typeof v === 'string' ? v : v?.url;
      if (!url || !/^https?:\/\//.test(String(url))) continue;
      table[slug] = typeof v === 'string' ? { url } : v;
      count++;
    }
    const total = await saveLinks(table);
    return { imported: count, total };
  }

  // ---------------- 404 ----------------
  async function listNotFounds() {
    const rows = await d1.all(
      `SELECT path, COUNT(*) AS count, MAX(created_at) AS last
         FROM not_found GROUP BY path
        ORDER BY count DESC, last DESC LIMIT ${MAX_NOTFOUNDS}`,
    );
    return rows.map((r) => ({ path: r.path, count: Number(r.count) || 0, last: r.last || '' }));
  }

  /**
   * 404 列表按页取：路径才是分组键，总数得 COUNT(DISTINCT path)，
   * 不能先拉 3000 行聚合结果再在内存里切（改造前一次 335KB / 0.98s）。
   */
  async function pageNotFounds({ offset = 0, limit = 30, q = '' } = {}) {
    const where = q ? 'WHERE path LIKE ?' : '';
    const like = q ? [`%${q}%`] : [];
    const totalRows = await d1.all(
      `SELECT COUNT(*) AS n FROM (SELECT path FROM not_found ${where} GROUP BY path)`, like,
    );
    const rows = await d1.all(
      `SELECT path, COUNT(*) AS count, MAX(created_at) AS last
         FROM not_found ${where} GROUP BY path
        ORDER BY count DESC, last DESC LIMIT ? OFFSET ?`,
      [...like, limit, offset],
    );
    return {
      items: rows.map((r) => ({ path: r.path, count: Number(r.count) || 0, last: r.last || '' })),
      total: Number(totalRows[0]?.n) || 0,
      offset, limit, page: Math.floor(offset / limit) + 1,
    };
  }

  async function deleteNotFound(p) {
    return (await d1.run('DELETE FROM not_found WHERE path = ?', [String(p)])) > 0;
  }

  async function clearOldNotFounds(days) {
    const cutoff = new Date(Date.now() - days * 86400000).toISOString();
    return d1.run('DELETE FROM not_found WHERE created_at < ?', [cutoff]);
  }

  // ---------------- 统计排除 IP ----------------
  // housescenery 的名单存在 D1 的 admin_ips 表（Worker 侧建表，见 db.ts），
  // 这样 Worker 的 handleTrack 能直接查，不必跨网请求主机。
  let ipsReady = false;
  async function ensureIps() {
    if (ipsReady) return;
    await d1.run(`CREATE TABLE IF NOT EXISTS admin_ips (
      rule TEXT PRIMARY KEY, created_at TEXT NOT NULL
    )`);
    ipsReady = true;
  }

  async function listAdminIps() {
    await ensureIps();
    const rows = await d1.all('SELECT rule FROM admin_ips ORDER BY created_at ASC');
    return normalizeRules(rows.map((r) => r.rule));
  }

  async function rememberAdminIp(raw) {
    const rule = cleanRule(raw);
    if (!rule || !validRule(rule)) return false;
    await ensureIps();
    if (isExcluded(await listAdminIps(), rule)) return false;
    await d1.run('INSERT OR IGNORE INTO admin_ips (rule, created_at) VALUES (?, ?)', [rule, new Date().toISOString()]);
    return true;
  }

  async function addAdminIp(raw) {
    const rule = cleanRule(raw);
    if (!rule || !validRule(rule)) return false;
    await ensureIps();
    await d1.run('INSERT OR IGNORE INTO admin_ips (rule, created_at) VALUES (?, ?)', [rule, new Date().toISOString()]);
    return true;
  }

  async function removeAdminIp(raw) {
    await ensureIps();
    return (await d1.run('DELETE FROM admin_ips WHERE rule = ?', [cleanRule(raw)])) > 0;
  }

  async function isAdminIp(raw) {
    await ensureIps();
    return isExcluded(await listAdminIps(), cleanRule(raw));
  }

  // 访客统计：HouseScenery 的 visits 表由前台 Worker 写入（kind = views / visitors / source / referrer / page）。
  // 没有该表的项目（或令牌只有读权限）返回 null，调用方按「不支持清空」处理。
  async function clearVisits() {
    try {
      const rows = await d1.all('SELECT kind, SUM(count) AS n FROM visits GROUP BY kind');
      const dayRows = await d1.all('SELECT COUNT(DISTINCT day) AS n FROM visits');
      const before = {
        visitors: 0,
        views: 0,
        days: Number(dayRows?.[0]?.n) || 0,
      };
      for (const r of rows) {
        if (r.kind === 'visitors') before.visitors = Number(r.n) || 0;
        if (r.kind === 'views') before.views = Number(r.n) || 0;
      }
      await d1.run('DELETE FROM visits WHERE count >= 0');
      return before;
    } catch {
      return null;
    }
  }

  // ---------------- 访客统计 ----------------
  // D1 的 visits 表由支持埋点的数据源写入（kind = views / visitors / source /
  // referrer / page）。令牌只读时旧数据删不掉，读取端按 lib/visit-filter.mjs
  // 同一套规则重算，和 JSON 数据源的概览口径保持一致。
  function visitDay(offsetDays = 0) {
    return new Date(Date.now() + 8 * 3600000 + offsetDays * 86400000).toISOString().slice(0, 10);
  }
  function visitPeriodRange(period) {
    const today = visitDay(0);
    switch (period) {
      case 'yesterday': { const y = visitDay(-1); return { from: y, to: y }; }
      case '7d': return { from: visitDay(-6), to: today };
      case '14d': return { from: visitDay(-13), to: today };
      case 'month': return { from: today.slice(0, 7) + '-01', to: today };
      case 'today':
      default: return { from: today, to: today };
    }
  }

  async function listVisits(period = 'today') {
    const key = ['today', 'yesterday', '7d', '14d', 'month'].includes(period) ? period : 'today';
    const { from, to } = visitPeriodRange(key);
    const blank = () => ({
      period: key, from, to,
      total: { visitors: 0, views: 0 }, range: { visitors: 0, views: 0 },
      detailViews: 0, hasDetail: false,
      days: [], sources: [], referrers: [], pages: [],
    });
    // 没埋点 / 没建表 / D1 抖动：一律空统计，不能让概览打挂后台
    try {
      // 当天 404 过的地址不算页面浏览：404 页也带埋点，爬虫扫老地址
      // （/item/*.html 之类）每条都会记一次浏览。404 明细本来就在 not_found 表里，
      // 按同一天对齐剔除，不写死站点路径；拿不到这张表就只按路径规则走。
      const [rows, notFoundRows] = await Promise.all([
        d1.all('SELECT day, kind, name, SUM(count) AS n FROM visits GROUP BY day, kind, name'),
        d1.all('SELECT path, created_at FROM not_found').catch(() => []),
      ]);
      const deadPaths = deadPathsByDay(notFoundRows);
      const totalRaw = { visitors: 0, views: 0 };
      const dayRaw = {};
      const sourcesRaw = {};
      const referrers = [];
      const pages = [];
      const junkPagesByDay = {};
      let junkPageTotal = 0;
      let junkReferrerTotal = 0;
      for (const r of rows) {
        const day = String(r.day || '');
        const kind = String(r.kind || '');
        const name = String(r.name || '');
        const n = Number(r.n) || 0;
        if (kind === 'visitors' || kind === 'views') {
          const bucket = kind === 'visitors' ? 'visitors' : 'views';
          totalRaw[bucket] += n;
          if (!dayRaw[day]) dayRaw[day] = { visitors: 0, views: 0 };
          dayRaw[day][bucket] += n;
        } else if (kind === 'source') {
          if (day >= from && day <= to) sourcesRaw[name] = (Number(sourcesRaw[name]) || 0) + n;
        } else if (kind === 'referrer') {
          if (day < from || day > to) continue;
          if (isJunkReferrer(name, OWN_HOSTS, BLOCKED_REFERRERS)) junkReferrerTotal += n;
          else referrers.push({ name, n });
        } else if (kind === 'page') {
          const trackable = isTrackablePath(name) && !isDeadPathOn(deadPaths, day, name);
          if (!trackable) {
            junkPagesByDay[day] = (Number(junkPagesByDay[day]) || 0) + n;
            junkPageTotal += n;
          }
          if (day >= from && day <= to && trackable) pages.push({ name, n });
        }
      }
      // 每条浏览只落一个 page 行：用被剔除的 page 计数反推被剔除的浏览量。
      const cleanViews = (day) => Math.max(0, (Number(dayRaw[day]?.views) || 0)
        - (Number(junkPagesByDay[day]) || 0));
      const total = {
        visitors: totalRaw.visitors,
        views: Math.max(0, totalRaw.views - junkPageTotal),
      };
      const range = { visitors: 0, views: 0 };
      const days = [];
      for (const [day, x] of Object.entries(dayRaw)) {
        const views = cleanViews(day);
        days.push({ day, views, visitors: Number(x.visitors) || 0 });
        if (day >= from && day <= to) {
          range.views += views;
          range.visitors += Number(x.visitors) || 0;
        }
      }
      days.sort((a, b) => (a.day < b.day ? 1 : -1));
      // 被剔除的来源当时归在「其他网站」，等量还回「直接访问」。
      const sources = { ...sourcesRaw };
      if (junkReferrerTotal) {
        sources.other = Math.max(0, (Number(sources.other) || 0) - junkReferrerTotal);
        sources.direct = (Number(sources.direct) || 0) + junkReferrerTotal;
      }
      const rank = (items, max) => {
        const merged = {};
        for (const item of items) merged[item.name] = (Number(merged[item.name]) || 0) + item.n;
        return Object.entries(merged)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
          .slice(0, max);
      };
      return {
        period: key, from, to, total, range,
        detailViews: range.views, hasDetail: range.views > 0,
        days: days.slice(0, 30),
        sources: rank(Object.entries(sources).map(([name, n]) => ({ name, n })), 10),
        referrers: rank(referrers, 15),
        pages: rank(pages, 20),
      };
    } catch {
      return blank();
    }
  }

  function describe() {
    return { ...d1.describe(), note: '评论 / 留言 / 点赞统计 / 联盟 / 点击统计 / 404 / 统计排除 IP / 数据集走 D1；跳转规则不在 D1 中' };
  }

  return {
    describe,
    flushNow() {},
    listComments, isOwnerComment, displayName, setCommentStatus, deleteComment, addComment,
    listMessages, setMessageStatus, deleteMessage,
    listLikes, listDataset,
    getLinkTable, saveLinks, importLinks, listLinkHits, pageLinkHits,
    listNotFounds, pageNotFounds, deleteNotFound, clearOldNotFounds,
    rememberAdminIp, listAdminIps, addAdminIp, removeAdminIp, isAdminIp,
    clearVisits, listVisits,
  };
}
