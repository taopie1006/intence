/**
 * 通用数据集：清单里 kind = "dataset" 的面板背后的只读查询。
 *
 * 一个数据集 = id + columns + list()：
 *   columns  { key, label, labelEn, render? }  key 对应行字段，render 是前端单元格
 *            渲染器的名字（text / number / date / member / favorites），前端不认识就按纯文本画。
 *   list()   返回行数组；SQL 只写在这里，清单里只出现 dataset id，不写表名和字段。
 *
 * 只读约定：这里只做 SELECT，不碰 users / sessions / favorites 的写入。
 * 数据源没有对应表、或者令牌没有权限时由调用方按空表处理，不能把后台打挂。
 */

const PREVIEW_TTL_MS = 3600_000;   // 站点产物缓存 1 小时
const PREVIEW_TIMEOUT_MS = 8000;   // 拉不到就降级，别卡住面板
const MAX_MEMBERS = 2000;
const MAX_PREVIEW_SLUGS = 3;
const ID_CHUNK = 90;               // D1 单条语句最多 100 个绑定参数

const MEMBER_COLUMNS = [
  { key: 'name', label: '会员', labelEn: 'Member', render: 'member' },
  { key: 'saved', label: '收藏', labelEn: 'Saved', render: 'favorites' },
  { key: 'last_seen_at', label: '最近活跃', labelEn: 'Last seen', render: 'date' },
  { key: 'active_sessions', label: '活跃会话', labelEn: 'Sessions', render: 'number' },
];

/** 收藏 slug 归一：兼容站内 /products/<slug> 与带斜杠的写法 */
function previewKey(raw) {
  return String(raw || '')
    .replace(/^\/products\//, '')
    .replace(/^\/+|\/+$/g, '');
}

export function createDatasets({ d1, ownHosts = [] } = {}) {
  // 站点域名由项目配置注入（siteUrl / brand.siteUrl），代码里不出现站点名
  const siteHost = String(ownHosts[0] || '');

  let previewCache = null;
  let previewAt = 0;

  /**
   * 收藏预览：favorites 表只存 slug，标题与缩略图取自站点构建期产物 /index-data.json。
   * 缓存 1 小时；拉取失败保留上一次可用结果，实在没有就返回空表（列表仍显示计数）。
   */
  async function productPreview() {
    if (!siteHost) return new Map();
    const now = Date.now();
    if (previewCache && now - previewAt < PREVIEW_TTL_MS) return previewCache;
    try {
      const res = await fetch(`https://${siteHost}/index-data.json`, {
        signal: AbortSignal.timeout(PREVIEW_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const map = new Map();
      for (const p of (data && data.products) || []) {
        const key = previewKey(p && p.slug);
        if (!key) continue;
        map.set(key, { name: String(p.name || ''), image: String(p.image || '') });
      }
      previewCache = map;
    } catch (e) {
      console.warn('[dataset] 收藏预览不可用:', e.message);
      if (!previewCache) previewCache = new Map();
    }
    previewAt = now;
    return previewCache;
  }

  // ---------------- 前台会员（站点登录用户，users 表只读） ----------------
  // 会话数只算未过期的：expires_at 是 ISO 字符串，必须过 datetime() 再比，
  // 直接字符串比较会因 'T' 与空格的字节序把过期会话算成有效。
  async function listMembers() {
    const rows = await d1.all(
      `SELECT u.id, u.name, u.avatar, u.created_at, u.last_seen_at,
          (SELECT COUNT(*) FROM favorites f WHERE f.user_id = u.id) AS saved,
          (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id
             AND datetime(s.expires_at) > datetime('now')) AS active_sessions
        FROM users u
        ORDER BY u.last_seen_at DESC
        LIMIT ${MAX_MEMBERS}`,
    );
    const members = rows.map((r) => ({
      id: r.id || '',
      name: r.name || '',
      avatar: r.avatar || '',
      created_at: r.created_at || '',
      last_seen_at: r.last_seen_at || '',
      saved: Number(r.saved) || 0,
      active_sessions: Number(r.active_sessions) || 0,
      favorites: [],
    }));
    // 收藏样例：每人最多 3 个 slug，按 90 一组查，避开绑定参数上限
    const ids = members.filter((m) => m.saved > 0).map((m) => m.id);
    const byUser = new Map();
    for (let i = 0; i < ids.length; i += ID_CHUNK) {
      const chunk = ids.slice(i, i + ID_CHUNK);
      const marks = chunk.map(() => '?').join(',');
      const favs = await d1.all(
        `SELECT user_id, slug FROM favorites WHERE user_id IN (${marks}) ORDER BY created_at DESC`,
        chunk,
      );
      for (const f of favs) {
        const arr = byUser.get(f.user_id) || [];
        if (arr.length < MAX_PREVIEW_SLUGS) arr.push(f.slug);
        byUser.set(f.user_id, arr);
      }
    }
    const preview = await productPreview();
    for (const m of members) {
      m.favorites = (byUser.get(m.id) || []).map((raw) => {
        const slug = previewKey(raw);
        const hit = preview.get(slug);
        return { slug, name: (hit && hit.name) || slug, image: (hit && hit.image) || '' };
      });
    }
    return members;
  }

  const defs = new Map([
    ['members', { id: 'members', columns: MEMBER_COLUMNS, list: listMembers }],
  ]);

  return {
    ids: () => [...defs.keys()],
    get: (id) => defs.get(String(id || '')) || null,
  };
}
