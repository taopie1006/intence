#!/usr/bin/env python3
"""前台会员列表微调补丁（Intence 定制，HouseScenery）

在 apply-members-patch.py 之后运行，只改已存在的前台会员表格：
  lib/d1store.mjs   listMembers() 给收藏补商品标题 + 缩略图（读站点 /index-data.json，进程内缓存 1 小时）
  public/app.js     首列头像/id 下加注册时间；收藏列只显示一条「缩略图 + 标题」；保留最近活跃 / 活跃会话

幂等：已应用则跳过；锚点数量不对整体退出，不做半截修改。
用法：python3 apply-members-preview-patch.py [版本目录]
"""

import sys
import pathlib

D = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/var/www/housescenery/Intence/current")


def patch(rel, old, new, label, expect=1):
    p = D / rel
    s = p.read_text(encoding="utf-8")
    if new in s:
        print(f"[members-preview] skip  {label}（已应用）")
        return False
    n = s.count(old)
    if n != expect:
        raise SystemExit(f"[members-preview] FAIL  {label}：锚点出现 {n} 次，期望 {expect}，已中止")
    p.write_text(s.replace(old, new), encoding="utf-8")
    print(f"[members-preview] ok    {label}")
    return True


# ── 1. lib/d1store.mjs：收藏 slug → 商品标题 / 缩略图 ────────────────────────
PRODUCT_PREVIEW = '''// ---------------- 会员收藏预览（后台列表显示商品标题 + 缩略图） ----------------
// favorites 表只存 slug；标题与图取自站点构建期公开产物 /index-data.json。
// 进程内缓存 1 小时；拉取失败就留空表，列表仍显示 slug，不阻塞后台。
const PRODUCT_INDEX_URL = 'https://www.housescenery.com/index-data.json';
let productPreviewCache = null;
let productPreviewFetchedAt = 0;
async function productPreviewMap() {
  const now = Date.now();
  if (productPreviewCache && now - productPreviewFetchedAt < 3600_000) return productPreviewCache;
  try {
    const res = await fetch(PRODUCT_INDEX_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const map = new Map();
    for (const p of (data && data.products) || []) {
      const key = String((p && p.slug) || '').replace(/^\\/products\\//, '').replace(/^\\/+|\\/+$/g, '');
      if (!key) continue;
      map.set(key, { name: String(p.name || ''), image: String(p.image || '') });
    }
    productPreviewCache = map;
  } catch (e) {
    console.warn('[members] product index unavailable:', e.message);
    if (!productPreviewCache) productPreviewCache = new Map();
  }
  productPreviewFetchedAt = now;
  return productPreviewCache;
}

'''

def patch_before_signature(rel, anchor, new, label):
    """按前缀插到函数定义前。

    createD1Store 的签名会被 apply-visits-patch.py 改成 (d1, options = {})，
    所以不能写死整行（写死会在升级后锚点 0 次、整条补丁链中止）。
    """
    p = D / rel
    s = p.read_text(encoding="utf-8")
    if "async function productPreviewMap() {" in s:
        print(f"[members-preview] skip  {label}（已应用）")
        return False
    n = s.count(anchor)
    if n != 1:
        raise SystemExit(f"[members-preview] FAIL  {label}：锚点出现 {n} 次，期望 1，已中止")
    p.write_text(s.replace(anchor, new + anchor), encoding="utf-8")
    print(f"[members-preview] ok    {label}")
    return True


patch_before_signature(
    "lib/d1store.mjs",
    "export function createD1Store(",
    PRODUCT_PREVIEW,
    "d1store.mjs · productPreviewMap",
)

patch(
    "lib/d1store.mjs",
    "    for (const m of members) m.slugs = byUser.get(m.id) || [];\n    return members;\n  }",
    """    const preview = await productPreviewMap();
    for (const m of members) {
      m.slugs = byUser.get(m.id) || [];
      m.favorites = m.slugs.slice(0, 3).map((slug) => {
        const key = String(slug).replace(/^\\/products\\//, '').replace(/^\\/+|\\/+$/g, '');
        const p = preview.get(key);
        return { slug: key, name: (p && p.name) || key, image: (p && p.image) || '' };
      });
    }
    return members;
  }""",
    "d1store.mjs · listMembers 收藏预览",
)

# ── 2. public/app.js：首列注册时间 + 收藏一条带图商品 ────────────────────────
OLD_TABLE = '''      <div class="card"><table class="data-table"><thead><tr>
        <th>${esc(t('memberName'))}</th><th>${esc(t('memberSaved'))}</th>
        <th>${esc(t('memberJoined'))}</th><th>${esc(t('memberLastSeen'))}</th>
        <th>${esc(t('memberSessions'))}</th>
      </tr></thead><tbody>${shown.map((m) => `<tr>
        <td>${m.avatar ? `<img src="${esc(m.avatar)}" alt="" style="width:22px;height:22px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:8px">` : ''}<span class="row-name" style="display:inline">${esc(m.name || '—')}</span><br><span class="sub">#${esc(String(m.id).slice(0, 8))}</span></td>
        <td>${Number(m.saved) || 0}${(m.slugs || []).length ? `<br><span class="sub">${(m.slugs || []).map((s) => esc(s)).join(', ')}</span>` : ''}</td>
        <td class="sub">${esc(String(m.created_at).slice(0, 10))}</td>
        <td class="sub">${esc(String(m.last_seen_at).slice(0, 10))}</td>
        <td class="sub">${Number(m.active_sessions) || 0}</td>
      </tr>`).join('')}</tbody></table></div>`;'''

NEW_TABLE = '''      <div class="card"><table class="data-table"><thead><tr>
        <th>${esc(t('memberName'))}</th><th>${esc(t('memberSaved'))}</th>
        <th>${esc(t('memberLastSeen'))}</th><th>${esc(t('memberSessions'))}</th>
      </tr></thead><tbody>${shown.map((m) => {
        const fav = ((m && m.favorites) || [])[0];
        const favTitle = fav ? (fav.name || fav.slug) : '';
        const favInner = fav
          ? `${fav.image ? `<img src="${esc(fav.image)}" alt="" loading="lazy" style="width:28px;height:28px;border-radius:4px;object-fit:cover;vertical-align:middle;margin-right:8px">` : ''}<span style="vertical-align:middle">${esc(favTitle)}</span>`
          : '<span class="sub">—</span>';
        const favHtml = fav
          ? `<a href="/products/${encodeURIComponent(fav.slug)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:none" title="${esc(favTitle)}">${favInner}</a>`
          : favInner;
        return `<tr>
        <td>${m.avatar ? `<img src="${esc(m.avatar)}" alt="" style="width:22px;height:22px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:8px">` : ''}<span class="row-name" style="display:inline">${esc(m.name || '—')}</span><br><span class="sub">#${esc(String(m.id).slice(0, 8))}</span><br><span class="sub">${esc(t('memberJoined'))} ${esc(String(m.created_at || '').slice(0, 10))}</span></td>
        <td><span style="display:inline-block;padding:1px 8px;margin-bottom:6px;border-radius:999px;background:#eef1f5;color:#4b5563;font-size:12px;line-height:18px">${Number(m.saved) || 0}</span><div>${favHtml}</div></td>
        <td class="sub">${esc(String(m.last_seen_at || '').slice(0, 10))}</td>
        <td class="sub">${Number(m.active_sessions) || 0}</td>
      </tr>`;
      }).join('')}</tbody></table></div>`;'''

patch("public/app.js", OLD_TABLE, NEW_TABLE, "app.js · 会员表格微调")

print("[members-preview] 完成")
