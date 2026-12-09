/* Intence ui：无状态/低耦合的界面工具（分页 / 转义 / slug / 头像 / 复制 / 下载 / diff）。
   物理搬运自 app.js，未改逻辑；只依赖 i18n 的 t()。原生 ESM，无构建。 */
import { t } from '../i18n/index.js';

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// 单层 <p>…</p> 包裹：编辑时剥壳显示，保存时补回（前台按 HTML 渲染）
export const P_WRAP_RE = /^\s*<p(?:\s[^>]*)?>\s*([\s\S]*?)\s*<\/p>\s*$/i;
// ---------------- 老后台四块通用工具：分页 / slug / 头像 / 复制 / 下载 ----------------

export const GUESTBOOK_SLUG = 'faq-leave-message';
export const PAGE_SIZES = [30, 50, 100];
export const pageSizeState = {};   // key -> 每页条数，默认 30
export const pageState = {};       // key -> 当前页
export function pageSizeOf(key) { return pageSizeState[key] || 30; }
export function paginate(key, items) {
  const size = pageSizeOf(key);
  const total = Math.max(1, Math.ceil(items.length / size));
  pageState[key] = Math.min(Math.max(1, pageState[key] || 1), total);
  const page = pageState[key];
  return {
    slice: items.slice((page - 1) * size, page * size), page, total, count: items.length, size,
    from: items.length ? (page - 1) * size + 1 : 0, to: Math.min(page * size, items.length),
  };
}
/** 服务端分页：数据已按页返回，这里只换算页码展示信息 */
export function paginateRemote(key, r) {
  const size = Number(r.limit) || 30;
  const count = Number(r.count) || 0;
  const page = Math.max(1, Number(r.page) || 1);
  pageState[key] = page;
  return {
    count, page, size, total: Math.max(1, Math.ceil(count / size)),
    from: count ? (page - 1) * size + 1 : 0, to: Math.min(page * size, count),
  };
}
export function pagerHtml(key, info, note = '') {
  if (!info.count) return '';
  const nums = [];
  for (let i = 1; i <= info.total; i++) {
    const far = info.total > 7 && Math.abs(i - info.page) > 1 && i !== 1 && i !== info.total;
    if (far) { if (nums[nums.length - 1] !== '…') nums.push('…'); continue; }
    nums.push(i);
  }
  return `<div class="pager">
    <span class="pager-info">${esc(t('pageTotal', { count: info.count, note, page: info.page, total: info.total, from: info.from, to: info.to }))}</span>
    ${info.total > 1 ? `<button class="btn-mini" data-pager="${key}" data-page="${info.page - 1}" ${info.page <= 1 ? 'disabled' : ''}>${t('prevPage')}</button>
    ${nums.map((n) => n === '…' ? '<span class="pager-gap">…</span>'
      : `<button class="btn-mini ${n === info.page ? 'primary' : ''}" data-pager="${key}" data-page="${n}">${n}</button>`).join('')}
    <button class="btn-mini" data-pager="${key}" data-page="${info.page + 1}" ${info.page >= info.total ? 'disabled' : ''}>${t('nextPage')}</button>` : ''}
    <label class="pager-size">${t('perPage')}
      <select data-pager-size="${key}">${PAGE_SIZES.map((n) => `<option value="${n}" ${n === info.size ? 'selected' : ''}>${n}</option>`).join('')}</select>
    </label>
  </div>`;
}
export function bindPager(box, key, redraw) {
  box.querySelectorAll(`[data-pager="${key}"]`).forEach((b) => b.addEventListener('click', () => {
    pageState[key] = Number(b.dataset.page);
    redraw();
  }));
  const sizeSel = box.querySelector(`[data-pager-size="${key}"]`);
  if (sizeSel) sizeSel.addEventListener('change', () => {
    pageSizeState[key] = Number(sizeSel.value) || 30;
    pageState[key] = 1;
    redraw();
  });
}
export function slugify(s) {
  const base = String(s || '').toLowerCase().replace(/['’"]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
  return base || 'link-' + Date.now().toString(36).slice(-6);
}
export function avatarHtml(name) {
  const n = String(name || t('siteOwner')).trim() || t('siteOwner');
  let h = 0;
  for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
  const colors = ['#5b8def', '#e07a5f', '#3d9a76', '#9b6fc4', '#d9803c', '#2f9e9e', '#c2567a'];
  return `<span class="cm-avatar" style="background:${colors[h % colors.length]}">${esc([...n][0] || '匿')}</span>`;
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); setSaveState(t('saved'), 'ok'); }
  catch (e) { setSaveState(e.message, 'err'); }
}
export function downloadText(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function setSaveState(text, tone) {
  const el = document.getElementById('save-state');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'save-state ' + (tone || '');
}

export function lineDiff(a, b) {
  const x = String(a ?? '').split('\n'), y = String(b ?? '').split('\n');
  let head = 0;
  while (head < x.length && head < y.length && x[head] === y[head]) head++;
  let tail = 0;
  while (tail < x.length - head && tail < y.length - head && x[x.length - 1 - tail] === y[y.length - 1 - tail]) tail++;
  const out = [];
  for (let i = 0; i < head; i++) out.push('  ' + x[i]);
  for (let i = head; i < x.length - tail; i++) out.push('- ' + x[i]);
  for (let i = head; i < y.length - tail; i++) out.push('+ ' + y[i]);
  for (let i = x.length - tail; i < x.length; i++) out.push('  ' + x[i]);
  return out.join('\n');
}
