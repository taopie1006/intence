#!/usr/bin/env python3
"""前台会员面板（Intence 定制补丁，HouseScenery）

给「用户」页加第二个 tab：前台会员（Cloudflare D1 users 表，只读）。
0.6.3 起 Intence 面板是 app.js 里按 slug 硬编码的 case，没有通用表格渲染器，
所以必须同时改三处：
  lib/d1store.mjs   listMembers()（D1 REST 只读查询）
  server.mjs        GET /api/admin/members
  public/app.js     case 'system-users' + renderUsers 加 tab 壳
  public/i18n/index.js  i18n 文案（0.6.4 起文案从 app.js 拆出）

幂等：已在目标文件里的补丁会跳过；锚点数量不对就整体退出，不做半截修改。
用法：python3 apply-members-patch.py [版本目录]
"""

import sys
import pathlib

D = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/var/www/housescenery/Intence/current")


def patch(rel, old, new, label, expect=1, marker=None):
    p = D / rel
    s = p.read_text(encoding="utf-8")
    # 后续补丁可能微调 new 里的内容；marker 给一个不会被微调掉的稳定标记。
    if (marker if marker is not None else new) in s:
        print(f"[members] skip  {label}（已应用）")
        return False
    n = s.count(old)
    if n != expect:
        raise SystemExit(f"[members] FAIL  {label}：锚点出现 {n} 次，期望 {expect}，已中止")
    p.write_text(s.replace(old, new), encoding="utf-8")
    print(f"[members] ok    {label}")
    return True


# ── 1. lib/d1store.mjs：D1 只读查询 ──────────────────────────────────────────
LIST_MEMBERS = '''  // ---------------- 前台会员（Worker Google 登录，users 表只读） ----------------
  // 会话数只算未过期的；expires_at 存的是 ISO 字符串，必须过 datetime() 才能比，
  // 直接字符串比较会因 'T' 与空格的字节序把过期会话算成有效。
  async function listMembers() {
    const rows = await d1.all(
      `SELECT u.id, u.name, u.avatar, u.created_at, u.last_seen_at,
          (SELECT COUNT(*) FROM favorites f WHERE f.user_id = u.id) AS saved,
          (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id
             AND datetime(s.expires_at) > datetime('now')) AS active_sessions
        FROM users u
        ORDER BY u.last_seen_at DESC
        LIMIT 2000`,
    );
    const members = rows.map((r) => ({
      id: r.id || '', name: r.name || '', avatar: r.avatar || '',
      created_at: r.created_at || '', last_seen_at: r.last_seen_at || '',
      saved: Number(r.saved) || 0, active_sessions: Number(r.active_sessions) || 0,
      slugs: [],
    }));
    // 收藏样例：每人最多 3 个 slug，按 90 一组查，避开 D1 的 100 个绑定参数上限
    const ids = members.filter((m) => m.saved > 0).map((m) => m.id);
    const byUser = new Map();
    for (let i = 0; i < ids.length; i += 90) {
      const chunk = ids.slice(i, i + 90);
      const marks = chunk.map(() => '?').join(',');
      const favs = await d1.all(
        `SELECT user_id, slug FROM favorites WHERE user_id IN (${marks}) ORDER BY created_at DESC`,
        chunk,
      );
      for (const f of favs) {
        const arr = byUser.get(f.user_id) || [];
        if (arr.length < 3) arr.push(f.slug);
        byUser.set(f.user_id, arr);
      }
    }
    for (const m of members) m.slugs = byUser.get(m.id) || [];
    return members;
  }

'''

patch(
    "lib/d1store.mjs",
    "  async function listLikes() {",
    LIST_MEMBERS + "  async function listLikes() {",
    "d1store.mjs · listMembers",
    marker="  async function listMembers() {",
)

patch(
    "lib/d1store.mjs",
    "    listLikes,\n",
    "    listLikes,\n    listMembers,\n",
    "d1store.mjs · export listMembers",
)

# ── 2. server.mjs：GET /api/admin/members ────────────────────────────────────
SERVER_MEMBERS = '''      if (sub === 'members') {
        if (typeof store.listMembers !== 'function') return json(res, { error: '该项目没有前台会员数据' }, 400);
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const all = await store.listMembers();
        const members = q
          ? all.filter((m) => String(m.name || '').toLowerCase().includes(q) || String(m.id).toLowerCase().startsWith(q))
          : all;
        return json(res, { members, total: members.length });
      }
'''

patch(
    "server.mjs",
    "      if (sub === 'likes') {",
    SERVER_MEMBERS + "      if (sub === 'likes') {",
    "server.mjs · GET members",
)

# ── 3. public/app.js：case + tab 壳 + 表格 + 文案 ────────────────────────────
patch(
    "public/app.js",
    "      case 'system-users': return renderUsers(box, await api('/api/admin/users'));",
    """      case 'system-users': {
        // 一页两个 tab：后台用户（主机 users.json）/ 前台会员（D1 users，只读）
        const [users, members] = await Promise.all([
          api('/api/admin/users'),
          api('/api/admin/members').catch((e) => ({ members: [], total: 0, error: e.message })),
        ]);
        return renderUsers(box, users, members);
      }""",
    "app.js · case system-users",
)

patch(
    "public/app.js",
    "async function renderUsers(box, data) {\n  let rows = (data.users || []).slice();",
    "async function renderUsers(box, data, memberData) {\n  const outer = box;\n  let tab = localStorage.getItem('intence-users-tab') === 'front' ? 'front' : 'admin';\n  let rows = (data.users || []).slice();",
    "app.js · renderUsers 签名",
)

patch(
    "public/app.js",
    "  function drawList() {\n    box.innerHTML = `",
    "  function drawList() {\n    box = outer.querySelector('#users-body') || box;\n    box.innerHTML = `",
    "app.js · drawList 挂载点",
)

patch(
    "public/app.js",
    "  function drawEditor() {\n    const u = editing;",
    "  function drawEditor() {\n    box = outer.querySelector('#users-body') || box;\n    const u = editing;",
    "app.js · drawEditor 挂载点",
)

MEMBERS_UI = '''  // ---- 前台会员 tab：只读表格（D1 token 只读，删除走 Worker 接口） ----
  function memberList() {
    return (memberData && memberData.members) || [];
  }
  function drawMembers() {
    box = outer.querySelector('#users-body') || box;
    const all = memberList();
    let q = '';
    function table() {
      const shown = q
        ? all.filter((m) => String(m.name || '').toLowerCase().includes(q) || String(m.id).toLowerCase().startsWith(q))
        : all;
      const err = memberData && memberData.error
        ? `<div class="hint error">${esc(memberData.error)}</div>` : '';
      box.innerHTML = `${err}
      <div class="toolbar">
        <form class="search" id="mem-search">
          <input type="search" value="${esc(q)}" placeholder="${esc(t('memberSearch'))}">
          <button type="submit">${esc(t('search'))}</button>
        </form>
        <span class="count">${shown.length}</span>
      </div>
      <div class="hint">${esc(t('memberHint'))}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${esc(t('memberName'))}</th><th>${esc(t('memberSaved'))}</th>
        <th>${esc(t('memberJoined'))}</th><th>${esc(t('memberLastSeen'))}</th>
        <th>${esc(t('memberSessions'))}</th>
      </tr></thead><tbody>${shown.map((m) => `<tr>
        <td>${m.avatar ? `<img src="${esc(m.avatar)}" alt="" style="width:22px;height:22px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:8px">` : ''}<span class="row-name" style="display:inline">${esc(m.name || '—')}</span><br><span class="sub">#${esc(String(m.id).slice(0, 8))}</span></td>
        <td>${Number(m.saved) || 0}${(m.slugs || []).length ? `<br><span class="sub">${(m.slugs || []).map((s) => esc(s)).join(', ')}</span>` : ''}</td>
        <td class="sub">${esc(String(m.created_at).slice(0, 10))}</td>
        <td class="sub">${esc(String(m.last_seen_at).slice(0, 10))}</td>
        <td class="sub">${Number(m.active_sessions) || 0}</td>
      </tr>`).join('')}</tbody></table></div>`;
      const form = box.querySelector('#mem-search');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        q = form.querySelector('input').value.trim().toLowerCase();
        table();
      });
    }
    table();
  }
  function drawTabs() {
    outer.innerHTML = `<div class="toolbar">
        <button class="chip ${tab === 'admin' ? 'active' : ''}" data-users-tab="admin">${esc(t('userTabAdmin'))}</button>
        <button class="chip ${tab === 'front' ? 'active' : ''}" data-users-tab="front">${esc(t('userTabFront'))}</button>
      </div><div id="users-body"></div>`;
    outer.querySelectorAll('[data-users-tab]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.usersTab === tab) return;
      if (editing && !confirm(t('discardLeave'))) return;
      tab = b.dataset.usersTab;
      editing = null;
      localStorage.setItem('intence-users-tab', tab);
      drawTabs();
      tab === 'admin' ? drawList() : drawMembers();
    }));
  }
'''

patch(
    "public/app.js",
    "  function drawList() {\n    box = outer.querySelector('#users-body') || box;",
    MEMBERS_UI + "  function drawList() {\n    box = outer.querySelector('#users-body') || box;",
    "app.js · drawMembers + drawTabs",
    marker="  function drawMembers() {",
)

patch(
    "public/app.js",
    "  drawList();\n}\n\n// ---------------- 历史版本",
    "  drawTabs();\n  tab === 'admin' ? drawList() : drawMembers();\n}\n\n// ---------------- 历史版本",
    "app.js · 入口改为 drawTabs",
)

# i18n：中文 / 英文各加一组 key
patch(
    "public/i18n/index.js",
    "userRole: '角色', roleAdmin: '管理员', roleEditor: '编辑', ",
    "userRole: '角色', roleAdmin: '管理员', roleEditor: '编辑', "
    "userTabAdmin: '后台用户', userTabFront: '前台会员', "
    "memberSearch: '搜索昵称或 ID', memberName: '会员', memberSaved: '收藏', "
    "memberJoined: '注册', memberLastSeen: '最近活跃', memberSessions: '活跃会话', "
    "memberHint: '前台会员来自 Google 登录，数据在 Cloudflare D1，这里只读。', ",
    "i18n/index.js · i18n 中文",
)

patch(
    "public/i18n/index.js",
    "roleEditor: 'Editor',",
    "roleEditor: 'Editor', "
    "userTabAdmin: 'Admin users', userTabFront: 'Members', "
    "memberSearch: 'Search name or ID', memberName: 'Member', memberSaved: 'Saved', "
    "memberJoined: 'Joined', memberLastSeen: 'Last seen', memberSessions: 'Sessions', "
    "memberHint: 'Members sign in with Google. Data lives in Cloudflare D1 and is read-only here.',",
    "i18n/index.js · i18n 英文",
)

print("[members] 完成")
