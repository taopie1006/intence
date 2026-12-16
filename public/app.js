/* Intence 前端：清单驱动的菜单 + 已接通数据类型的增删改 */
import { renderMarkdown } from './md.js';
import { lang, setLangValue, t, pick, kindLabel } from './i18n/index.js';
import { esc, P_WRAP_RE, GUESTBOOK_SLUG, pageState, pageSizeOf, paginate, paginateRemote, pagerHtml, bindPager, slugify, avatarHtml, copyText, downloadText, setSaveState, lineDiff } from './ui/index.js';
import { GROUP_ORDER, GROUP_ORDER_EN, EDITOR_DENIED, SIDEBAR_KEY } from './core/constants.js';
import { elNav, elPanel, elPill, elLangPill, elLogout, elOverlay, elProjectSwitch, elProjectCurrent, elProjectCurrentName, elProjectMenu, elProjectList, elProjectMenuClose, elProjectImport, elProjectName, elProjectPath, elSidebarToggle, elSidebarReopen, elViewSite, elSidebarVersion, elBrandFavicon, elBrandMark, elBrandHome, elBrandHomeName, elTabFavicon } from './core/dom.js';
import { saveAdminToken, clearAdminToken, loadAdminToken, tokenHeader } from './core/token.js';
window.renderMarkdown = renderMarkdown;

// 模块图跑通 = 前端程序到位。index.html 里那层「后台正在加载…」可以撤了。
// 这一步必须尽量早：后面的接口慢，也不该让用户盯着启动遮罩等。
window.__intenceBooted = true;
try { window.__intenceBootOk && window.__intenceBootOk(); } catch { /* 老 HTML 没有自检脚本 */ }

// 清单分组/权限常量已迁至 ./core/constants.js
// 文案字典与语言状态已迁至 ./i18n/index.js（i18n 模块）

let manifest = { items: [] };
let session = { authRequired: false, authMode: 'none', authenticated: true, projects: [], defaultProject: '', user: null, siteName: '', siteTagline: '', siteLogo: '' };
let authMode = 'none';
let currentProject = localStorage.getItem('intence-project') || '';
let currentProjectInfo = null;
// 项目信息缓存：首屏注入或 bootData 已取过就不再重复请求（文章面板要用到）
let projectCache = null;
let activeSlug = null;
// 面板内 tab（如 用户 → 前台会员）当前选中项；切语言 / 重绘时保持住
let panelTabSlug = '';
let dirty = false;

// 服务端把会话 / 清单 / 项目信息直接注进 HTML（首屏直出）：
// 命中时这三样不必各发一次请求，侧栏、项目卡、顶栏图标第一帧就是最终样子。
let bootState = null;
try { bootState = JSON.parse(document.getElementById('intence-boot')?.textContent || 'null'); } catch { bootState = null; }

// 后台语言以「系统 → 后台设置」为准（服务端随首屏一起下发）；没设过才用上次选择/浏览器默认
if (bootState?.adminUi?.lang) setLangValue(bootState.adminUi.lang);

// 静态 DOM 引用与 SIDEBAR_KEY 已迁至 ./core/dom.js、./core/constants.js
let updateInfo = null;

/**
 * 样式合并：后台自己的样式（系统 → 后台设置）覆盖前台样式，留空的项不覆盖。
 * 两层结构一样（colors / fontBody / fontHeading / googleFont），所以直接叠。
 */
function mergeTheme(base, over) {
  if (!over) return base || null;
  const b = base || {};
  const colors = { ...(b.colors || {}) };
  for (const [key, value] of Object.entries(over.colors || {})) if (value) colors[key] = value;
  return {
    ...b,
    colors,
    fontBody: over.fontBody || b.fontBody || '',
    fontHeading: over.fontHeading || b.fontHeading || '',
    googleFont: over.googleFont || b.googleFont || '',
  };
}

/** 外观 → 样式的 8 个语义色 + 字体，实时作用到后台界面 */
function applyThemeVars(theme, root = document.documentElement) {
  const c = theme?.colors || {};
  const set = (key, value) => {
    if (value) root.style.setProperty(key, value);
    else root.style.removeProperty(key);
  };
  set('--accent', c.primary);
  set('--accent-soft', c.primary ? `color-mix(in oklab, ${c.primary} 14%, white)` : '');
  set('--accent-border', c.primary ? `color-mix(in oklab, ${c.primary} 45%, white)` : '');
  set('--bg', c.background);
  set('--surface', c.background ? `color-mix(in oklab, ${c.background} 94%, white)` : '');
  set('--text', c.text);
  set('--muted', c.textSecondary);
  set('--muted-2', c.textSecondary ? `color-mix(in oklab, ${c.textSecondary} 70%, white)` : '');
  set('--heading', c.heading);
  set('--link', c.link);
  set('--on-accent', c.onPrimary);
  set('--border', c.border);
  set('--border-soft', c.border ? `color-mix(in oklab, ${c.border} 55%, white)` : '');
  set('--admin-font', theme?.fontBody || '');
  set('--admin-heading-font', theme?.fontHeading || theme?.fontBody || '');
}

/** 通用品牌：项目 brand 块驱动配色与顶栏图标；没配就退回 style.css 默认值 */
const BRAND_CSS_VARS = [['accent', '--accent'], ['accentSoft', '--accent-soft'], ['accentBorder', '--accent-border']];
function applyBrand(brand) {
  const root = document.documentElement;
  // 站点外观里的主题色 / 字体也作用于后台；「系统 → 后台设置」里配的后台样式再盖一层，
  // 都没配才退回项目 brand 与默认样式
  const adminUi = currentProjectInfo?.adminUi || null;
  const theme = mergeTheme(currentProjectInfo?.theme || brand?.theme || null, adminUi?.style || null);
  applyThemeVars(theme, root);
  applyGoogleFontLink(adminUi?.style?.googleFont || '');
  const themeColor = String(theme?.colors?.primary || currentProjectInfo?.themeColor || brand?.themeColor || '').trim();
  const themeFont = String(theme?.fontBody || currentProjectInfo?.themeFont || brand?.themeFont || '').trim();
  const colors = {
    accent: themeColor || brand?.accent || '',
    accentSoft: themeColor ? `color-mix(in oklab, ${themeColor} 14%, white)` : (brand?.accentSoft || ''),
    accentBorder: themeColor ? `color-mix(in oklab, ${themeColor} 45%, white)` : (brand?.accentBorder || ''),
  };
  for (const [key, cssVar] of BRAND_CSS_VARS) {
    if (colors[key]) root.style.setProperty(cssVar, colors[key]);
    else if (!theme?.colors?.primary) root.style.removeProperty(cssVar);
  }
  if (themeFont && !theme?.fontBody) root.style.setProperty('--admin-font', themeFont);
  // 服务端为登录页注入的默认品牌样式：当前项目没配品牌/主题时撤掉，避免串色
  if (!brand && !theme && !themeColor && !themeFont) document.getElementById('intence-brand-vars')?.remove();
  applyBrandFavicon(brand);
}

/** 标签页图标跟随后台自己的 logo；取不到就退回 index.html 里的内置标记（data URI，不发请求） */
function applyTabFavicon(src) {
  if (!elTabFavicon) return;
  const fallback = elTabFavicon.dataset.defaultHref || 'data:,';
  elTabFavicon.onerror = null;
  elTabFavicon.href = src || fallback;
  if (src) elTabFavicon.onerror = () => {
    elTabFavicon.onerror = null;
    elTabFavicon.href = fallback;
  };
}

/** 顶栏品牌图标只认后台自己的 logo（外观 → 登录页）；没配就留内联标记。
    站点 favicon 不参与：那是前台资源，跨域常要 1s，等它反而先闪一个默认方块。
    #brand-mark 是 <svg>，没有 hidden 这个 IDL 属性（赋值只是挂个 expando，属性写不进去，
    CSS 的 [hidden] 选择器也匹配不到），所以这里一律 setAttribute / removeAttribute。 */
function applyBrandFavicon(brand) {
  const raw = brand?.logo || brand?.favicon || '';
  // logo 是后台资源（媒体库里选出来的 /uploads/… 之类），一律按后台自身的源解析；
  // 不能拿 brand.siteUrl 当基址，否则相对路径会被指到前台域名上，404 就打回内置标记
  const base = location.origin;
  let src = '';
  try { if (raw) src = new URL(raw, base).href; } catch { src = ''; }
  applyTabFavicon(src);
  if (!elBrandFavicon || !elBrandMark) return;
  const showMark = () => {
    elBrandMark.removeAttribute('hidden');
    elBrandFavicon.hidden = true;
  };
  const showLogo = () => {
    elBrandMark.setAttribute('hidden', '');
    elBrandFavicon.hidden = false;
  };
  if (!src) {
    elBrandFavicon.onload = null;
    elBrandFavicon.onerror = null;
    elBrandFavicon.removeAttribute('src');
    showMark();
    return;
  }
  // 服务端可能已把同一个 src 写进 HTML，这时再赋同样的 src 不会再触发 load
  if (elBrandFavicon.getAttribute('src') === src && elBrandFavicon.complete) {
    elBrandFavicon.onload = null;
    elBrandFavicon.onerror = null;
    if (elBrandFavicon.naturalWidth > 0) showLogo();
    else showMark();
    return;
  }
  elBrandFavicon.onload = showLogo;
  elBrandFavicon.onerror = showMark;
  elBrandFavicon.hidden = true;
  elBrandFavicon.src = src;
}

/**
 * 左上角两种形态，由服务端下发的 session.projectSwitcher 决定，同一份代码两路自动切换：
 * - 多项目 / 本地可写注册表（true）：图标 + 项目下拉，能切项目、导入、关闭；
 * - 单项目 / 线上不可写注册表（false）：图标 + 站点名，整块点一下去前台首页。
 */
function applyBrandChrome() {
  const switcher = session?.projectSwitcher !== false;
  // 没有前台地址（既没 siteUrl 也没预览目录）就不摆一个点了没反应的入口
  if (elViewSite) elViewSite.hidden = !viewSiteUrl();
  if (elProjectSwitch) {
    elProjectSwitch.hidden = !switcher;
    if (!switcher) closeProjectMenu();
  }
  if (!elBrandHome || !elBrandHomeName) return;
  if (switcher) {
    elBrandHomeName.textContent = '';
    elBrandHomeName.hidden = true;
    elBrandHome.removeAttribute('href');
    elBrandHome.removeAttribute('target');
    elBrandHome.removeAttribute('title');
    return;
  }
  const name = (lang === 'en' ? (currentProjectInfo?.nameEn || currentProjectInfo?.name) : currentProjectInfo?.name)
    || session?.siteName || '';
  elBrandHomeName.textContent = name;
  elBrandHomeName.hidden = !name;
  // 站点地址优先取 brand.siteUrl（项目配置），其次站点外观里的 site.url，
  // 最后才是 demo 模板的内置预览地址（/preview/）
  const url = String(currentProjectInfo?.brand?.siteUrl || currentProjectInfo?.siteUrl || currentProjectInfo?.previewUrl || '').trim();
  if (!url) {
    // 没配站点地址就只当标题，不要指向后台自己
    elBrandHome.removeAttribute('href');
    elBrandHome.removeAttribute('target');
    elBrandHome.removeAttribute('title');
    return;
  }
  elBrandHome.href = url;
  elBrandHome.target = '_blank';
  elBrandHome.title = t('viewSite');
  elBrandHome.setAttribute('aria-label', `${t('viewSite')}: ${name || url}`);
}

function applySidebarState() {
  const collapsed = localStorage.getItem(SIDEBAR_KEY) === '1';
  document.body.classList.toggle('sidebar-collapsed', collapsed);
  elSidebarReopen.hidden = !collapsed;
  elSidebarToggle.title = t(collapsed ? 'expandSidebar' : 'collapseSidebar');
}

/** 后台列表里的标题跳转到前台对应页面（demo 模板没有正式域名，退回内置预览地址） */
function adminFrontHref(path) {
  const base = currentProjectInfo?.siteUrl || currentProjectInfo?.previewUrl || location.origin;
  try { return new URL(path || '/', base).href; } catch { return path || '/'; }
}
/** 「查看网站」的目标：正式站点优先，其次 demo 的内置预览；都没有就藏起按钮 */
function viewSiteUrl() {
  return String(currentProjectInfo?.siteUrl || currentProjectInfo?.previewUrl || '').trim();
}

// UI 工具（分页 / 转义 / slug / 头像 / 复制 / 下载 / diff）已迁至 ./ui/index.js
async function refreshPendingCount() {
  const btn = document.querySelector('.nav-item[data-slug="content-comments"]');
  if (!btn) return;
  btn.querySelector('.nav-badge')?.remove();
  try {
    const d = await api('/api/admin/comments?status=pending');
    const n = (d.comments || []).length;
    if (n) {
      const badge = document.createElement('span');
      badge.className = 'nav-badge';
      badge.textContent = String(n);
      btn.appendChild(badge);
    }
  } catch { /* 没有评论数据源时静默 */ }
}

function applyStaticI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  elPill.textContent = t('connected');
  // 「退出」文案由 [data-i18n] 统一处理，这里不能再 textContent 覆盖（会清掉内层 span）
  // 顶栏右侧只显示当前后台语言，切换放在「系统 → 后台设置」里
  if (elLangPill) {
    elLangPill.textContent = lang === 'en' ? 'EN' : '中文';
    elLangPill.title = t('adminLangTopbarHint');
  }
  // 登录页文案/输入框随鉴权方式切换，品牌取服务端配置（各站 .env 各配一份）
  applyLoginChrome();
  if (currentProjectInfo) {
    elProjectName.textContent = lang === 'en' ? (currentProjectInfo.nameEn || currentProjectInfo.name) : currentProjectInfo.name;
    const modeKey = currentProjectInfo.publishMode === 'local' ? 'modeLocalShort'
      : currentProjectInfo.publishMode === 'github' ? 'modeGithubShort'
      : currentProjectInfo.source === 'd1' ? 'modeD1Short' : 'modeLocalShort';
    elProjectPath.textContent = currentProjectInfo.id + ' · ' + t(modeKey);
  }
  applyBrand(currentProjectInfo?.brand || session.brand || null);
  applyBrandChrome();
  renderVersionBadge();
  applySidebarState();
}

// ---------------- 项目切换 / 导入 ----------------
/**
 * 项目 = 指向外部目录的指针，不是副本。
 * 下拉里可以切项目、导入新目录、关闭已有项目；「关闭」只从注册表删掉这条指针，
 * 磁盘上的数据目录和前台源码一律不动。预览用的内置项目（locked）不给关闭按钮。
 */
function projectLabel(p) {
  const label = lang === 'en' ? (p.nameEn || p.name) : p.name;
  return label || p.id || '';
}

function renderProjectMenuList(projects) {
  elProjectList.innerHTML = projects.map((p) => `
    <div class="project-item${p.id === currentProject ? ' active' : ''}" data-pid="${esc(p.id)}" role="menuitem" tabindex="0">
      <span class="project-item-name" title="${esc(p.id)}">${esc(projectLabel(p))}</span>
      ${p.locked
        ? `<span class="project-lock" title="${esc(t('projectLockedHint'))}">🔒</span>`
        : `<button class="project-del" type="button" data-del="${esc(p.id)}" title="${esc(t('projectRemove'))}" aria-label="${esc(t('projectRemove'))}">✕</button>`}
    </div>`).join('');
}

function renderProjectMenu() {
  const projects = session.projects || [];
  if (!projects.length) return;
  if (!projects.some((p) => p.id === currentProject)) currentProject = session.defaultProject || projects[0].id;
  const cur = projects.find((p) => p.id === currentProject) || projects[0];
  elProjectCurrentName.textContent = projectLabel(cur);
  renderProjectMenuList(projects);
}

/** 下拉里的错误提示；空字符串隐藏 */
function setProjectMenuError(msg) {
  let box = elProjectMenu.querySelector('.project-error');
  if (!box) {
    box = document.createElement('div');
    box.className = 'project-error';
    elProjectMenu.querySelector('.project-menu-foot').before(box);
  }
  box.textContent = msg || '';
  box.hidden = !msg;
}

function closeProjectMenu() {
  elProjectMenu.hidden = true;
  elProjectCurrent.setAttribute('aria-expanded', 'false');
}

function toggleProjectMenu(force) {
  if (!force) { closeProjectMenu(); return; }
  renderProjectMenu();
  setProjectMenuError('');
  elProjectMenu.hidden = false;
  elProjectCurrent.setAttribute('aria-expanded', 'true');
}

async function switchProject(id) {
  if (id === currentProject) { closeProjectMenu(); return; }
  if (dirty && !confirm(t('discardSwitch'))) return;
  closeProjectMenu();
  currentProject = id;
  localStorage.setItem('intence-project', id);
  dirty = false;
  activeSlug = null;
  await bootData();
}

/** 关闭项目：只摘掉注册表条目，数据目录留给用户自己处理 */
async function removeProject(id) {
  const p = (session.projects || []).find((x) => x.id === id);
  if (!p || p.locked) return;
  const where = p.dir ? `\n\n${p.dir}` : '';
  if (!confirm(t('projectRemoveConfirm', { name: projectLabel(p) }) + where)) return;
  try {
    const r = await api('/api/admin/projects/' + encodeURIComponent(id), { method: 'DELETE' });
    if (Array.isArray(r.projects)) session.projects = r.projects;
    if (r.defaultProject) session.defaultProject = r.defaultProject;
    const wasCurrent = r.removed && r.removed.id === currentProject;
    if (wasCurrent) currentProject = session.defaultProject || session.projects[0]?.id || '';
    renderProjectMenu();
    closeProjectMenu();
    if (wasCurrent) await bootData();
  } catch (e) {
    setProjectMenuError(e.message || String(e));
  }
}

/**
 * 导入项目 = 选一个目录，Intence 扫一遍结构，把路径写进注册表。
 * 数据仍在原目录里，后台只是多了一条能打开它的入口。
 */
function openProjectImport() {
  closeProjectMenu();
  // 本机没启用登录时没有 user 对象，等于是 admin；有登录就必须是管理员
  const role = session?.user?.role || (session?.authRequired ? '' : 'admin');
  if (role !== 'admin') return;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal project-modal">
    <div class="modal-head"><strong>${esc(t('projectImport'))}</strong><button class="btn-mini" data-pclose>✕</button></div>
    <div class="project-modal-body">
      <div class="project-path-row">
        <input id="pim-path" type="text" spellcheck="false" placeholder="${esc(t('projectPathPlaceholder'))}">
        <button class="btn-mini" data-pgoto>${esc(t('projectScan'))}</button>
      </div>
      <div class="hint">${esc(t('projectImportHint'))}</div>
      <div class="project-browse" data-pbrowse></div>
      <div class="project-scan" data-pscanbox hidden></div>
    </div>
    <div class="modal-foot">
      <span class="hint error" data-perr></span>
      <button class="btn-mini" data-pcancel>${esc(t('cancel'))}</button>
      <button class="btn-mini primary" data-padd disabled>${esc(t('projectAdd'))}</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);

  const $ = (sel) => overlay.querySelector(sel);
  const pathInput = $('#pim-path');
  const browseBox = $('[data-pbrowse]');
  const scanBox = $('[data-pscanbox]');
  const errBox = $('[data-perr]');
  const addBtn = $('[data-padd]');
  let draft = null;
  let busy = false;

  function close() { overlay.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  document.addEventListener('keydown', onKey);
  $('[data-pclose]').addEventListener('click', close);
  $('[data-pcancel]').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  function fail(msg) { errBox.textContent = msg || ''; }
  function setBusy(on) {
    busy = on;
    $('[data-pgoto]').disabled = on;
    addBtn.disabled = on || !draft;
  }

  async function browse(dir) {
    fail('');
    browseBox.innerHTML = `<div class="empty">${esc(t('loading'))}</div>`;
    try {
      const r = await api('/api/admin/projects/browse' + (dir ? '?dir=' + encodeURIComponent(dir) : ''));
      pathInput.value = r.dir;
      const roots = (r.roots || []).map((x) =>
        `<button class="chip" type="button" data-jump="${esc(x.path)}">${esc(x.name)}</button>`).join('');
      const list = (r.dirs || []).length
        ? r.dirs.map((d) => `<button class="project-dir${d.project ? ' is-project' : ''}" type="button" data-jump="${esc(d.path)}">
            <span class="project-dir-name">${esc(d.name)}</span>
            ${d.project ? `<span class="project-dir-tag">${esc(t('projectLooksLike'))}</span>` : ''}
          </button>`).join('')
        : `<div class="empty">${esc(t('projectNoSubdir'))}</div>`;
      browseBox.innerHTML = `<div class="project-browse-head">
          <span>${esc(t('projectPickFolder'))}</span>
          <span class="project-browse-roots">${r.parent ? `<button class="chip" type="button" data-jump="${esc(r.parent)}">${esc(t('projectUp'))}</button>` : ''}${roots}</span>
        </div>
        <div class="project-dirs">${list}</div>`;
    } catch (e) {
      browseBox.innerHTML = `<div class="hint error">${esc(e.message || String(e))}</div>`;
    }
  }

  function scanFields(r) {
    const d = r.draft || {};
    const rows = (r.evidence || []).map((ev) =>
      `<li class="${ev.ok ? 'ok' : 'miss'}"><span>${esc(ev.label)}</span><code>${esc(ev.value)}</code></li>`).join('');
    const d1Box = `<div class="project-d1" hidden>
        <label>${esc(t('projectD1Account'))}<input data-f="d1accountId" value=""></label>
        <label>${esc(t('projectD1Database'))}<input data-f="d1databaseId" value=""></label>
        <label>${esc(t('projectD1TokenEnv'))}<input data-f="d1tokenEnv" value="CLOUDFLARE_API_TOKEN"></label>
      </div>`;
    scanBox.innerHTML = `<div class="project-scan-head">
        <strong>${esc(t('projectScanResult'))}</strong>
        <code>${esc(r.dir)}</code>
      </div>
      <ul class="project-evidence">${rows}</ul>
      <div class="project-fields">
        <label>${esc(t('projectId'))}<input data-f="id" value="${esc(d.id || '')}"></label>
        <label>${esc(t('projectName'))}<input data-f="name" value="${esc(d.name || '')}"></label>
        <label>${esc(t('projectNameEn'))}<input data-f="nameEn" value="${esc(d.nameEn || '')}"></label>
        <label>${esc(t('projectDataDir'))}<input data-f="dataDir" value="${esc(d.dataDir || '')}"></label>
        <label>${esc(t('projectSource'))}
          <select data-f="source">
            <option value="file">${esc(t('projectSourceFile'))}</option>
            <option value="d1">${esc(t('projectSourceD1'))}</option>
          </select>
        </label>
      </div>${d1Box}`;
    scanBox.hidden = false;
    const srcSel = scanBox.querySelector('[data-f="source"]');
    const d1Wrap = scanBox.querySelector('.project-d1');
    srcSel.value = d.source === 'd1' ? 'd1' : 'file';
    const syncD1 = () => { if (d1Wrap) d1Wrap.hidden = srcSel.value !== 'd1'; };
    syncD1();
    srcSel.addEventListener('change', syncD1);
    draft = r;
    addBtn.disabled = !(d.dataDir || d.source === 'd1');
  }

  async function scan(dir) {
    fail('');
    scanBox.hidden = true;
    draft = null;
    addBtn.disabled = true;
    setBusy(true);
    try {
      const r = await api('/api/admin/projects/scan?dir=' + encodeURIComponent(dir));
      pathInput.value = r.dir;
      scanFields(r);
    } catch (e) {
      fail(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  browseBox.addEventListener('click', (e) => {
    const jump = e.target.closest('[data-jump]');
    if (jump) { browse(jump.dataset.jump); scan(jump.dataset.jump); }
  });
  $('[data-pgoto]').addEventListener('click', () => {
    const dir = pathInput.value.trim();
    if (dir) { browse(dir); scan(dir); }
  });
  pathInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); const dir = pathInput.value.trim(); if (dir) { browse(dir); scan(dir); } }
  });

  addBtn.addEventListener('click', async () => {
    if (busy || !draft) return;
    const val = (f) => (scanBox.querySelector(`[data-f="${f}"]`)?.value || '').trim();
    const body = { ...(draft.draft || {}) };
    body.id = val('id');
    body.name = val('name');
    body.nameEn = val('nameEn');
    body.dataDir = val('dataDir');
    body.source = val('source') || 'file';
    if (body.source === 'd1') {
      body.d1 = {
        accountId: val('d1accountId'),
        databaseId: val('d1databaseId'),
        tokenEnv: val('d1tokenEnv') || 'CLOUDFLARE_API_TOKEN',
      };
    } else {
      delete body.d1;
    }
    setBusy(true);
    fail('');
    addBtn.textContent = t('projectAdding');
    try {
      const r = await api('/api/admin/projects', { method: 'POST', body: JSON.stringify(body) });
      if (Array.isArray(r.projects)) session.projects = r.projects;
      if (r.defaultProject) session.defaultProject = r.defaultProject;
      close();
      currentProject = r.project?.id || currentProject;
      localStorage.setItem('intence-project', currentProject);
      dirty = false;
      activeSlug = null;
      await bootData();
    } catch (e) {
      fail(e.message || String(e));
      setBusy(false);
      addBtn.textContent = t('projectAdd');
    }
  });

  // 空参数 = 服务端用主目录兜底，先给用户一个能点的起点
  browse('');
}

// ---------------- 登录 ----------------

// 所有请求都用相对路径：页面挂在 /managercenter/ 下时自动带前缀，本地根路径下不变。
// token 模式沿用老后台习惯：只存本机浏览器，15 天免登录。
// Token 存取已迁至 ./core/token.js

// 登录状态机：
//   setup    首次安装（首个访问者建管理员；配了 SETUP_KEY 才要密钥）
//   password 日常用户名密码
//   register 凭邀请码自助注册
//   token    管理 Token 应急通道（隐藏，不默认展示）
//   mfa      密码已通过，等 6 位动态码 / 恢复码
let loginMode = 'password';
let mfaToken = '';

function applyLoginChrome() {
  const tokenMode = loginMode === 'token';
  const setupMode = loginMode === 'setup';
  const bootstrapMode = loginMode === 'bootstrap';
  const registerMode = loginMode === 'register';
  const mfaMode = loginMode === 'mfa';
  const $ = (id) => document.getElementById(id);
  const show = (id, on) => { if ($(id)) $(id).hidden = !on; };
  const elTitle = $('login-title');
  const elHint = $('login-hint');
  const elSubmit = $('login-submit');
  if (elTitle) elTitle.textContent = setupMode || bootstrapMode ? t('createAdmin') : registerMode ? t('registerTitle')
    : mfaMode ? t('mfaTitle') : (session.siteName || (tokenMode ? '站点后台' : t('login')));
  if (elHint) elHint.textContent = setupMode ? t('setupHint') : bootstrapMode ? t('bootstrapHint')
    : registerMode ? t('registerHint') : mfaMode ? t('mfaHint')
      : (session.siteTagline || (tokenMode ? t('loginTokenHint') : t('loginHint')));
  show('login-setup-key', setupMode && Boolean(session.setupKeyRequired));
  show('login-invite-code', registerMode);
  show('login-token', tokenMode);
  show('login-username', !tokenMode && !mfaMode);
  show('login-display', setupMode || registerMode);
  show('login-email', setupMode || registerMode);
  if ($('login-email')) $('login-email').required = setupMode || registerMode;
  show('login-password', !tokenMode && !mfaMode);
  show('login-mfa-code', mfaMode);
  show('login-mfa-recovery', mfaMode);
  if ($('login-setup-key')) $('login-setup-key').required = setupMode && Boolean(session.setupKeyRequired);
  if ($('login-invite-code')) $('login-invite-code').required = registerMode;
  if ($('login-token')) { $('login-token').required = tokenMode; $('login-token').placeholder = t('adminToken'); }
  if ($('login-username')) $('login-username').placeholder = t('loginId');
  if ($('login-password')) $('login-password').placeholder = setupMode || bootstrapMode || registerMode ? t('passwordNew') : t('password');
  if (elSubmit) elSubmit.textContent = setupMode || bootstrapMode ? t('createAdmin') : registerMode ? t('registerSubmit')
    : mfaMode ? t('mfaSubmit') : (tokenMode ? t('enter') : t('login'));
  show('login-foot-hint', tokenMode);
  show('login-invite-toggle', session.inviteOpen && !setupMode && loginMode === 'password');
  show('login-token-toggle', !session.setupRequired && !setupMode && loginMode === 'password');
  show('login-mfa-back', mfaMode);
  const toggle = $('login-token-toggle');
  if (toggle) toggle.textContent = tokenMode ? t('backToPassword') : t('useToken');
  const inviteToggle = $('login-invite-toggle');
  if (inviteToggle) inviteToggle.textContent = registerMode ? t('backToPassword') : t('registerToggle');

  // 登录卡片图标：只认后台自己的 logo（外观 → 登录页），不回退站点 favicon
  const mark = $('login-mark');
  if (mark) {
    let img = $('login-logo');
    const logoUrl = session.brand?.logo || '';
    if (logoUrl) {
      if (!img) {
        img = document.createElement('img');
        img.id = 'login-logo';
        img.className = 'login-logo';
        img.alt = '';
        mark.parentNode.insertBefore(img, mark);
      }
      img.src = logoUrl;
      mark.hidden = true;
    } else {
      mark.hidden = false;
      if (img) img.remove();
    }
  }
}

function showLogin(msg) {
  elOverlay.hidden = false;
  document.getElementById('login-error').textContent = msg || '';
}
function finishLogin(data) {
  session.user = data?.user || null;
  session.authenticated = true;
  session.setupRequired = false;
  session.bootstrapRequired = false;
  mfaToken = '';
  elLogout.hidden = false;
  document.getElementById('security-btn').hidden = false;
  elOverlay.hidden = true;
  applyStaticI18n();
  bootData();
}
async function doLogin(e) {
  e.preventDefault();
  const errEl = document.getElementById('login-error');
  errEl.textContent = '';
  const $ = (id) => document.getElementById(id);
  const post = async (url, body) => {
    const headers = { 'Content-Type': 'application/json', ...(body.token ? { 'x-admin-token': body.token } : {}) };
    let res;
    try { res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) }); }
    catch { errEl.textContent = t('loginError'); return null; }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { errEl.textContent = data.error || t('loginError'); return null; }
    return data;
  };

  // MFA 第二关
  if (loginMode === 'mfa') {
    const body = { mfaToken, code: $('login-mfa-code').value.trim(), recovery: $('login-mfa-recovery').value.trim() };
    if (!body.code && !body.recovery) { errEl.textContent = t('mfaHint'); return; }
    const data = await post('api/login/mfa', body);
    if (data) finishLogin(data);
    return;
  }

  // 首次安装：首个访问者建管理员；只有服务端要求密钥时才校验密钥框
  if (loginMode === 'setup') {
    const body = {
      key: $('login-setup-key').value.trim(), username: $('login-username').value.trim(),
      password: $('login-password').value, name: $('login-display').value.trim(), email: $('login-email').value.trim(),
    };
    if (!body.username || !body.password || !body.email) { errEl.textContent = t('loginError'); return; }
    if (session.setupKeyRequired && !body.key) { errEl.textContent = t('loginError'); return; }
    const data = await post('api/setup', body);
    if (data) finishLogin(data);
    return;
  }

  // 邀请码注册
  if (loginMode === 'register') {
    const body = {
      code: $('login-invite-code').value.trim(), username: $('login-username').value.trim(),
      password: $('login-password').value, name: $('login-display').value.trim(), email: $('login-email').value.trim(),
    };
    if (!body.code || !body.username || !body.password || !body.email) { errEl.textContent = t('loginError'); return; }
    const data = await post('api/register', body);
    if (data) finishLogin(data);
    return;
  }

  // 管理 Token 应急通道
  if (loginMode === 'token') {
    const token = $('login-token').value.trim();
    if (!token) { errEl.textContent = t('loginError'); return; }
    const data = await post('api/login', { token });
    if (!data) return;
    saveAdminToken(token);
    if (data.bootstrapRequired) { loginMode = 'bootstrap'; applyLoginChrome(); showLogin(); return; }
    finishLogin(data);
    return;
  }

  // 老 bootstrap（token 已验过，保留兼容）
  if (loginMode === 'bootstrap') {
    const body = { username: $('login-username').value.trim(), password: $('login-password').value, token: loadAdminToken() };
    const data = await post('api/bootstrap', body);
    if (data) finishLogin(data);
    return;
  }

  // 日常用户名密码
  const body = { username: $('login-username').value.trim(), password: $('login-password').value };
  if (!body.username || !body.password) { errEl.textContent = t('loginError'); return; }
  const data = await post('api/login', body);
  if (!data) return;
  if (data.mfaRequired) {
    mfaToken = data.mfaToken || '';
    loginMode = 'mfa';
    applyLoginChrome();
    showLogin();
    return;
  }
  finishLogin(data);
}
function toggleLoginMode(mode) {
  loginMode = mode;
  document.getElementById('login-error').textContent = '';
  applyLoginChrome();
  showLogin();
}
async function doLogout() {
  clearAdminToken();
  try { await fetch('api/logout', { method: 'POST' }); } catch { /* 离线也允许退出 */ }
  session.authenticated = false;
  session.user = null;
  mfaToken = '';
  loginMode = session.setupRequired ? 'setup' : 'password';
  document.getElementById('security-btn').hidden = true;
  elNav.innerHTML = '';
  elPanel.innerHTML = '';
  applyLoginChrome();
  showLogin();
}

// ---------------- 菜单 ----------------

/**
 * 清单项可以声明 parent：挂到父面板里当一个内页 tab，不单独占侧栏菜单。
 * 一个数据表（比如前台会员）本来就不该和它所属的面板（用户）平级。
 */
function isEmbeddedItem(item) {
  return Boolean(item?.parent)
    && (manifest.items || []).some((p) => p.slug === item.parent && p.enabled);
}

/** 编辑角色不能看的项；挂靠面板的项跟随父面板的限制，别从 tab 绕进去 */
function editorDenied(item) {
  if (!item) return false;
  return EDITOR_DENIED.has(item.slug) || Boolean(item.parent && EDITOR_DENIED.has(item.parent));
}

function panelChildren(item) {
  const isEditor = session.user?.role === 'editor';
  return (manifest.items || []).filter((x) => x.enabled && x.parent === item?.slug && !(isEditor && editorDenied(x)));
}

function renderNav() {
  const isEditor = session.user?.role === 'editor';
  const items = manifest.items.filter((x) => x.enabled && !isEmbeddedItem(x) && !(isEditor && editorDenied(x)));
  const groups = new Map();
  for (const item of items) {
    const group = lang === 'en' ? (item.groupEn || item.group) : item.group;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(item);
  }
  const order = lang === 'en' ? GROUP_ORDER_EN : GROUP_ORDER;
  const names = [...groups.keys()].sort((a, b) => {
    const ai = order.indexOf(a), bi = order.indexOf(b);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.localeCompare(b);
  });
  elNav.innerHTML = names.map((name) => {
    const rows = groups.get(name).map((item) => {
      const label = lang === 'en' ? (item.nameEn || item.name) : item.name;
      return `<button class="nav-item ${item.slug === activeSlug ? 'active' : ''}" data-slug="${item.slug}">
        <span class="nav-label">${esc(label)}</span><span class="kind">${kindLabel(item.kind)}</span>
      </button>`;
    }).join('');
    // 「当前项目」由侧栏项目卡本身表示，不再单独渲染分组标题
    const title = (name === '当前项目' || name === 'Current project') ? '' : `<div class="group-title">${esc(name)}</div>`;
    return `<div class="group">${title}${rows}</div>`;
  }).join('');
  elNav.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.slug));
  });
}

function navigate(slug) {
  if (dirty && !confirm(t('discardLeave'))) return;
  let item = manifest.items.find((x) => x.slug === slug);
  // 挂靠面板的项（如「前台会员」）不单独开一页：转到父面板并直接切到它的 tab
  const want = item?.parent ? item.slug : '';
  if (want) item = manifest.items.find((x) => x.slug === item.parent && x.enabled) || item;
  const slugNow = item?.slug || slug;
  activeSlug = slugNow;
  dirty = false;
  elNav.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.slug === slugNow));
  if (location.hash !== `#${slugNow}`) history.replaceState(null, '', `#${slugNow}`);
  showItem(item, want);
}

function showItem(item, want) {
  if (!item) return;
  elPanel.classList.remove('is-overview');
  document.getElementById('project-card').classList.remove('is-current');
  const name = lang === 'en' ? (item.nameEn || item.name) : item.name;
  const children = panelChildren(item);
  const remembered = panelTabSlug && (panelTabSlug === item.slug || children.some((x) => x.slug === panelTabSlug))
    ? panelTabSlug : item.slug;
  const wantSlug = (want && children.some((x) => x.slug === want)) ? want : remembered;
  panelTabSlug = wantSlug;
  const target = wantSlug === item.slug ? item : (children.find((x) => x.slug === wantSlug) || item);
  elPanel.innerHTML = `
    <div class="panel-head">
      <h1>${esc(name)}</h1>
      <span class="slug" title="${t('slugTip')}">${esc(item.slug)}</span>
      <span class="kind">${kindLabel(item.kind)}</span>
      <span class="save-state" id="save-state"></span>
    </div>
    <div class="hint" id="panel-hint">${esc(pick(target, 'hintEn', 'hint') || t('selectHint'))}<span class="source">${t('target')}: <code id="panel-target">${esc(target.api || target.source || '—')}</code></span></div>
    ${children.length ? '<div class="toolbar panel-tabs" id="panel-tabs"></div>' : ''}
    <div id="editor"><div class="empty">${t('loading')}</div></div>`;
  if (children.length) renderPanelTabs(item, children, wantSlug);
  loadEditor(target);
}

/** 面板内 tab：第一个是面板自身，其后是 parent 指向它的清单项 */
function renderPanelTabs(item, children, wantSlug) {
  const bar = document.getElementById('panel-tabs');
  if (!bar) return;
  const tabs = [item, ...children];
  const label = (x) => (lang === 'en' ? (x.nameEn || x.name) : x.name) || x.slug;
  // 面板自身的 tab 可以另起一个名字（如「用户」在页内叫「后台用户」，跟前台会员区分），
  // 名字写在清单里，代码不认站点。
  const tabLabel = (x, self) => {
    const custom = lang === 'en' ? (x.tabNameEn || x.tabName) : (x.tabName || x.tabNameEn);
    return (self && custom) ? custom : label(x);
  };
  bar.innerHTML = tabs.map((x) =>
    `<button class="chip${x.slug === wantSlug ? ' active' : ''}" data-panel-tab="${esc(x.slug)}">${esc(tabLabel(x, x === item))}</button>`).join('');
  bar.querySelectorAll('[data-panel-tab]').forEach((b) => b.addEventListener('click', async () => {
    if (b.classList.contains('active')) return;
    if (dirty && !confirm(t('discardLeave'))) return;
    dirty = false;
    bar.querySelectorAll('[data-panel-tab]').forEach((x) => x.classList.toggle('active', x === b));
    const next = tabs.find((x) => x.slug === b.dataset.panelTab);
    panelTabSlug = next.slug;
    const tgt = document.getElementById('panel-target');
    if (tgt) tgt.textContent = next.api || next.source || '—';
    const box = document.getElementById('editor');
    if (box) box.innerHTML = `<div class="empty">${t('loading')}</div>`;
    await loadEditor(next);
  }));
}

const visitSourceLabel = (key) => ({
  direct: t('visitDirect'), search: t('visitSearch'), social: t('visitSocial'), other: t('visitOther'),
}[key] || key);
function visitRankTable(rows, head, labelFn = (x) => x) {
  return rows.length
    ? `<table class="data-table"><thead><tr><th>${esc(head)}</th><th>${t('count')}</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(labelFn(r.name))}</td><td>${r.count}</td></tr>`).join('')}</tbody></table>`
    : `<div class="empty small">${esc(t('visitNoData'))}</div>`;
}
const VISIT_PERIODS = [
  ['today', 'visitPeriodToday'], ['yesterday', 'visitPeriodYesterday'],
  ['7d', 'visitPeriod7'], ['14d', 'visitPeriod14'], ['month', 'visitPeriodMonth'],
];
function visitPeriodSelect(current) {
  return `<select class="visit-period-select" id="ov-period" title="${esc(t('visitPeriod'))}">`
    + VISIT_PERIODS.map(([v, k]) => `<option value="${v}"${v === current ? ' selected' : ''}>${esc(t(k))}</option>`).join('')
    + '</select>';
}
function visitDetailNoteText(v) {
  const rangeViews = Number(v?.range?.views) || 0;
  const detailViews = Number(v?.detailViews) || 0;
  return detailViews < rangeViews ? t('visitDetailPartial') : '';
}

/** 概览：统计卡 + 最近文章 + 快捷入口（默认落地页） */
async function renderOverview(preloaded) {
  activeSlug = null;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  elPanel.classList.add('is-overview');
  elNav.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
  document.getElementById('project-card').classList.add('is-current');
  elPanel.innerHTML = `<div class="panel-head">
      <h1>${esc(t('overview'))}</h1>
      ${session.user?.role === 'admin' && currentProjectInfo?.publishConfigured
        ? `<button class="btn-mini primary" id="publish-site" title="${esc(t('publishSiteHint'))}">${esc(t('publishSite'))}</button>` : ''}
    </div>
    <div id="ov-update" hidden></div>
    <div class="overview-stats" id="ov-stats"><div class="empty small">${esc(t('loading'))}</div></div>
    <div class="overview-cols">
      <div class="card"><h2>${esc(t('recentArticles'))}</h2><div id="ov-recent">${esc(t('loading'))}</div></div>
      <div class="card"><h2>${esc(t('quickEntry'))}</h2><div class="quick-grid" id="ov-quick"></div></div>
    </div>
    <div class="overview-visits" id="ov-visits" style="margin-top:14px"></div>
    ${session.user?.role === 'admin' && !adminIpsManagedInPanel() ? `<div id="ov-admin-ips" style="margin-top:14px"></div>` : ''}`;
  try {
    const d = preloaded || await api('/api/admin/overview');
    const c = d.counts || {};
    const stat = (k, v, sub) => `<div class="stat"><span class="stat-k">${esc(t(k))}</span><span class="stat-n">${esc(v)}</span><span class="stat-sub">${esc(sub || '')}</span></div>`;
    const stats = [
      stat('articles', c.articles ?? '—', t('ovArticlesSub', { n: c.published ?? 0 })),
      stat('stateScheduled', c.scheduled ?? '—', t('ovScheduledSub')),
    ];
    if (d.visits) {
      const rv = d.visits.range || {};
      stats.push(stat('visitors', rv.visitors ?? 0, t('visitPeriodToday')));
      stats.push(stat('views', rv.views ?? 0, t('visitPeriodToday')));
      const detailNote = `<span class="visit-detail-note">${esc(visitDetailNoteText(d.visits))}</span>`;
      const admin = session.user?.role === 'admin';
      const srcRows = d.visits.sources || [];
      const refRows = d.visits.referrers || [];
      const hasVisitData = (Number(d.visits.total?.views) || 0) + (Number(d.visits.range?.views) || 0) > 0;
      document.getElementById('ov-visits').innerHTML = `
        <div class="card">
          <div class="visit-head"><h2>${esc(t('visitSourcesTitle'))}${detailNote}</h2>
            ${admin && hasVisitData ? `<button class="text-btn" id="ov-visits-clear" title="${esc(t('visitClearHint'))}">${esc(t('visitClearShort'))}</button>` : ''}</div>
          ${srcRows.length || refRows.length
            ? `<div class="visit-block">${visitRankTable(srcRows, t('visitSources'), visitSourceLabel)}</div>
               <div class="visit-block">${visitRankTable(refRows, t('visitReferrers'))}</div>`
            : `<div class="empty small">${esc(t('visitNoData'))}</div>`}
        </div>
        <div class="card">
          <div class="visit-head"><h2>${esc(t('visitPages'))}${detailNote}</h2>${visitPeriodSelect(d.visits.period || 'today')}</div>
          <div id="ov-pages-body">${visitRankTable((d.visits.pages || []).slice(0, 10), t('visitPages'), (p) => p)}</div>
        </div>`;
      document.getElementById('ov-visits-clear')?.addEventListener('click', () => clearVisitStats());
      const sel = document.getElementById('ov-period');
      if (sel) sel.addEventListener('change', async () => {
        const body = document.getElementById('ov-pages-body');
        body.innerHTML = `<div class="empty small">${esc(t('loading'))}</div>`;
        try {
          const next = await api('/api/admin/visits?period=' + encodeURIComponent(sel.value));
          body.innerHTML = visitRankTable((next.pages || []).slice(0, 10), t('visitPages'), (p) => p);
          document.querySelectorAll('#ov-visits .visit-detail-note').forEach((n) => { n.textContent = visitDetailNoteText(next); });
        } catch (e) {
          body.innerHTML = `<div class="hint error">${esc(e.message)}</div>`;
        }
      });
    }
    renderUpdateBanner(document.getElementById('ov-update'));
    document.getElementById('ov-stats').innerHTML = stats.join('');
    if (session.user?.role === 'admin') renderAdminIps();
    document.getElementById('ov-recent').innerHTML = (d.recent || []).length
      ? `<div class="recent-list">${d.recent.map((a) => `<button class="recent-row" data-slug="${esc(a.slug)}">
          <span class="recent-title">${esc(a.title)}</span>
          <span class="recent-date">${esc(String(a.pubDate || '').slice(0, 10))}</span>
          ${a.scheduled ? `<span class="badge badge-scheduled">${t('stateScheduled')}</span>` : ''}
        </button>`).join('')}</div>`
      : `<div class="empty small">${esc(t('ovNoArticles'))}</div>`;
    document.querySelectorAll('.recent-row').forEach((b) => b.addEventListener('click', () => navigate('content-articles')));
  } catch (e) {
    document.getElementById('ov-stats').innerHTML = `<div class="hint error">${esc(e.message)}</div>`;
  }
  const quick = [
    ['content-articles', 'articles'], ['content-media', 'media'], ['content-pages', 'pages'],
    ['content-taxonomy', 'taxonomy'], ['config-site', 'siteInfo'], ['system-users', 'users'],
  ];
  document.getElementById('ov-quick').innerHTML = quick.map(([slug, key]) =>
    `<button class="quick-btn" data-slug="${esc(slug)}">${esc(t(key))}<span>→</span></button>`).join('');
  document.querySelectorAll('.quick-btn').forEach((b) => b.addEventListener('click', () => navigate(b.dataset.slug)));
  document.getElementById('publish-site')?.addEventListener('click', publishSite);
}

/**
 * 「统计清理」是通用能力，不受清单里 tabs 写没写影响：
 * 只要「代码统计」面板启用，这一栏就一定会挂上去，概览里的同款区块就不再重复渲染。
 * （0.6.13 及以前这里要求清单显式声明 visitsAdmin，老站点清单没写就退回概览。）
 */
function adminIpsManagedInPanel() {
  const item = (manifest?.items || []).find((x) => x.slug === 'system-codes' && x.enabled !== false);
  return Boolean(item && item.kind === 'codes');
}

/** 「统计排除 IP」区块：列出规则、增删（登录后 IP 由后台自动记入） */
async function renderAdminIps(hostEl) {
  const host = hostEl || document.getElementById('ov-admin-ips');
  if (!host) return;
  const standalone = host.id === 'ov-admin-ips';
  try {
    const d = await api('/api/admin/admin-ips');
    const rules = d.rules || [];
    host.innerHTML = `${standalone ? `<h2>${esc(t('visitAdminIps'))}</h2><div class="card">` : ''}
      ${standalone ? '' : `<h3>${esc(t('visitAdminIps'))}</h3>`}
      <div id="ips-list">${rules.length
        ? rules.map((r) => `<div class="admin-ip-row"><code>${esc(r)}</code>
            <button class="btn-mini" data-ip="${esc(r)}" title="${esc(t('visitAdminIpsRemove'))}">×</button></div>`).join('')
        : `<div class="empty small">${esc(t('visitAdminIpsEmpty'))}</div>`}</div>
      <form id="ips-form" style="display:flex;gap:8px;margin-top:10px" autocomplete="off">
        <input class="input" name="rule" placeholder="43.172.0.0/16" size="30" required>
        <button class="btn-mini primary" type="submit">${esc(t('visitAdminIpsAdd'))}</button>
      </form>
      <p class="hint">${esc(t('visitAdminIpsHint'))}</p>
      ${standalone ? '</div>' : ''}`;
    host.querySelectorAll('#ips-list button[data-ip]').forEach((b) => b.addEventListener('click', async () => {
      try {
        await api('/api/admin/admin-ips/remove', { method: 'POST', body: JSON.stringify({ rule: b.dataset.ip }) });
        renderAdminIps(host);
      } catch (e) { alert(e.message); }
    }));
    host.querySelector('#ips-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const input = ev.currentTarget.elements.rule;
      try {
        await api('/api/admin/admin-ips/add', { method: 'POST', body: JSON.stringify({ rule: input.value }) });
        renderAdminIps(host);
      } catch (e) { alert(e.message); }
    });
  } catch (e) {
    host.innerHTML = `<div class="hint error">${esc(e.message)}</div>`;
  }
}

/** 清空当前项目的访客统计（概览与「代码统计 → 统计清理」共用） */
async function clearVisitStats(onDone) {
  if (session.user?.role !== 'admin' || !confirm(t('visitClearConfirm'))) return;
  try {
    const r = await api('/api/admin/visits/clear', { method: 'POST', body: JSON.stringify({}) });
    const rm = r.removed || {};
    alert(t('visitClearDone', { visitors: rm.visitors ?? 0, views: rm.views ?? 0 }));
    if (onDone) onDone();
    else renderOverview();
  } catch (e) { alert(e.message); }
}

async function publishSite() {
  const btn = document.getElementById('publish-site');
  if (!btn || !confirm(t('publishSiteConfirm'))) return;
  const original = btn.textContent;
  btn.disabled = true;
  btn.textContent = t('publishingSite');
  try {
    const r = await api('/api/admin/publish', { method: 'POST', body: JSON.stringify({}) });
    alert(r.baselineCreated
      ? t('publishBaselineCreated')
      : r.unchanged || !r.changed
        ? t('publishNoChanges')
        : t('publishedSite', { n: r.changed, sha: String(r.sha || '').slice(0, 7) }));
  } catch (e) {
    alert(e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
}

// setSaveState 已迁至 ./ui/index.js

function withProject(url) {
  if (!currentProject || !url.startsWith('/api/')) return url;
  if (url === '/api/session' || url === '/api/login' || url === '/api/logout') return url;
  return url + (url.includes('?') ? '&' : '?') + 'project=' + encodeURIComponent(currentProject);
}
async function api(url, options = {}) {
  // 相对路径：从 /managercenter/ 打开时请求落到 /managercenter/api/*，从 / 打开时落到 /api/*
  // 超时兜底：跨境链路上连接偶尔会半死不断，没有超时的话页面会一直停在「加载中」
  const { timeout = 30000, ...rest } = options;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(withProject(url).replace(/^\//, ''), {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...tokenHeader(), ...(options.headers || {}) },
      ...rest,
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new Error(e?.name === 'AbortError' ? t('requestTimeout') : t('requestFailed'));
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) { showLogin(); throw new Error('unauthorized'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/** 列表接口按页取数：翻页/改每页条数/搜索时才重新请求 */
function listParams(key, q = '') {
  const size = pageSizeOf(key);
  const page = Math.max(1, pageState[key] || 1);
  const params = new URLSearchParams({ offset: String((page - 1) * size), limit: String(size) });
  if (q) params.set('q', q);
  return params.toString();
}
function pageParamsFor(key, page, q = '') {
  const size = pageSizeOf(key);
  const params = new URLSearchParams({ offset: String((Math.max(1, page) - 1) * size), limit: String(size) });
  if (q) params.set('q', q);
  return params.toString();
}

/**
 * 首屏只取第一页；之后在浏览器空闲时按顺序预取后续页并缓存。
 * 命中缓存的翻页是同步的；搜索/改每页条数/任何写入都会 reset，避免旧数据回魂。
 */
function createPagePrefetch(fetchPage, isAlive = () => true) {
  const cache = new Map();
  let gen = 0, timer = null, next = 2, totalPages = 1;
  function cancel() { gen++; clearTimeout(timer); timer = null; }
  function reset(count) {
    cancel(); cache.clear(); next = 2;
    totalPages = Math.max(1, Number(count) || 1);
  }
  function setTotal(count) { totalPages = Math.max(1, Number(count) || 1); }
  function schedule() {
    if (timer || next > totalPages) return;
      timer = setTimeout(async () => {
        timer = null;
        const myGen = gen;
        if (myGen !== gen || !isAlive()) return;
        const page = next++;
      if (myGen !== gen || cache.has(page)) { if (myGen === gen) schedule(); return; }
      try {
        const data = await fetchPage(page);
        if (myGen !== gen) return;
        cache.set(page, data);
        schedule();
      } catch {
        // 后台预取失败不打扰界面，翻到那页时会重新请求
        if (myGen === gen) schedule();
      }
    }, 250);
  }
  return { reset, setTotal, schedule, get: (page) => cache.get(page), put: (page, data) => cache.set(page, data) };
}

/**
 * 远程分页面板的取数骨架（评论 / 留言 / 点击 / 点赞 / 404 / 跳转 / 数据集共用）。
 *
 * 文章与产品是手写的同一套流程，这里抽出来避免每个面板各写一遍缓存与页码状态；
 * fetchPage(page) 返回 { rows, total, page, limit }，draw(rows, info) 只负责画表。
 * 搜索、筛选条件变了要先 reset() 再 load()，否则会拿旧查询的缓存页。
 */
function remoteListPager(key, box, fetchPage, draw) {
  let rows = [], total = 0, page = 1, limit = pageSizeOf(key);
  const prefetch = createPagePrefetch((pg) => fetchPage(pg), () => box.isConnected);
  function apply(r) {
    rows = r.rows || [];
    total = Number(r.total || 0);
    page = Number(r.page || 1);
    limit = Number(r.limit || pageSizeOf(key));
    prefetch.setTotal(Math.ceil(total / limit));
  }
  async function load(redraw = true) {
    // 每页条数变了，缓存里的页还是旧切片（30 条那版），必须整批作废重新取
    if (pageSizeOf(key) !== limit) prefetch.reset();
    const want = Math.max(1, pageState[key] || 1);
    let r = prefetch.get(want);
    try {
      if (!r) { r = await fetchPage(want); prefetch.put(want, r); }
      apply(r);
    } catch (e) { setSaveState(e.message, 'err'); }
    if (redraw) draw(rows, paginateRemote(key, { count: total, page, limit }));
    prefetch.schedule();
  }
  /** 搜索/筛选/写入之后：清缓存回第一页，旧页不能留着回魂 */
  function reset() { prefetch.reset(); pageState[key] = 1; }
  return { load, reset, info: () => paginateRemote(key, { count: total, page, limit }) };
}

/** 列表接口的页对象：不同接口把行放在不同字段里，这里统一成 {rows,total,page,limit} */
function pageRows(field, d) {
  return {
    rows: (d && d[field]) || [],
    total: Number(d && d.total || 0),
    // 服务端按页返回时一定带 page / limit；全量形状（没带 limit）只取第一段
    page: Number(d && d.page) || 1,
    limit: Number(d && d.limit) || (d && d[field] && d[field].length) || 30,
  };
}

/**
 * 通用数据集面板（清单 kind = "dataset"）。
 *
 * 只读表格：列由服务端数据集声明（key / label / labelEn / render），
 * render 是下面 DATASET_CELLS 里的渲染器名，认不出就按纯文本画。
 * 站点相关的读法都在服务端，这里不认识任何表名或站点名。
 */
const DATASET_CELLS = {
  text: (v) => esc(v == null ? '' : String(v)),
  number: (v) => String(Number(v) || 0),
  date: (v) => (v ? esc(String(v).slice(0, 10)) : '—'),
  // 头像是直连站点 CDN 的图片；加载失败不影响其它列
  member: (v, row) => {
    const avatar = row.avatar
      ? `<img class="dataset-avatar" src="${esc(row.avatar)}" alt="" loading="lazy" onerror="this.remove()" />` : '';
    const name = `<span class="row-name" style="display:inline">${esc(row.name || '—')}</span>`;
    const id = row.id ? `<br><span class="sub">#${esc(String(row.id).slice(0, 8))}</span>` : '';
    const joined = row.created_at
      ? `<br><span class="sub">${esc(t('datasetJoined'))} ${esc(String(row.created_at).slice(0, 10))}</span>` : '';
    return `${avatar}${name}${id}${joined}`;
  },
  // 收藏：计数徽标 + 第一条「缩略图 + 标题」，没有预览数据就只显示 slug
  favorites: (v, row) => {
    const count = Number(row.saved) || 0;
    const fav = (row.favorites || [])[0];
    const badge = `<span class="dataset-badge">${count}</span>`;
    if (!fav) return `${badge}<div class="sub">—</div>`;
    const thumb = fav.image
      ? `<img class="dataset-thumb" src="${esc(fav.image)}" alt="" loading="lazy" onerror="this.remove()" />` : '';
    return `${badge}<div>${thumb}<span class="dataset-title">${esc(fav.name || fav.slug)}</span></div>`;
  },
};

function renderDataset(box, item, data) {
  const KEY = 'dataset:' + (item.dataset || item.slug);
  const id = item.dataset || item.slug;
  let columns = Array.isArray(data?.columns) ? data.columns : [];
  let query = '';
  let timer = null;
  let caret = null;
  const label = (c) => (lang === 'en' ? (c.labelEn || c.label) : (c.label || c.labelEn)) || c.key;
  const cell = (c, row) => (DATASET_CELLS[c.render] || DATASET_CELLS.text)(row[c.key], row);
  const fetchPage = async (pg) => {
    const d = await api(`/api/admin/dataset/${encodeURIComponent(id)}?` + pageParamsFor(KEY, pg, query.trim()));
    // 列定义随每一页一起下发；第一页拿到就够画表了
    if (!columns.length && Array.isArray(d.columns)) columns = d.columns;
    return pageRows('items', d);
  };
  const pager = remoteListPager(KEY, box, fetchPage, draw);
  function draw(rows, info) {
    if (!columns.length) {
      box.innerHTML = `<div class="empty">${esc(t('datasetEmpty'))}</div>`;
      return;
    }
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="dataset-search" placeholder="${esc(t('datasetSearch'))}" value="${esc(query)}" />
        <span class="count">${info.count}</span>
      </div>
      <div class="hint">${esc(t('datasetHint'))}</div>
      <div class="card"><table class="data-table"><thead><tr>
        ${columns.map((c) => `<th>${esc(label(c))}</th>`).join('')}
      </tr></thead><tbody>${rows.length
        ? rows.map((r) => `<tr>${columns.map((c) => `<td>${cell(c, r)}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${Math.max(1, columns.length)}" class="empty">${esc(t('datasetEmpty'))}</td></tr>`}</tbody></table></div>
      ${pagerHtml(KEY, info, query ? t('filteredNote', { count: info.count }) : '')}`;
    const input = box.querySelector('#dataset-search');
    input.addEventListener('input', () => {
      query = input.value;
      caret = input.selectionStart;
      pager.reset();
      clearTimeout(timer);
      timer = setTimeout(() => pager.load(), 200);
    });
    bindPager(box, KEY, () => pager.load());
    if (caret !== null) {
      const next = box.querySelector('#dataset-search');
      if (next) { next.focus(); next.setSelectionRange(caret, caret); }
      caret = null;
    }
  }
  box.innerHTML = `<div class="empty">${esc(t('loading'))}</div>`;
  pager.load();
}

async function loadEditor(item) {
  const box = document.getElementById('editor');
  if (session.user?.role === 'editor' && editorDenied(item)) {
    box.innerHTML = `<div class="hint error">${esc(t('userDenied'))}</div>`;
    return;
  }
  try {
    // 通用数据集：清单只声明 dataset id，列定义与 SQL 都在服务端，这里只负责画表
    // （列定义随第一页一起下来，面板自己取第一页，不再预拉全量）
    if (item.kind === 'dataset') return renderDataset(box, item, null);
    switch (item.slug) {
      case 'content-articles': {
        // 只取第一页；列表与项目信息并行取，编辑器要用的类目/作者不在这里等
        const [list, project] = await Promise.all([
          api('/api/admin/articles?' + listParams('articles')),
          projectInfoFor(),
        ]);
        return renderArticles(box, list, project);
      }
      case 'content-media': return renderMedia(box);
      case 'content-types': return renderContentTypes(box);
      case 'content-deals': return renderDeals(box, await api('/api/admin/deals'));
      case 'content-affiliate': return renderTabs(box, item);
      case 'content-tools': return renderTools(box, await api('/api/admin/tools'));
      case 'content-pages': return renderPages(box, await api('/api/admin/pages'));
      case 'content-taxonomy': return renderTaxonomy(box, await api('/api/admin/taxonomy'), item);
      case 'config-site': return renderSite(box, item, await api('/api/admin/site'));
      case 'appearance-style': return renderStyle(box, item, await api('/api/admin/theme'));
      case 'system-settings':
      // 老清单里这条叫「登录页」，现在并进后台设置；两处都指向同一个面板
      case 'appearance-login': return renderAdminSettings(box, item, await api('/api/admin/admin-ui'));
      case 'system-smtp': return renderSmtp(box, item, await api('/api/admin/smtp'));
      case 'appearance-header': return renderHeader(box, await api('/api/admin/nav'));
      case 'appearance-footer': return renderFooter(box, await api('/api/admin/footer'));
      case 'appearance-blocks': return renderBlocks(box, await api('/api/admin/blocks'));
      // 下面这些列表都改成面板自己取第一页（默认 30 条），翻页/搜索再向服务端要
      case 'content-comments': return renderComments(box);
      case 'content-messages': return renderMessages(box);
      case 'content-likes': return renderD1Stats(box, 'likes');
      case 'content-clicks': return renderD1Stats(box, 'clicks');
      case 'system-redirects': return renderRedirects(box);
      case 'system-users': return renderUsers(box, await api('/api/admin/users'));
      case 'system-notfounds': return renderNotFounds(box);
      case 'system-codes':
      case 'system-visits': return renderCodes(box, item, await api('/api/admin/codes'));
      default: box.innerHTML = `<div class="empty">${t('notConnected')}</div>`;
    }
  } catch (e) {
    if (e.message === 'unauthorized') return;
    const msg = e.status === 404 ? t('apiNotFound') : e.message;
    box.innerHTML = `<div class="hint error">${esc(msg)}</div>`;
  }
}

// ---------------- 媒体库（上传目录的图片列表 / 上传 / 引用检查 / 选图器） ----------------

async function renderMedia(box) {
  let query = '', page = 1, size = 30, total = 0, items = [];
  let view = localStorage.getItem('intence-media-view') === 'list' ? 'list' : 'grid';
  const sizes = [30, 50, 100];
  async function load() {
    const d = await api(`/api/admin/media?offset=${(page - 1) * size}&limit=${size}&q=${encodeURIComponent(query)}`);
    items = d.items || []; total = d.total || 0;
  }
  function tile(x) {
    if (view === 'list') {
      return `<div class="media-row" data-url="${esc(x.url)}">
        <img class="media-row-thumb" src="${esc(x.url)}" alt="" loading="lazy" />
        <div class="media-row-info"><div class="media-name">${esc(x.title || x.name)}</div>
          <div class="media-meta">${esc(x.name)} · ${(x.bytes / 1024).toFixed(1)} KB · ${esc(String(x.mtime).slice(0, 10))}</div></div>
        <button class="btn-mini media-view" data-url="${esc(x.url)}">${t('view')}</button>
      </div>`;
    }
    return `<div class="media-tile" data-url="${esc(x.url)}">
      <div class="media-thumb"><img src="${esc(x.url)}" alt="${esc(x.alt || x.name)}" loading="lazy" /></div>
      <div class="media-name" title="${esc(x.name)}">${esc(x.title || x.name)}</div>
      <div class="media-meta">${(x.bytes / 1024).toFixed(1)} KB · ${esc(String(x.mtime).slice(0, 10))}</div>
      <button class="btn-mini media-view" data-url="${esc(x.url)}">${t('view')}</button>
    </div>`;
  }
  function draw() {
    const pages = Math.max(1, Math.ceil(total / size));
    page = Math.min(Math.max(1, page), pages);
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="media-search" placeholder="${t('mediaSearch')}" value="${esc(query)}" />
        <button class="btn-mini primary" id="media-upload">+ ${t('mediaUpload')}</button>
        <input type="file" id="media-file" accept="image/*" multiple style="display:none" />
        <span class="count">${total}</span>
        <span class="spacer"></span>
        <div class="view-switch" role="group" aria-label="${esc(t('mediaView'))}">
          <button class="btn-mini ${view === 'grid' ? 'active' : ''}" data-view="grid">${t('mediaGrid')}</button>
          <button class="btn-mini ${view === 'list' ? 'active' : ''}" data-view="list">${t('mediaList')}</button>
        </div>
      </div>
      <div class="hint">${esc(t('selectHint'))}</div>
      ${items.length ? `<div class="${view === 'grid' ? 'media-grid' : 'media-list'}">${items.map(tile).join('')}</div>` : `<div class="empty">${t(query ? 'noCategoryMatch' : 'mediaEmpty')}</div>`}
      <div class="pager">
        <span class="pager-info">${total} · ${page}/${pages}</span>
        <button class="btn-mini" data-mp="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${t('prevPage')}</button>
        <button class="btn-mini" data-mp="${page + 1}" ${page >= pages ? 'disabled' : ''}>${t('nextPage')}</button>
        <label class="pager-size">${t('perPage')}<select id="media-size">${sizes.map((n) => `<option value="${n}" ${n === size ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>`;
    const search = box.querySelector('#media-search');
    search.addEventListener('input', async () => {
      query = search.value; page = 1; const pos = search.selectionStart;
      await load(); draw();
      const s2 = box.querySelector('#media-search'); s2.focus(); s2.setSelectionRange(pos, pos);
    });
    box.querySelector('#media-upload').addEventListener('click', () => box.querySelector('#media-file').click());
    box.querySelector('#media-file').addEventListener('change', async (e) => {
      const files = [...(e.target.files || [])].filter((f) => f.type.startsWith('image/'));
      e.target.value = '';
      if (!files.length) return;
      const prepared = [];
      for (const f of files) {
        try { prepared.push({ name: f.name, data: await artCompress(f) }); }
        catch (err) { setSaveState(t('compressFail', { name: f.name, msg: err.message }), 'err'); return; }
      }
      try {
        setSaveState(t('saving'), '');
        await api('/api/admin/media/upload', { method: 'POST', body: JSON.stringify({ images: prepared }) });
        setSaveState(t('saved'), 'ok'); await load(); draw();
      } catch (err) { setSaveState(err.message, 'err'); }
    });
    box.querySelectorAll('[data-mp]').forEach((b) => b.addEventListener('click', async () => {
      page = Number(b.dataset.mp); await load(); draw();
    }));
    box.querySelector('#media-size').addEventListener('change', async (e) => {
      size = Number(e.target.value) || 30; page = 1; await load(); draw();
    });
    box.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
      view = b.dataset.view;
      localStorage.setItem('intence-media-view', view);
      draw();
    }));
    box.querySelectorAll('.media-view').forEach((b) => b.addEventListener('click', () => openMediaDetail(b.dataset.url, async () => { await load(); draw(); })));
  }
  await load(); draw();
}

/** 媒体详情：大图 + title/alt/caption 编辑 + 删除（引用检查后确认） */
function openMediaDetail(url, onChange) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal media-detail">
    <div class="modal-head"><strong>${esc(t('mediaDetail'))}</strong><button class="btn-mini" data-xclose>✕</button></div>
    <div class="media-detail-body">
      <div class="media-detail-preview"><img src="${esc(url)}" alt="" /></div>
      <div class="media-detail-fields">
        <div class="art-field"><label>${t('mediaUrl')}</label>
          <div class="slug-row"><input data-mu readonly value="${esc(url)}" /><button class="btn-mini" id="md-copy-url">${t('copyUrl')}</button></div>
        </div>
        <div class="art-field"><label>${t('mediaTitle')}</label><input data-mf="title" /></div>
        <div class="art-field"><label>${t('mediaAlt')}</label><input data-mf="alt" /></div>
        <div class="art-field"><label>${t('mediaCaption')}</label><textarea data-mf="caption" rows="3"></textarea></div>
        <div class="art-field"><label>${t('mediaUsage')}</label><div id="md-refs" class="field-hint">${esc(t('loading'))}</div></div>
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn-mini danger" id="md-del">${t('delete')}</button>
      <span class="spacer"></span>
      <button class="btn-mini" data-xclose>${t('cancel')}</button>
      <button class="btn-mini primary" id="md-save">${t('save')}</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  function close() { overlay.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  overlay.querySelectorAll('[data-xclose]').forEach((b) => b.addEventListener('click', close));
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);

  overlay.querySelector('#md-copy-url').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(url);
      const original = btn.textContent;
      btn.textContent = t('copyDone');
      setTimeout(() => { btn.textContent = original; }, 1500);
    } catch (err) { setSaveState(err.message, 'err'); }
  });

  const refsEl = overlay.querySelector('#md-refs');
  api(`/api/admin/media/meta?url=${encodeURIComponent(url)}`).then((m) => {
    overlay.querySelectorAll('[data-mf]').forEach((inp) => { inp.value = m[inp.dataset.mf] || ''; });
  }).catch((e) => { refsEl.textContent = e.message; });
  api(`/api/admin/media/usage?url=${encodeURIComponent(url)}`).then((d) => {
    const refs = d.refs || [];
    refsEl.innerHTML = refs.length
      ? esc(refs.map((r) => `${r.type} / ${r.title} (${r.slug})`).join('、'))
      : esc(t('mediaNoUsage'));
  }).catch((e) => { refsEl.textContent = e.message; });

  overlay.querySelector('#md-save').addEventListener('click', async () => {
    const fields = {};
    overlay.querySelectorAll('[data-mf]').forEach((inp) => { fields[inp.dataset.mf] = inp.value; });
    try {
      await api('/api/admin/media/meta', { method: 'PUT', body: JSON.stringify({ url, ...fields }) });
      setSaveState(t('saved'), 'ok'); close(); onChange?.();
    } catch (e) { setSaveState(e.message, 'err'); }
  });
  overlay.querySelector('#md-del').addEventListener('click', async () => {
    if (!confirm(t('mediaDeleteConfirm'))) return;
    async function del(force) {
      try {
        const r = await api('/api/admin/media', { method: 'DELETE', body: JSON.stringify({ url, force }) });
        if (r.removed) setSaveState(t('mediaDeleted'), 'ok');
        close(); onChange?.();
      } catch (err) {
        if (err.status === 409 && !force) {
          const list = (err.data?.refs || err.refs || []).map((x) => `· ${x.type} / ${x.title} (${x.slug})`).join('\n');
          if (confirm(`${t('mediaRefs')}\n${list}\n\n${t('mediaForceDelete')}?`)) return del(true);
        }
        setSaveState(err.message, 'err');
      }
    }
    await del(false);
  });
}

/** 弹窗选图：搜索 + 分页 + 缩略图，选中回填 URL */
function openMediaPicker(onPick, { upload = false } = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal media-modal">
    <div class="modal-head"><strong>${t('mediaPickTitle')}</strong><button class="btn-mini" data-mclose>✕</button></div>
    <div class="toolbar"><input class="search" data-mq placeholder="${t('mediaSearch')}" /><span class="count" data-mcount></span>
      ${upload ? `<button class="btn-mini" data-mupload>+ ${t('mediaUpload')}</button><input type="file" data-mfile accept="image/*" multiple style="display:none" />` : ''}
    </div>
    <div class="media-modal-body" data-mbody><div class="empty">${t('loading')}</div></div>
    <div class="pager" data-mpager></div>
  </div>`;
  document.body.appendChild(overlay);
  const body = overlay.querySelector('[data-mbody]');
  let q = '', page = 1, size = 30, total = 0;
  async function draw() {
    const d = await api(`/api/admin/media?offset=${(page - 1) * size}&limit=${size}&q=${encodeURIComponent(q)}`);
    total = d.total || 0;
    const pages = Math.max(1, Math.ceil(total / size));
    page = Math.min(Math.max(1, page), pages);
    overlay.querySelector('[data-mcount]').textContent = String(total);
    body.innerHTML = (d.items || []).length
      ? `<div class="media-grid">${d.items.map((x) => `<button class="media-tile pick" data-url="${esc(x.url)}" data-name="${esc(x.name)}">
          <span class="media-thumb"><img src="${esc(x.url)}" alt="${esc(x.name)}" loading="lazy" /></span>
          <span class="media-name">${esc(x.name)}</span></button>`).join('')}</div>`
      : `<div class="empty">${t('mediaEmpty')}</div>`;
    body.querySelectorAll('[data-url]').forEach((b) => b.addEventListener('click', () => {
      onPick(b.dataset.url, b.dataset.name);
      close();
    }));
    overlay.querySelector('[data-mpager]').innerHTML = `<button class="btn-mini" data-go="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${t('prevPage')}</button>
      <span class="pager-info">${page}/${pages}</span>
      <button class="btn-mini" data-go="${page + 1}" ${page >= pages ? 'disabled' : ''}>${t('nextPage')}</button>`;
    overlay.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { page = Number(b.dataset.go); draw(); }));
  }
  const input = overlay.querySelector('[data-mq]');
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { q = input.value; page = 1; draw(); }, 200);
  });
  if (upload) {
    const upBtn = overlay.querySelector('[data-mupload]');
    const upFile = overlay.querySelector('[data-mfile]');
    upBtn.addEventListener('click', () => upFile.click());
    upFile.addEventListener('change', async (e) => {
      const files = [...(e.target.files || [])].filter((f) => f.type.startsWith('image/'));
      e.target.value = '';
      if (!files.length) return;
      const prepared = [];
      for (const f of files) {
        try { prepared.push({ name: f.name, data: await artCompress(f) }); }
        catch (err) { setSaveState(t('compressFail', { name: f.name, msg: err.message }), 'err'); return; }
      }
      try {
        setSaveState(t('saving'), '');
        const res = await api('/api/admin/media/upload', { method: 'POST', body: JSON.stringify({ images: prepared }) });
        setSaveState(t('saved'), 'ok');
        const url = res?.urls?.[0] || res?.url || '';
        if (url) { onPick(url); close(); return; }
        await draw();
      } catch (err) { setSaveState(err.message, 'err'); }
    });
  }
  function close() { overlay.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  overlay.querySelector('[data-mclose]').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);
  draw().catch((e) => { body.innerHTML = `<div class="hint error">${esc(e.message)}</div>`; });
}

/** 给一组 input 挂「从媒体库选」按钮；用 data-media-input 标记，不依赖具体编辑器 */
function bindMediaPickers(root) {
  root.querySelectorAll('[data-media-input]').forEach((input) => {
    if (input.parentElement.querySelector('.media-pick-btn')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-mini media-pick-btn';
    btn.textContent = t('mediaPick');
    btn.addEventListener('click', () => openMediaPicker((url) => {
      input.value = url;
      dirty = true;
      setSaveState(t('mediaSelected', { url }), 'ok');
    }));
    input.insertAdjacentElement('afterend', btn);
  });
}

// ---------------- 用户管理（admin only） ----------------

async function renderUsers(box, data) {
  let rows = (data.users || []).slice();
  let editing = null;
  const roleName = (r) => t(r === 'admin' ? 'roleAdmin' : 'roleEditor');
  function drawList() {
    box.innerHTML = `
      <div class="toolbar"><button class="btn-mini primary" id="user-add">+ ${t('userNew')}</button>
        <span class="count">${rows.length}</span></div>
      <div class="hint">${esc(t('userHint'))}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('userName')}</th><th>${t('displayName')}</th><th>${t('userEmail')}</th><th>${t('userRole')}</th><th>${t('date')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${rows.map((u, i) => `<tr>
        <td>${avatarHtml(u.username)}<span class="row-name" style="display:inline">${esc(u.username)}</span></td>
        <td>${esc(u.name || u.username)}</td>
        <td class="sub">${u.email ? `<a class="row-link" href="mailto:${esc(u.email)}">${esc(u.email)}</a>` : '—'}</td>
        <td>${roleName(u.role)}</td><td class="sub">${esc(String(u.createdAt || '').slice(0, 10))}</td>
        <td class="nowrap"><button class="btn-mini" data-ue="${i}">${t('edit')}</button>
          <button class="btn-mini danger" data-ud="${i}">${t('delete')}</button></td>
      </tr>`).join('')}</tbody></table></div>`;
    box.querySelector('#user-add').addEventListener('click', () => { editing = { username: '', password: '', role: 'editor', name: '', bio: '', email: '' }; drawEditor(); });
    box.querySelectorAll('[data-ue]').forEach((b) => b.addEventListener('click', () => {
      editing = { ...rows[Number(b.dataset.ue)], password: '' }; drawEditor();
    }));
    box.querySelectorAll('[data-ud]').forEach((b) => b.addEventListener('click', async () => {
      const u = rows[Number(b.dataset.ud)];
      if (!confirm(`${t('delete')} ${u.username}?`)) return;
      try {
        const r = await api('/api/admin/users', { method: 'DELETE', body: JSON.stringify({ username: u.username }) });
        rows = r.users || rows.filter((x) => x.username !== u.username);
        setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
  }
  function drawEditor() {
    const u = editing;
    box.innerHTML = `
      <div class="detail-head"><button class="btn-mini" id="user-back">← ${t('backList')}</button>
        <h2>${u.username ? t('edit') + ' · ' + esc(u.username) : t('userNew')}</h2><span class="spacer"></span>
        <button class="btn primary" id="user-save">${t('save')}</button></div>
      <div class="card art-fields" style="max-width:520px;margin-top:16px">
        <div class="art-field"><label>${t('userName')}</label><input id="u-name" value="${esc(u.username)}" ${u.username ? 'readonly' : ''} /></div>
        <div class="art-field"><label>${t('displayName')}</label><input id="u-display" value="${esc(u.name || '')}" placeholder="${esc(u.username || t('displayName'))}" /></div>
        <div class="art-field"><label>${t('userEmail')}${u.username ? '' : ' *'}</label><input id="u-email" type="email" value="${esc(u.email || '')}" placeholder="name@example.com" ${u.username ? '' : 'required'} /><div class="field-hint">${t('userEmailHint')}</div></div>
        <div class="art-field"><label>${t('bio')}</label><textarea id="u-bio" rows="3">${esc(u.bio || '')}</textarea></div>
        <div class="art-field"><label>${t('userPassword')}</label><input type="password" id="u-pass" value="" /></div>
        <div class="art-field"><label>${t('userRole')}</label><select id="u-role">
          <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>${t('roleAdmin')}</option>
          <option value="editor" ${u.role === 'editor' ? 'selected' : ''}>${t('roleEditor')}</option></select></div>
        <div class="form-actions"><button class="btn primary" id="u-save2">${t('save')}</button></div>
      </div>`;
    const save = async () => {
      const payload = { username: document.getElementById('u-name').value.trim(),
        name: document.getElementById('u-display').value.trim(),
        email: document.getElementById('u-email').value.trim(),
        bio: document.getElementById('u-bio').value.trim(),
        password: document.getElementById('u-pass').value, role: document.getElementById('u-role').value };
      try {
        await api('/api/admin/users', { method: editing.username ? 'PUT' : 'POST', body: JSON.stringify({ user: payload }) });
        rows = (await api('/api/admin/users')).users || [];
        editing = null; setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { setSaveState(e.message, 'err'); }
    };
    box.querySelector('#user-back').addEventListener('click', drawList);
    box.querySelector('#user-save').addEventListener('click', save);
    box.querySelector('#u-save2').addEventListener('click', save);
  }
  drawList();
}

// ---------------- 账号安全：两步验证 + 邀请码 ----------------

async function openSecurity() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal security-modal" style="max-width:560px;width:92vw;max-height:86vh;overflow:auto">
    <div class="modal-head"><strong>${t('security')}</strong><button class="btn-mini" data-sclose>✕</button></div>
    <div class="modal-body" data-sbody style="padding:18px">${t('loading')}</div>
  </div>`;
  document.body.appendChild(overlay);
  const body = overlay.querySelector('[data-sbody]');
  function close() { overlay.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  overlay.querySelector('[data-sclose]').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);

  // 主视图：状态 + 三类操作入口
  async function renderMain(msg) {
    let st = {};
    try { st = await api('/api/admin/2fa'); } catch (e) { body.innerHTML = `<div class="hint error">${esc(e.message)}</div>`; return; }
    body.innerHTML = `
      ${msg ? `<div class="hint ${msg.ok ? '' : 'error'}">${esc(msg.text)}</div>` : ''}
      <div class="section-title">${t('twoFactor')}</div>
      <div class="hint">${st.enabled
        ? `${t('twoFactorOn')} · ${t('recoveryLeft').replace('{n}', st.recoveryCount)}`
        : t('twoFactorOff')}</div>
      <div class="form-actions" style="flex-wrap:wrap;gap:8px;margin-top:12px">
        <button class="btn-mini primary" id="sf-setup">${st.enabled ? t('twoFactorRebind') : t('twoFactorSetup')}</button>
        ${st.enabled ? `<button class="btn-mini" id="sf-recovery">${t('recoveryReset')}</button>
          <button class="btn-mini danger" id="sf-disable">${t('twoFactorDisable')}</button>` : ''}
      </div>
      ${session.user?.role === 'admin' ? `<div class="section-title" style="margin-top:26px">${t('invites')}</div>
        <div class="hint">${t('invitesHint')}</div>
        <div class="toolbar" style="margin-top:10px"><button class="btn-mini primary" id="inv-new">+ ${t('inviteNew')}</button></div>
        <div id="inv-list" style="margin-top:10px">${t('loading')}</div>` : ''}`;
    body.querySelector('#sf-setup')?.addEventListener('click', renderSetup);
    body.querySelector('#sf-disable')?.addEventListener('click', () => renderConfirm('disable'));
    body.querySelector('#sf-recovery')?.addEventListener('click', () => renderConfirm('recovery'));
    if (session.user?.role === 'admin') {
      body.querySelector('#inv-new').addEventListener('click', renderInviteNew);
      loadInvites();
    }
  }
  // 绑定第一步：验当前密码 → 拿密钥
  function renderSetup() {
    body.innerHTML = `<div class="detail-head"><button class="btn-mini" id="sf-back">← ${t('backList')}</button><h2>${t('twoFactorSetup')}</h2></div>
      <div class="art-field" style="margin-top:16px"><label>${t('confirmPassword')}</label>
        <input type="password" id="sf-pass" autocomplete="current-password" /></div>
      <div class="form-actions"><button class="btn primary" id="sf-next">${t('next')}</button></div>`;
    body.querySelector('#sf-back').addEventListener('click', () => renderMain());
    body.querySelector('#sf-next').addEventListener('click', async () => {
      const pass = body.querySelector('#sf-pass').value;
      try {
        const data = await api('/api/admin/2fa/setup', { method: 'POST', body: JSON.stringify({ password: pass }) });
        renderVerify(data);
      } catch (e) { setSaveState(e.message, 'err'); body.querySelector('#sf-pass').value = ''; }
    });
  }
  // 绑定第二步：展示密钥 + otpauth 链接，输入 6 位码确认，拿到恢复码
  function renderVerify(data) {
    body.innerHTML = `<div class="detail-head"><button class="btn-mini" id="sf-back">← ${t('backList')}</button><h2>${t('twoFactorVerify')}</h2></div>
      <ol class="hint" style="line-height:1.9;margin-top:12px">
        <li>${t('twoFactorStep1')}</li>
        <li>${esc(data.hint || '')}</li>
      </ol>
      <div class="art-field" style="margin-top:12px"><label>${t('secretKey')}</label>
        <input id="sf-secret" readonly value="${esc(data.secret)}" /></div>
      <div class="art-field"><label>otpauth URI</label><input id="sf-uri" readonly value="${esc(data.uri)}" /></div>
      <div class="art-field"><label>${t('confirmPassword')}</label><input type="password" id="sf-pass2" autocomplete="current-password" /></div>
      <div class="art-field"><label>${t('code6')}</label><input id="sf-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" /></div>
      <div class="form-actions"><button class="btn primary" id="sf-enable">${t('twoFactorEnable')}</button></div>`;
    body.querySelector('#sf-back').addEventListener('click', () => renderMain());
    body.querySelector('#sf-enable').addEventListener('click', async () => {
      const code = body.querySelector('#sf-code').value.trim();
      const password = body.querySelector('#sf-pass2').value;
      try {
        const data = await api('/api/admin/2fa/enable', { method: 'POST', body: JSON.stringify({ password, code }) });
        renderRecoveryCodes(data.recoveryCodes);
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }
  function renderRecoveryCodes(codes) {
    body.innerHTML = `<div class="section-title">${t('recoveryCodes')}</div>
      <div class="hint error" style="white-space:normal">${t('recoverySaveHint')}</div>
      <pre class="diff" style="margin-top:12px;white-space:pre-wrap">${esc(codes.join('\n'))}</pre>
      <div class="form-actions"><button class="btn primary" id="sf-done">${t('done')}</button></div>`;
    body.querySelector('#sf-done').addEventListener('click', () => renderMain({ ok: true, text: t('twoFactorEnabled') }));
  }
  // 关闭 2FA / 重置恢复码：都要验密码 + 动态码或恢复码
  function renderConfirm(kind) {
    const isDisable = kind === 'disable';
    body.innerHTML = `<div class="detail-head"><button class="btn-mini" id="sf-back">← ${t('backList')}</button>
        <h2>${isDisable ? t('twoFactorDisable') : t('recoveryReset')}</h2></div>
      <div class="art-field" style="margin-top:16px"><label>${t('confirmPassword')}</label><input type="password" id="cf-pass" /></div>
      <div class="art-field"><label>${t('code6')} / ${t('recoveryCode')}</label><input id="cf-code" /></div>
      <div class="form-actions"><button class="btn ${isDisable ? 'danger' : 'primary'}" id="cf-go">${t('confirm')}</button></div>`;
    body.querySelector('#sf-back').addEventListener('click', () => renderMain());
    body.querySelector('#cf-go').addEventListener('click', async () => {
      const password = body.querySelector('#cf-pass').value;
      const val = body.querySelector('#cf-code').value.trim();
      const payload = { password };
      if (/^\d{6}$/.test(val)) payload.code = val; else if (val) payload.recovery = val;
      const url = isDisable ? '/api/admin/2fa/disable' : '/api/admin/2fa/recovery';
      try {
        const data = await api(url, { method: 'POST', body: JSON.stringify(payload) });
        if (isDisable) renderMain({ ok: true, text: t('twoFactorDisabled') });
        else renderRecoveryCodes(data.recoveryCodes);
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }
  // 邀请码：创建 + 列表 + 撤销
  async function loadInvites() {
    const host = body.querySelector('#inv-list');
    if (!host) return;
    try {
      const data = await api('/api/admin/invites');
      const rows = data.invites || [];
      host.innerHTML = rows.length ? `<div class="card"><table class="data-table"><thead><tr>
          <th>${t('inviteId')}</th><th>${t('userRole')}</th><th>${t('date')}</th><th>${t('status')}</th><th>${t('actions')}</th>
        </tr></thead><tbody>${rows.map((v) => `<tr>
          <td><code>${esc(v.id)}</code>${v.email ? `<div class="sub">${esc(v.email)}</div>` : ''}</td>
          <td>${t(v.role === 'admin' ? 'roleAdmin' : 'roleEditor')}</td>
          <td class="sub">${esc(String(v.expiresAt || '').slice(0, 10))}</td>
          <td>${esc(v.status)}</td>
          <td>${v.status === 'active' ? `<button class="btn-mini danger" data-ir="${esc(v.id)}">${t('revoke')}</button>` : '—'}</td>
        </tr>`).join('')}</tbody></table></div>` : `<div class="empty small">${t('invitesEmpty')}</div>`;
      host.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm(t('revoke') + '?')) return;
        try { await api('/api/admin/invites/revoke', { method: 'POST', body: JSON.stringify({ id: b.dataset.ir }) }); loadInvites(); }
        catch (e) { setSaveState(e.message, 'err'); }
      }));
    } catch (e) { host.innerHTML = `<div class="hint error">${esc(e.message)}</div>`; }
  }
  function renderInviteNew() {
    body.innerHTML = `<div class="detail-head"><button class="btn-mini" id="sf-back">← ${t('backList')}</button><h2>${t('inviteNew')}</h2></div>
      <div class="art-field" style="margin-top:16px"><label>${t('userRole')}</label><select id="iv-role">
        <option value="editor">${t('roleEditor')}</option><option value="admin">${t('roleAdmin')}</option></select></div>
      <div class="art-field"><label>${t('userEmail')}（${t('optional')}）</label><input id="iv-email" type="email" placeholder="留空则任何人可用" />
        <div class="field-hint">${esc(t('inviteEmailHint'))}</div></div>
      <div class="art-field"><label>${t('validDays')}</label><input id="iv-days" type="number" value="7" min="1" max="30" /></div>
      <div class="art-field"><label class="check-line"><input type="checkbox" id="iv-send" /> ${esc(t('smtpSendInvite'))}</label>
        <div class="field-hint">${esc(t('inviteSendHint'))}</div></div>
      <div class="form-actions"><button class="btn primary" id="iv-go">${t('create')}</button></div>`;
    body.querySelector('#sf-back').addEventListener('click', () => renderMain());
    body.querySelector('#iv-go').addEventListener('click', async () => {
      try {
        const mail = body.querySelector('#iv-email').value.trim();
        const sendEmail = body.querySelector('#iv-send').checked;
        if (sendEmail && !mail) { setSaveState(t('inviteNeedEmail'), 'err'); return; }
        const data = await api('/api/admin/invites', { method: 'POST', body: JSON.stringify({
          role: body.querySelector('#iv-role').value, email: mail,
          ttlDays: Number(body.querySelector('#iv-days').value || 7), sendEmail,
        }) });
        const emailNote = sendEmail
          ? (data.emailed ? `<div class="hint ok">${esc(t('smtpInviteEmailed'))}</div>`
            : `<div class="hint err">${esc(t('smtpInviteEmailFail'))}：${esc(data.emailError || '')}</div>`)
          : '';
        body.innerHTML = `<div class="section-title">${t('inviteCreated')}</div>
          <pre class="diff" style="white-space:pre-wrap">${esc(data.invite.code)}</pre>
          <div class="hint">${t('inviteCopyHint')}</div>
          ${emailNote}
          <div class="form-actions"><button class="btn primary" id="iv-done">${t('done')}</button></div>`;
        body.querySelector('#iv-done').addEventListener('click', () => renderMain());
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }
  renderMain();
}

// ---------------- 历史版本：列表 / 行级 diff / 回滚 ----------------

// lineDiff 已迁至 ./ui/index.js

async function openHistory({ type, slug, currentText = '', onRestored }) {
  if (!slug) { setSaveState(t('slugRequired'), 'err'); return; }
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal history-modal">
    <div class="modal-head"><strong>${t('history')} · ${esc(slug)}</strong><button class="btn-mini" data-hclose>✕</button></div>
    <div class="history-body"><div class="history-list" data-hlist>${t('loading')}</div><div class="history-doc" data-hdoc></div></div>
  </div>`;
  document.body.appendChild(overlay);
  const listEl = overlay.querySelector('[data-hlist]');
  const docEl = overlay.querySelector('[data-hdoc]');
  function close() { overlay.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  overlay.querySelector('[data-hclose]').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);
  try {
    const data = await api(`/api/admin/revisions?type=${encodeURIComponent(type)}&slug=${encodeURIComponent(slug)}`);
    const revs = data.revisions || [];
    listEl.innerHTML = revs.length
      ? revs.map((r) => `<button class="history-item" data-id="${esc(r.id)}">${esc(r.id.slice(0, 19).replace('T', ' '))}<span>${r.bytes} B</span></button>`).join('')
      : `<div class="empty small">${t('historyEmpty')}</div>`;
    listEl.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', async () => {
      listEl.querySelectorAll('.history-item').forEach((x) => x.classList.toggle('active', x === b));
      try {
        const r = await api(`/api/admin/revisions/revision?type=${encodeURIComponent(type)}&slug=${encodeURIComponent(slug)}&id=${encodeURIComponent(b.dataset.id)}`);
        const title = esc(r.id.slice(0, 19).replace('T', ' '));
        docEl.innerHTML = `<div class="toolbar"><strong>${title}</strong><button class="btn-mini primary" id="h-restore">${t('historyRestore')}</button></div>
          <div class="section-title">${t('historyDiff')}</div><pre class="diff">${esc(lineDiff(currentText, r.content))}</pre>
          <div class="section-title">${t('source')}</div><pre class="diff">${esc(r.content)}</pre>`;
        docEl.querySelector('#h-restore').addEventListener('click', async () => {
          if (!confirm(t('historyRestoreConfirm'))) return;
          try {
            await api('/api/admin/revisions/restore', { method: 'POST',
              body: JSON.stringify({ type, slug, id: r.id }) });
            close(); setSaveState(t('saved'), 'ok'); onRestored?.();
          } catch (e) { setSaveState(e.message, 'err'); }
        });
      } catch (e) { docEl.innerHTML = `<div class="hint error">${esc(e.message)}</div>`; }
    }));
  } catch (e) { listEl.innerHTML = `<div class="hint error">${esc(t('historyLoadFail') + e.message)}</div>`; }
}

// ---------------- 文章 ----------------

let ART_MODE = 'preview';
let ART_CURRENT = null;

function artNow() {
  const d = new Date(Date.now() + 8 * 3600000);
  return d.toISOString().slice(0, 19) + '+08:00';
}
/** frontmatter 的 ISO(+08:00) ↔ datetime-local 输入框（按 +08:00 解释，避免浏览器时区差） */
function dateToLocalInput(v) {
  const s = String(v || '').trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  return m ? `${m[1]}T${m[2]}` : s.slice(0, 16);
}
function localInputToDate(v) {
  const s = String(v || '').trim();
  if (!s) return artNow();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/);
  if (!m) return artNow();
  return `${m[1]}T${m[2]}:${m[3] || '00'}+08:00`;
}
function artNowPlusDay() {
  const d = new Date(Date.now() + 8 * 3600000 + 86400000);
  return d.toISOString().slice(0, 19) + '+08:00';
}
function isFutureDate(v) {
  const s = String(v || '').trim();
  if (!s) return false;
  const t = Date.parse(/[+-]\d{2}:\d{2}$|Z$/.test(s) ? s : s.replace(' ', 'T') + '+08:00');
  return Number.isFinite(t) && t > Date.now();
}
function artParse(md) {
  const text = String(md || '').replace(/^\uFEFF/, '');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) throw new Error(t('noFrontmatter'));
  const data = {};
  let listKey = null;
  const list = [];
  const flush = () => { if (listKey) data[listKey] = list.slice(); listKey = null; list.length = 0; };
  for (const line of m[1].split(/\r?\n/)) {
    const item = line.match(/^\s+[-*]\s+(.*)$/);
    if (item && listKey) { list.push(String(item[1]).replace(/^['"]|['"]$/g, '')); continue; }
    flush();
    const t = line.trim();
    const i = t.indexOf(':');
    if (i < 1) continue;
    const key = t.slice(0, i).trim();
    const raw = t.slice(i + 1).trim();
    if (!raw) { listKey = key; continue; }
    if (raw === 'true') data[key] = true;
    else if (raw === 'false') data[key] = false;
    else if (raw.startsWith('[')) {
      try { data[key] = JSON.parse(raw); }
      catch { data[key] = raw.slice(1, -1).split(',').map((x) => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean); }
    } else data[key] = raw.replace(/^['"]|['"]$/g, '').replace(/""/g, '"');
  }
  flush();
  return { data, body: text.slice(m[0].length) };
}
function artMakeMd(data, body) {
  const order = ['title', 'description', 'pubDate', 'updatedDate', 'category', 'categories', 'tags', 'keywords', 'seoTitle', 'noindex', 'canonical', 'image', 'author', 'sidebar', 'draft'];
  const lines = [];
  for (const k of order) {
    if (!(k in data) || data[k] === undefined) continue;
    const v = data[k];
    lines.push(`${k}: ${typeof v === 'boolean' || typeof v === 'number' ? v : JSON.stringify(v)}`);
  }
  return `---\n${lines.join('\n')}\n---\n\n${String(body || '').replace(/^\n+/, '').replace(/\s*$/, '')}\n`;
}
function artSlugFromTitle(title) {
  return String(title || '').replace(/[\\/:*?"<>|]/g, '').trim().replace(/\s+/g, '-').slice(0, 120) || 'untitled';
}

// ---- 图片上传（图床模式）：压缩 → 占位符插入 → 批量上传 → URL 回填 ----

function artCompress(file) {
  return new Promise((resolve, reject) => {
    // favicon / logo 要保持原文件名与格式，不能被浏览器重编码成 webp
    if (file.type === 'image/gif' || file.type === 'image/svg+xml' || /favicon|logo/i.test(file.name || '')) {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = reject;
      fr.readAsDataURL(file);
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 1600 / (img.width || 1600));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/webp', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(t('imageDecodeFail'))); };
    img.src = url;
  });
}

function artInsertText(text) {
  const ta = document.getElementById('a-body');
  if (!ta) return;
  if (ART_MODE !== 'source') {
    // 预览模式下没有光标位置，追加到正文末尾
    const cur = ta.value || '';
    ta.value = cur + (cur && !/\n$/.test(cur) ? '\n\n' : '') + text + '\n';
    return;
  }
  const s = ta.selectionStart ?? ta.value.length;
  const e = ta.selectionEnd ?? s;
  ta.value = ta.value.slice(0, s) + text + ta.value.slice(e);
  ta.selectionStart = ta.selectionEnd = s + text.length;
  ta.focus();
}

let ART_UPLOAD_SEQ = 0;
const ART_UPLOAD_INFLIGHT = [];

/** 等待进行中的图片上传完成，避免保存时把占位符写进 md */
async function artWaitUploads() {
  while (ART_UPLOAD_INFLIGHT.length) await Promise.allSettled(ART_UPLOAD_INFLIGHT.slice());
}

let ART_UPLOAD_INFO_TIMER = 0;

function artUploadInfo(text) {
  const el = document.getElementById('art-upload-info');
  if (el && text !== undefined) el.textContent = text;
}

/** 显示一段会定时清除的提示；后来的提示会取消上一次的定时器，避免旧定时器提前清掉新提示 */
function artUploadInfoTimed(text, ms) {
  artUploadInfo(text);
  clearTimeout(ART_UPLOAD_INFO_TIMER);
  ART_UPLOAD_INFO_TIMER = setTimeout(() => artUploadInfo(''), ms);
}

function artReplaceRef(ref, url) {
  const ta = document.getElementById('a-body');
  if (ta && ta.value && ref) ta.value = ta.value.split(ref).join(url);
}

/**
 * 批量上传图片：
 * - refs[i] 有值：替换该占位符/本地路径（粘贴用占位符、导入 md 用原路径）
 * - refs[i] 为空：在光标处插入 ![name](占位符)，上传完成后回填 URL
 */
function artQueueImages(files, refs = []) {
  const list = [...files].filter((f) => f.type.startsWith('image/'));
  if (!list.length) return Promise.resolve([]);
  if (dirty === false) dirty = true;
  const slots = list.map((f, i) => {
    let ref = refs[i] || '';
    if (!ref) {
      ref = `__art_uploading_${++ART_UPLOAD_SEQ}__`;
      artInsertText(`![${f.name.replace(/\.[^.]+$/, '')}](${ref})`);
    }
    return { file: f, name: f.name, ref };
  });
  const job = (async () => {
    const prepared = [];
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      try {
        artUploadInfo(t('compressing', { name: s.name, i: i + 1, n: slots.length }));
        prepared.push({ name: s.name, data: await artCompress(s.file), ref: s.ref });
      } catch (e) {
        artUploadInfo(t('compressFail', { name: s.name, msg: e.message }));
      }
    }
    if (!prepared.length) return [];
    try {
      artUploadInfo(t('uploadingImages', { n: prepared.length }));
      const r = await api('/api/admin/articles/upload-local', {
        method: 'POST',
        body: JSON.stringify({ images: prepared.map((x) => ({ name: x.name, data: x.data })) }),
      });
      const urls = r.urls || (r.url ? [r.url] : []);
      for (let i = 0; i < prepared.length; i++) artReplaceRef(prepared[i].ref, urls[i] || '');
      artUploadInfoTimed(t('uploadedImages', { n: urls.filter(Boolean).length }), 6000);
      return urls;
    } catch (e) {
      artUploadInfo(t('uploadFail', { msg: e.message }));
      return [];
    }
  })();
  ART_UPLOAD_INFLIGHT.push(job);
  job.finally(() => {
    const i = ART_UPLOAD_INFLIGHT.indexOf(job);
    if (i >= 0) ART_UPLOAD_INFLIGHT.splice(i, 1);
  });
  return job;
}

function artUploadCover(file) {
  return (async () => {
    try {
      artUploadInfo(t('compressingCover'));
      const data = await artCompress(file);
      artUploadInfo(t('uploadingCover'));
      const r = await api('/api/admin/articles/upload-local', {
        method: 'POST', body: JSON.stringify({ images: [{ name: file.name, data }] }),
      });
      const url = r.url || (r.urls && r.urls[0]) || '';
      if (url) {
        const inp = document.getElementById('a-image');
        if (inp) inp.value = url;
        dirty = true;
        artUploadInfoTimed(t('coverUploaded'), 6000);
      }
    } catch (e) {
      artUploadInfo(t('coverUploadFail', { msg: e.message }));
    }
  })();
}

// ---------------- 批量上传本地图片（粘贴 md 后按文件名匹配并替换引用） ----------------

const ART_LOCAL_IMG_EXT = /\.(?:png|jpe?g|webp|gif|svg|avif|bmp)$/i;
const ART_LOCAL_IMG_MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  gif: 'image/gif', svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp',
};

/** 解析单条图片引用；线上地址、站点绝对路径、data URL 返回 null */
function artLocalImageRef(input) {
  let raw = String(input || '').trim();
  if (raw.startsWith('<') && raw.endsWith('>')) raw = raw.slice(1, -1).trim();
  if (!raw) return null;
  if (/^(?:https?:|data:|blob:|mailto:|#)/i.test(raw) || raw.startsWith('//') || raw.startsWith('/')) return null;
  let p = raw.replace(/^file:\/\/\//i, '').replace(/[?#].*$/, '');
  try { p = decodeURIComponent(p); } catch { /* 保留原样 */ }
  p = p.replace(/\\/g, '/').replace(/^\.\//, '');
  const name = p.split('/').pop() || '';
  if (!name || !ART_LOCAL_IMG_EXT.test(name)) return null;
  return { path: p, name };
}

/** 从正文 md 里收集本地图片引用（Markdown ![]() 与 HTML <img>），按原始引用去重 */
function artExtractLocalImageRefs(md) {
  const out = [];
  const seen = new Set();
  const push = (raw) => {
    const info = artLocalImageRef(raw);
    if (!info || seen.has(raw)) return;
    seen.add(raw);
    out.push({ ...info, ref: raw });
  };
  const mdRe = /!\[[^\]]*\]\(\s*(<[^>\n]+>|(?:[^\s()]|\([^()\n]*\))+)(?:\s+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?\s*\)/g;
  for (const m of md.matchAll(mdRe)) push(m[1]);
  const htmlRe = /<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  for (const m of md.matchAll(htmlRe)) push(m[1] ?? m[2] ?? m[3] ?? '');
  return out;
}

/** 递归读取所选文件夹里被正文引用的图片（只对命中文件名调 getFile；有数量与深度上限） */
async function artReadDirImages(dir, rel = '', depth = 0, out = [], wanted = null) {
  if (depth > 6 || out.length >= 5000 || (wanted && !wanted.size)) return out;
  for await (const [name, entry] of dir.entries()) {
    if (out.length >= 5000 || (wanted && !wanted.size)) break;
    if (entry.kind === 'file') {
      const key = name.toLowerCase();
      if (!ART_LOCAL_IMG_EXT.test(name) || (wanted && !wanted.has(key))) continue;
      out.push({ file: await entry.getFile(), rel: rel + name });
      if (wanted) wanted.delete(key);
    } else if (entry.kind === 'directory') {
      await artReadDirImages(entry, rel + name + '/', depth + 1, out, wanted);
    }
  }
  return out;
}

/** 非 Chromium 退回 webkitdirectory 选文件夹 */
function artPickDirFallback(wanted = null) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.multiple = true;
    inp.setAttribute('webkitdirectory', '');
    inp.style.display = 'none';
    let done = false;
    const finish = (list) => {
      if (done) return;
      done = true;
      inp.remove();
      resolve(list);
    };
    inp.addEventListener('change', () => {
      const files = [...(inp.files || [])].filter((f) => ART_LOCAL_IMG_EXT.test(f.name) && (!wanted || wanted.has(f.name.toLowerCase())));
      finish(files.map((f) => ({ file: f, rel: f.webkitRelativePath || f.name })));
    });
    window.addEventListener('focus', () => {
      setTimeout(() => { if (!inp.files || !inp.files.length) finish([]); }, 600);
    }, { once: true });
    document.body.appendChild(inp);
    inp.click();
  });
}

function artAsImageFile(entry) {
  const f = entry.file;
  if (f.type && f.type.startsWith('image/')) return f;
  const ext = (f.name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
  return new File([f], f.name, { type: ART_LOCAL_IMG_MIME[ext] || 'image/png' });
}

/**
 * 选一次图片文件夹：按正文里本地引用的文件名自动匹配，分批上传（每批 ≤60 张），
 * 上传完成后把正文中的原路径替换为线上 URL；返回 { uploaded, missing }
 */
async function artUploadLocalRefs({ onMissing } = {}) {
  const ta = document.getElementById('a-body');
  if (!ta) return { uploaded: 0, missing: [] };
  const refs = artExtractLocalImageRefs(ta.value || '');
  if (!refs.length) {
    artUploadInfoTimed(t('localImgNoRefs'), 5000);
    return { uploaded: 0, missing: [] };
  }
  const wanted = new Set(refs.map((r) => r.name.toLowerCase()));
  let entries = [];
  artUploadInfo(t('localImgReading'));
  try {
    if (window.showDirectoryPicker) {
      const dir = await window.showDirectoryPicker({ mode: 'read' });
      entries = await artReadDirImages(dir, '', 0, [], new Set(wanted));
    } else {
      entries = await artPickDirFallback(wanted);
    }
  } catch (e) {
    if (e && e.name === 'AbortError') { artUploadInfo(''); return { uploaded: 0, missing: [] }; }
    artUploadInfoTimed(t('localImgFail', { msg: e?.message || e }), 8000);
    return { uploaded: 0, missing: [] };
  }
  if (!entries.length) {
    artUploadInfoTimed(t('localImgNoMatch'), 6000);
    return { uploaded: 0, missing: [] };
  }
  const byName = new Map();
  for (const ent of entries) {
    const k = ent.file.name.toLowerCase();
    if (!byName.has(k)) byName.set(k, []);
    byName.get(k).push(ent);
  }
  const files = [];
  const pickedRefs = [];
  const missing = [];
  for (const item of refs) {
    const cands = byName.get(item.name.toLowerCase());
    if (!cands || !cands.length) { missing.push(item.name); continue; }
    let pick = cands[0];
    if (cands.length > 1) {
      const low = item.path.toLowerCase();
      pick = cands.find((c) => {
        const rel = c.rel.toLowerCase();
        return low === rel || low.endsWith(rel) || low.endsWith('/' + rel);
      }) || cands[0];
    }
    files.push(artAsImageFile(pick));
    pickedRefs.push(item.ref);
  }
  if (!files.length) {
    artUploadInfoTimed(t('localImgNoMatch'), 6000);
    return { uploaded: 0, missing };
  }
  let uploaded = 0;
  for (let i = 0; i < files.length; i += 60) {
    const urls = await artQueueImages(files.slice(i, i + 60), pickedRefs.slice(i, i + 60));
    uploaded += (urls || []).filter(Boolean).length;
  }
  if (missing.length && typeof onMissing === 'function') onMissing(missing);
  return { uploaded, missing };
}

// ---------------- 作者管理（dataDir/authors.json） ----------------

let AUTHOR_NAMES = null;
async function getAuthorNames() {
  if (!AUTHOR_NAMES) {
    try { AUTHOR_NAMES = (await api('/api/admin/authors')).names || []; }
    catch { AUTHOR_NAMES = []; }
  }
  return AUTHOR_NAMES;
}


async function renderArticles(box, data, projectInfoArg) {
  let articles = (data.articles || []).slice();
  let total = Number(data.count ?? articles.length);
  let currentPage = Number(data.page || 1);
  let currentLimit = Number(data.limit || pageSizeOf('articles'));
  let query = '';
  let searchTimer = null;
  let caretAfterRender = null;
  const fetchPage = (page) => api('/api/admin/articles?' + pageParamsFor('articles', page, query.trim()));
  const prefetch = createPagePrefetch(fetchPage, () => box.isConnected);
  const projectInfo = projectInfoArg || { siteUrl: '', uploadDir: '', articles: { mode: 'github' } };
  const mode = projectInfo.articles?.mode || 'github';
  const isLocal = mode === 'local';
  /** 已发布文章才有前台页面：站点 URL + slug/ */
  const articleHref = (a) => {
    if (!projectInfo.siteUrl || a.source !== 'repo') return '';
    try { return new URL(encodeURIComponent(a.slug) + '/', String(projectInfo.siteUrl).replace(/\/?$/, '/')).href; }
    catch { return ''; }
  };
  // 类目/作者只在编辑器里用：列表不等待它们，打开文章时再并行加载
  let taxonomy = { categories: [], tags: [] };
  let authorList = [];
  let editorDepsP = null;
  function ensureEditorDeps() {
    if (!editorDepsP) {
      editorDepsP = Promise.all([
        api('/api/taxonomy').then((x) => { taxonomy = x || { categories: [], tags: [] }; }).catch(() => {}),
        getAuthorNames().then((x) => { authorList = x || []; }).catch(() => {}),
      ]);
    }
    return editorDepsP;
  }
  // 编辑态：主类目（单选）与附加类目（多选）共用这份数据
  let extraCats = [];

  function applyPage(r) {
    articles = (r.articles || []).slice();
    total = Number(r.count ?? articles.length);
    currentPage = Number(r.page || 1);
    currentLimit = Number(r.limit || pageSizeOf('articles'));
    prefetch.setTotal(Math.ceil(total / currentLimit));
  }

  async function loadPage(redraw = true) {
    const page = Math.max(1, pageState.articles || 1);
    let r = prefetch.get(page);
    try {
      if (!r) { r = await fetchPage(page); prefetch.put(page, r); }
      applyPage(r);
    } catch (e) { setSaveState(e.message, 'err'); }
    if (redraw) drawList();
    prefetch.schedule();
  }

  function drawList() {
    const info = paginateRemote('articles', { count: total, page: currentPage, limit: currentLimit });
    box.innerHTML = `
      <div class="toolbar">
        <button class="btn-mini primary" id="art-new">+ ${t('newArticle')}</button>
        <button class="btn-mini" id="art-refresh">${t('refresh')}</button>
        <input class="search" id="art-search" placeholder="${t('filterTitleSlug')}" value="${esc(query)}" />
        <span class="count">${total}</span>
      </div>
      <div class="hint">${t(isLocal ? 'modeLocalHint' : 'modeGithubHint')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th class="col-title">${t('articleTitle')}</th><th>slug</th><th>${t('category')}</th><th>${t('pubDate')}</th><th>${t('status')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${articles.map((a) => `
        <tr data-slug="${esc(a.slug)}">
          <td class="col-title">${articleHref(a) ? `<a class="row-name" href="${esc(articleHref(a))}" target="_blank" rel="noopener" title="${esc(t('openFrontend'))}">${esc(a.title)}</a>` : esc(a.title)}</td>
          <td><code>${esc(a.slug)}</code></td>
          <td>${esc(a.category || '')}</td>
          <td class="nowrap">${esc(String(a.pubDate || '').slice(0, 10))}</td>
          <td class="nowrap">${a.scheduled ? `<span class="badge badge-scheduled">${t('stateScheduled')}</span> ` : ''}${a.source === 'repo' ? `<span class="badge">${t('statePublished')}</span>` : `<span class="status status-pending">${t('stateDraft')}</span>`}${a.hasDraft ? ' <span class="badge">' + t('hasDraft') + '</span>' : ''}</td>
          <td class="nowrap actions">
            <button class="btn-mini" data-act="edit">${t('edit')}</button>
            <button class="btn-mini danger" data-act="del">${t('delete')}</button>
          </td>
        </tr>`).join('')}</tbody></table></div>
      ${pagerHtml('articles', info, query ? t('filteredNote', { count: total }) : '')}`;
    bindPager(box, 'articles', loadPage);
    const search = document.getElementById('art-search');
    search.addEventListener('input', () => {
      query = search.value;
      caretAfterRender = search.selectionStart;
      pageState.articles = 1;
      prefetch.reset();
      clearTimeout(searchTimer);
      searchTimer = setTimeout(loadPage, 200);
    });
    document.getElementById('art-new').addEventListener('click', () => openEditor(null));
    document.getElementById('art-refresh').addEventListener('click', () => { prefetch.reset(); loadPage(); });
    box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      const slug = b.closest('tr').dataset.slug;
      if (b.dataset.act === 'edit') openEditor(slug);
      else if (confirm(`${t('delete')} ${slug}?`)) {
        try {
          await api('/api/admin/articles', { method: 'DELETE', body: JSON.stringify({ slug }) });
          setSaveState(t('saved'), 'ok');
          prefetch.reset();
          await loadPage();
        } catch (e) { setSaveState(e.message, 'err'); }
      }
    }));
    if (caretAfterRender !== null) {
      const s2 = document.getElementById('art-search');
      if (s2) { s2.focus(); s2.setSelectionRange(caretAfterRender, caretAfterRender); }
      caretAfterRender = null;
    }
  }

  async function openEditor(slug) {
    const depsP = ensureEditorDeps();
    let md = '', source = 'none', draft = null;
    if (slug) {
      const r = await api('/api/admin/articles?slug=' + encodeURIComponent(slug));
      md = r.md; source = r.source; draft = r.draft;
    } else {
      md = artMakeMd({ title: '', description: '', pubDate: artNow(), category: '', categories: [], tags: [], keywords: [], author: '', sidebar: true, draft: false }, '');
    }
    await depsP;
    let parsed;
    try { parsed = artParse(md); }
    catch (e) { setSaveState(e.message, 'err'); return; }
    ART_CURRENT = { slug: slug || '', source, draft, body: parsed.body, data: parsed.data };
    ART_MODE = parsed.body.trim() ? 'preview' : 'source';
    drawEditor();
  }

  function drawEditor() {
    const d = ART_CURRENT.data;
    const arr = (v) => Array.isArray(v) ? v.join(', ') : '';
    const canUpload = Boolean(projectInfo.uploadDir);
    const siteBase = String(projectInfo.siteUrl || projectInfo.previewUrl || '').trim();
    const frontArticleUrl = () => {
      if (!siteBase) return '';
      if (!(ART_CURRENT.source === 'repo' || ART_CURRENT.draft?.publishedAt)) return '';
      try { return new URL(encodeURIComponent(ART_CURRENT.slug) + '/', siteBase.replace(/\/?$/, '/')).href; }
      catch { return ''; }
    };
    const syncViewFrontBtn = () => {
      const btn = document.getElementById('art-view-front');
      if (!btn) return;
      const url = frontArticleUrl();
      btn.disabled = !url;
      btn.title = url ? t('openFrontend') : t('viewFrontendHint');
    };
    box.innerHTML = `
      <div class="art-head">
        <button class="btn-mini" id="art-back">← ${t('backList')}</button>
        <button class="btn-mini" id="art-import-md">${t('importMd')}</button>
        <button class="btn-mini" id="art-history">${t('history')}</button>
        <input type="file" id="art-import-file" accept=".md,.markdown,.txt" style="display:none" />
        <span class="spacer"></span>
        ${siteBase ? `<button class="btn-mini" id="art-view-front">↗ ${t('viewFrontend')}</button>` : ''}
        <button class="btn-mini" id="art-draft">${t('saveDraft')}</button>
        <button class="btn-mini primary" id="art-publish">${ART_CURRENT.source === 'repo' || ART_CURRENT.draft?.publishedAt ? t('update') : t('publish')}</button>
      </div>
      <div class="art-grid">
        <div class="art-main">
          <div class="card art-fields">
            <div class="art-field"><label>${t('articleTitle')}</label><input id="a-title" value="${esc(d.title || '')}" /></div>
            <div class="art-field"><label>${t('articleSlug')}</label><div class="slug-row"><input id="a-slug" value="${esc(ART_CURRENT.slug)}" /><button class="btn-mini" id="a-gen">${t('slugHint')}</button></div></div>
            <div class="art-field"><label>${t('description')}</label><textarea id="a-desc" rows="3">${esc(d.description || '')}</textarea></div>
            <div class="art-field"><label>${t('image')}</label><div class="image-row"><input id="a-image" data-media-input value="${esc(d.image || '')}" />${canUpload ? `<button class="btn-mini" id="a-cover-btn">${t('uploadCover')}</button><input type="file" id="a-cover-file" accept="image/*" style="display:none" />` : ''}</div></div>
          </div>
          <div class="card art-body-card">
            <div class="art-body-head">
              <div class="art-modes">
                <button class="chip ${ART_MODE === 'preview' ? 'active' : ''}" data-mode="preview">${t('preview')}</button>
                <button class="chip ${ART_MODE === 'source' ? 'active' : ''}" data-mode="source">${t('source')}</button>
              </div>
              ${canUpload ? `<span class="upload-info" id="art-upload-info"></span><button class="btn-mini" id="art-media-btn">${t('mediaPick')}</button><button class="btn-mini" id="art-img-btn">${t('insertImage')}</button><button class="btn-mini" id="art-local-img-btn" title="${t('uploadLocalDirHint')}">${t('uploadLocalDir')}</button><input type="file" id="art-images" multiple accept="image/*" style="display:none" />` : ''}
            </div>
            <textarea id="a-body" class="art-body-input" style="display:${ART_MODE === 'source' ? 'block' : 'none'}" spellcheck="false" placeholder="${t('bodyPlaceholder')}">${esc(ART_CURRENT.body)}</textarea>
            <div id="a-preview" class="art-preview" style="display:${ART_MODE === 'preview' ? 'block' : 'none'}"></div>
          </div>
        </div>
        <aside class="art-side">
          <div class="card art-fields">
            <div class="art-field"><label>${t('pubDate')}</label>
              <input type="datetime-local" id="a-pubdate" value="${esc(dateToLocalInput(d.pubDate || ''))}" />
              <label class="inline-check"><input type="checkbox" id="a-scheduled" ${isFutureDate(d.pubDate) ? 'checked' : ''} /> ${t('schedulePublish')}</label>
              <div class="field-hint" id="a-schedule-hint">${esc(t(isFutureDate(d.pubDate) ? 'scheduleOn' : 'scheduleOff'))}</div>
            </div>
            <div class="art-field"><label>${t('updatedDate')}</label><input id="a-updated" value="${esc(d.updatedDate || '')}" /></div>
            <div class="art-field">
              <label>${t('category')}</label>
              <div class="cat-picker" data-kind="primary">
                <input class="cat-search" id="a-category" autocomplete="off" placeholder="${t('selectCategory')}" value="${esc(d.category || '')}" />
                <div class="cat-menu"></div>
              </div>
            </div>
            <div class="art-field">
              <label>${t('categories')}</label>
              <div class="chips" id="extra-cat-chips"></div>
              <div class="cat-picker" data-kind="extra">
                <input class="cat-search" id="a-categories" autocomplete="off" placeholder="${t('searchCategory')}" value="" />
                <div class="cat-menu"></div>
              </div>
            </div>
            <div class="art-field">
              <label>${t('tags')}</label>
              <div class="chips" id="tag-chips"></div>
              <div class="cat-picker" data-kind="tag">
                <input class="cat-search" id="a-tags" autocomplete="off" placeholder="${t('searchCategory')}" value="" />
                <div class="cat-menu"></div>
              </div>
            </div>
            <div class="art-field"><label>${t('keywords')}</label><input id="a-keywords" value="${esc(arr(d.keywords))}" /></div>
            <div class="art-field"><label>${t('author')}</label>
              <select id="a-author">${(() => {
                const cur = String(d.author || '').trim();
                const opts = authorList.includes(cur) || !cur ? authorList : [...authorList, cur];
                return opts.map((n) => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('');
              })()}</select>
            </div>
            <div class="art-field"><label>${t('seoTitle')}</label><input id="a-seotitle" value="${esc(d.seoTitle || '')}" /></div>
            <div class="art-field"><label>${t('canonical')}</label><input id="a-canonical" value="${esc(d.canonical || '')}" />
              <div class="field-hint">${esc(t('canonicalHint'))}</div></div>
            <div class="art-checks">
              <label><input type="checkbox" id="a-sidebar" ${d.sidebar !== false ? 'checked' : ''} /> ${t('sidebar')}</label>
              <label><input type="checkbox" id="a-noindex" ${d.noindex === true ? 'checked' : ''} /> ${t('noindex')}</label>
              <label><input type="checkbox" id="a-draft" ${d.draft === true ? 'checked' : ''} /> ${t('draftFlag')}</label>
            </div>
          </div>
        </aside>
      </div>`;

    document.getElementById('art-back').addEventListener('click', () => { if (dirty && !confirm(t('unsaved') + '?')) return; dirty = false; drawList(); });
    syncViewFrontBtn();
    document.getElementById('art-view-front')?.addEventListener('click', () => {
      const url = frontArticleUrl();
      if (url) window.open(url, '_blank', 'noopener');
    });

    // ---- 类目 / 标签点选（主类目单选、附加类目与标签多选，同一套控件） ----
    extraCats = Array.isArray(d.categories) ? d.categories.slice() : [];
    let selectedTags = Array.isArray(d.tags) ? d.tags.slice() : [];
    function renderChips() {
      const ec = document.getElementById('extra-cat-chips');
      const tc = document.getElementById('tag-chips');
      if (ec) ec.innerHTML = extraCats.map((name, i) => `<span class="chip-selected">${esc(name)}<button type="button" data-ec="${i}" title="${t('removeCategory')}">×</button></span>`).join('');
      if (tc) tc.innerHTML = selectedTags.map((name, i) => `<span class="chip-selected tag">${esc(name)}<button type="button" data-tg="${i}" title="${t('removeCategory')}">×</button></span>`).join('');
      ec?.querySelectorAll('[data-ec]').forEach((b) => b.addEventListener('click', () => { extraCats.splice(Number(b.dataset.ec), 1); dirty = true; renderChips(); }));
      tc?.querySelectorAll('[data-tg]').forEach((b) => b.addEventListener('click', () => { selectedTags.splice(Number(b.dataset.tg), 1); dirty = true; renderChips(); }));
    }
    renderChips();
    box.querySelectorAll('.cat-picker').forEach((picker) => {
      const kind = picker.dataset.kind;
      const input = picker.querySelector('.cat-search');
      const menu = picker.querySelector('.cat-menu');
      const pool = kind === 'tag' ? taxonomy.tags.map((x) => typeof x === 'string' ? x : x.name) : taxonomy.categories.map((x) => ({ name: x.name, label: (x.path || [x.name]).join(' › '), aliases: x.aliases || [] }));
      function drawMenu() {
        const q = input.value.trim().toLowerCase();
        let items = pool;
        if (q) {
          items = pool.filter((x) => {
            const name = typeof x === 'string' ? x : x.name;
            const label = typeof x === 'string' ? x : (x.label || x.name);
            const aliases = typeof x === 'string' ? [] : (x.aliases || []);
            return name.toLowerCase().includes(q) || label.toLowerCase().includes(q) || aliases.some((a) => a.toLowerCase().includes(q));
          });
        }
        items = items.slice(0, 40);
        menu.innerHTML = items.length
          ? items.map((x) => {
              const name = typeof x === 'string' ? x : x.name;
              const label = typeof x === 'string' ? x : (x.label || x.name);
              return `<div class="cat-item" data-name="${esc(name)}">${esc(label)}</div>`;
            }).join('')
          : `<div class="cat-item muted">${t('noCategoryMatch')}</div>`;
        menu.classList.add('open');
        menu.querySelectorAll('[data-name]').forEach((it) => it.addEventListener('mousedown', (e) => {
          e.preventDefault();
          pick(it.dataset.name);
        }));
      }
      function pick(name) {
        if (kind === 'primary') {
          input.value = name;
          menu.classList.remove('open');
        } else if (kind === 'extra') {
          if (!extraCats.includes(name)) extraCats.push(name);
          renderChips();
          input.value = '';
          menu.classList.remove('open');
        } else {
          if (!selectedTags.includes(name)) selectedTags.push(name);
          renderChips();
          input.value = '';
          menu.classList.remove('open');
        }
        dirty = true;
      }
      input.addEventListener('input', drawMenu);
      input.addEventListener('focus', drawMenu);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { menu.classList.remove('open'); return; }
        if (e.key === 'Enter') {
          e.preventDefault();
          const first = menu.querySelector('[data-name]');
          if (first) pick(first.dataset.name);
          else if (kind === 'tag' && input.value.trim()) { pick(input.value.trim()); }
        }
      });
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.cat-picker')) box.querySelectorAll('.cat-menu.open').forEach((m) => m.classList.remove('open'));
    });
    // 保存时从这里取多选值；collectMd 用闭包变量
    function getExtraCats() { return extraCats; }
    function getTags() { return selectedTags; }

    document.getElementById('a-gen').addEventListener('click', () => {
      document.getElementById('a-slug').value = artSlugFromTitle(document.getElementById('a-title').value);
    });
    document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
      ART_MODE = b.dataset.mode;
      box.querySelectorAll('.art-modes .chip').forEach((x) => x.classList.toggle('active', x === b));
      const source = document.getElementById('a-body');
      const preview = document.getElementById('a-preview');
      source.style.display = ART_MODE === 'source' ? 'block' : 'none';
      preview.style.display = ART_MODE === 'preview' ? 'block' : 'none';
      if (ART_MODE === 'preview') artRefreshPreview();
    }));
    document.getElementById('a-body').addEventListener('input', () => { if (ART_MODE === 'preview') artRefreshPreview(); });
    document.getElementById('art-draft').addEventListener('click', doSaveDraft);
    document.getElementById('art-history').addEventListener('click', () => {
      const slug = document.getElementById('a-slug').value.trim();
      openHistory({ type: 'articles', slug, currentText: collectMd(), onRestored: () => openEditor(slug) });
    });
    document.getElementById('art-publish').addEventListener('click', doPublish);
    const sched = document.getElementById('a-scheduled');
    sched.addEventListener('change', () => {
      const hint = document.getElementById('a-schedule-hint');
      if (sched.checked) {
        const v = document.getElementById('a-pubdate').value;
        if (!isFutureDate(v)) document.getElementById('a-pubdate').value = dateToLocalInput(artNowPlusDay());
        hint.textContent = t('scheduleOn');
      } else {
        hint.textContent = t('scheduleOff');
      }
    });
    artRefreshPreview();

    // -      artRefreshPreview();
      bindMediaPickers(box);
      const mediaBtn = document.getElementById('art-media-btn');
      if (mediaBtn) mediaBtn.addEventListener('click', () => openMediaPicker((url, name) => {
        artInsertText(`![${name}](${url})`);
        dirty = true;
      }));

      // ---- 图片上传 / 导入 MD ----

    /** 把解析出的 frontmatter 字段填进表单，body 换成解析出的正文 */
    function artApplyData(data, body) {
      const dd = ART_CURRENT.data;
      for (const k of ['title', 'description', 'pubDate', 'updatedDate', 'category', 'keywords', 'author', 'seoTitle', 'canonical', 'image']) {
        if (data[k] !== undefined) dd[k] = data[k];
      }
      if (Array.isArray(data.categories)) dd.categories = data.categories;
      if (Array.isArray(data.tags)) dd.tags = data.tags;
      if (data.keywords && typeof data.keywords === 'string') dd.keywords = data.keywords.split(',').map((x) => x.trim()).filter(Boolean);
      if (data.sidebar !== undefined) dd.sidebar = Boolean(data.sidebar);
      if (data.noindex !== undefined) dd.noindex = Boolean(data.noindex);
      if (data.draft !== undefined) dd.draft = Boolean(data.draft);
      if (body !== undefined) ART_CURRENT.body = body;
      dirty = true;
      drawEditor();
    }

    // 粘贴：图片直接上传；整篇含 frontmatter 的 md 自动拆到表单
    const bodyTa = document.getElementById('a-body');
    bodyTa.addEventListener('paste', (e) => {
      const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
      if (files.length && canUpload) {
        e.preventDefault();
        artQueueImages(files);
        return;
      }
      const text = e.clipboardData?.getData('text/plain') || '';
      if (!/^---\r?\n[\s\S]*?\r?\n---/.test(text.trimStart())) return;
      let p;
      try { p = artParse(text); } catch { return; }
      e.preventDefault();
      ART_MODE = String(p.body || '').trim() ? 'preview' : 'source';
      artApplyData(p.data, p.body);
    });
    bodyTa.addEventListener('drop', (e) => {
      if (!canUpload) return;
      const files = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      artQueueImages(files);
    });
    bodyTa.addEventListener('dragover', (e) => e.preventDefault());

    if (canUpload) {
      const imgInput = document.getElementById('art-images');
      document.getElementById('art-img-btn').addEventListener('click', () => imgInput.click());
      imgInput.addEventListener('change', () => { artQueueImages(imgInput.files); imgInput.value = ''; });
      document.getElementById('art-local-img-btn').addEventListener('click', async () => {
        await artUploadLocalRefs({
          onMissing: (missing) => {
            const names = missing.slice(0, 6).join('、') + (missing.length > 6 ? '…' : '');
            artUploadInfoTimed(t('localImgMissing', { n: missing.length, names }), 15000);
          },
        });
        if (ART_MODE === 'preview') artRefreshPreview();
      });
      const coverFile = document.getElementById('a-cover-file');
      document.getElementById('a-cover-btn').addEventListener('click', () => coverFile.click());
      coverFile.addEventListener('change', () => {
        const f = [...coverFile.files].find((x) => x.type.startsWith('image/'));
        coverFile.value = '';
        if (f) artUploadCover(f);
      });
    }

    document.getElementById('art-import-md').addEventListener('click', () => document.getElementById('art-import-file').click());
    document.getElementById('art-import-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      let p;
      try { p = artParse(await f.text()); }
      catch (err) { alert(t('importMdFail') + err.message); return; }
      if (dirty && !confirm(t('importMdConfirm'))) return;
      ART_CURRENT.slug = f.name.replace(/\.(md|markdown|txt)$/i, '');
      ART_CURRENT.data = {};
      ART_CURRENT.body = '';
      ART_MODE = String(p.body || '').trim() ? 'preview' : 'source';
      artApplyData(p.data, p.body);
    });

    function artRefreshPreview() {
      const el = document.getElementById('a-preview');
      if (!el || ART_MODE !== 'preview') return;
      const md = document.getElementById('a-body').value.trim();
      el.innerHTML = md ? (window.renderMarkdown ? window.renderMarkdown(md) : '<pre>' + esc(md) + '</pre>') : `<div class="empty small">${esc(t('body'))}</div>`;
    }
    function collectMd(forceDraft) {
      const split = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
      const data = {
        title: document.getElementById('a-title').value.trim(),
        description: document.getElementById('a-desc').value.trim(),
        pubDate: localInputToDate(document.getElementById('a-pubdate').value),
        category: document.getElementById('a-category').value.trim(),
        categories: getExtraCats(),
        tags: getTags(),
        keywords: split(document.getElementById('a-keywords').value),
        author: document.getElementById('a-author').value.trim(),
        sidebar: document.getElementById('a-sidebar').checked,
        noindex: document.getElementById('a-noindex').checked,
        draft: forceDraft === true ? true : (document.getElementById('a-scheduled')?.checked ? false : document.getElementById('a-draft').checked),
      };
      const updated = document.getElementById('a-updated').value.trim();
      if (updated) data.updatedDate = updated;
      const img = document.getElementById('a-image').value.trim();
      if (img) data.image = img;
      const seo = document.getElementById('a-seotitle').value.trim();
      if (seo) data.seoTitle = seo;
      const canonical = document.getElementById('a-canonical').value.trim();
      if (canonical) data.canonical = canonical;
      const body = document.getElementById('a-body').value;
      return artMakeMd(data, body);
    }
    /** 写草稿或本地文件，返回保存结果 */
    async function writeArticle(forceDraft, clearDraft = false) {
      const slug = document.getElementById('a-slug').value.trim();
      if (!slug) { setSaveState(t('slugRequired'), 'err'); return null; }
      const scheduled = document.getElementById('a-scheduled')?.checked === true;
      const md = collectMd(forceDraft);
      await artWaitUploads();
      setSaveState(t('saving'), '');
      // 存草稿 / 定时发布都明确写草稿 JSON，本地模式也不会提前写 md
      const r = await api('/api/admin/articles', {
        method: 'POST',
        body: JSON.stringify({ slug, md, sha: ART_CURRENT.draft?.publishedSha || '', asDraft: forceDraft === true || scheduled, clearDraft }),
      });
      ART_CURRENT.slug = slug;
      prefetch.reset();
      await loadPage(false);
      dirty = false;
      return r;
    }
    async function doSaveDraft() {
      try {
        await writeArticle(true);
        setSaveState(t('draftSaved'), 'ok');
        alert(t('draftSaved'));
      } catch (e) { setSaveState(e.message, 'err'); }
    }
    async function doPublish() {
      const slug = document.getElementById('a-slug').value.trim();
      if (!slug) { setSaveState(t('slugRequired'), 'err'); return; }
      const scheduled = document.getElementById('a-scheduled').checked;
      if (!scheduled && !confirm(t('publishConfirm', { slug }))) return;
      try {
        if (scheduled) {
          // 定时发布：pubDate 未来 + draft=false = 已预约，只存草稿等 publish-due
          await writeArticle(false);
          setSaveState(t('scheduledSaved'), 'ok');
          alert(t('scheduledSaved'));
          return;
        }
        if (isLocal) {
          await writeArticle(false, true);
          setSaveState(t('savedLocal'), 'ok');
          alert(t('savedLocal'));
          return;
        }
        await writeArticle(false);
        const r = await api('/api/admin/articles/publish', { method: 'POST', body: JSON.stringify({ slug, overwrite: Boolean(ART_CURRENT.draft?.publishedAt) }) });
        ART_CURRENT.source = 'repo';
        ART_CURRENT.draft = { ...(ART_CURRENT.draft || {}), publishedAt: ART_CURRENT.draft?.publishedAt || new Date().toISOString() };
        syncViewFrontBtn();
        setSaveState(t('saved') + ' · ' + (r.url || slug), 'ok');
        alert(r.unchanged ? t('publishUnchanged') : t('published', { url: r.url }));
      } catch (e) { setSaveState(e.message, 'err'); alert(e.message); }
    }
  }

  applyPage(data);
  drawList();
  prefetch.schedule();
  // 列表已经在屏幕上，编辑器依赖后台预热，点「编辑」通常无需再等
  ensureEditorDeps();
}

// ---------------- 多 Tab 入口：联盟（联盟产品 / 联盟链接） ----------------

async function renderTabs(box, item) {
  const tabs = item.tabs || [];
  let tab = tabs[0]?.slug;
  async function draw() {
    box.innerHTML = `
      <div class="toolbar">
        ${tabs.map((x) => `<button class="chip ${x.slug === tab ? 'active' : ''}" data-type-tab="${esc(x.slug)}">${esc(pick(x, 'nameEn', 'name'))}</button>`).join('')}
      </div>
      <div id="type-body"></div>`;
    box.querySelectorAll('[data-type-tab]').forEach((b) => b.addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      tab = b.dataset.typeTab; dirty = false; draw();
    }));
    const sub = document.getElementById('type-body');
    const def = tabs.find((x) => x.slug === tab);
    if (!def || !def.api) { sub.innerHTML = `<div class="empty">${t('notConnected')}</div>`; return; }
    // 点击统计是几万行里挑出来的几千条，面板自己按页取；在这里先拉全量等于白分页
    if (def.slug === 'clicks') return renderD1Stats(sub, 'clicks');
    let data;
    try {
      // 产品 2500+ 条，列表只取当前页；其余面板沿用一次性取数
      const paged = def.slug === 'products' ? '?' + listParams('products') : '';
      data = await api(def.api + paged);
    } catch (e) { sub.innerHTML = `<div class="hint error">${esc(e.message)}</div>`; return; }
    if (def.slug === 'deals') return renderDeals(sub, data);
    // 联盟类目/标签直接复用原「分类」的树形编辑器，只是数据源换成产品分类/标签（scope=affiliate）
    if (def.slug === 'categories' || def.slug === 'tags') return renderTaxonomy(sub, data, { tabs: [{ slug: def.slug }] }, def.api);
    if (def.slug === 'affiliate') return renderLinks(sub, data);
    if (def.slug === 'products') return renderProducts(sub, data, def.fields);
    if (def.slug === 'tools') return renderTools(sub, data);
    sub.innerHTML = `<div class="empty">${t('notConnected')}</div>`;
  }
  await draw();
}

// ---------------- 内容类型（CPT）：内置类型（文章 / 页面）+ 用户自建类型 ----------------

// 内置类型只做汇总展示：记录仍在文章 / 页面专用面板里编辑，这里不提供记录表。
const BUILTIN_TYPES = [
  { slug: '@articles', label: () => t('articles'), panel: 'content-articles' },
  { slug: '@pages', label: () => t('pages'), panel: 'content-pages' },
];
const CONTENT_FIELD_TYPES = ['text', 'textarea', 'number', 'checkbox', 'date', 'url', 'list', 'select', 'image'];

async function renderContentTypes(box) {
  let types = [];
  let active = '';      // 自建类型 slug；'' 表示新建
  let builtin = '';     // '@articles' / '@pages' / ''
  let isNew = false;
  let draft = null;
  let items = [];
  let recordFile = '';
  let sections = {};
  let sectionDirty = {};
  let typeDirty = false;
  let recordDirty = false;

  // 新建就是空白：不替用户预填 title 或任何字段
  const blankDraft = () => ({ slug: '', name: '', nameEn: '', fields: [] });
  // 保存已有类型要保留 storage / sections / dates 等绑定，不能只拷四个字段；嵌套对象深拷一层，免得改草稿污染已存类型
  const copyType = (x) => ({
    ...x,
    fields: (x.fields || []).map((f) => ({
      ...f,
      ...(Array.isArray(f.options) ? { options: f.options.map((o) => (o && typeof o === 'object' ? { ...o } : o)) } : {}),
    })),
    ...(x.storage ? { storage: { ...x.storage, ...(x.storage.fieldMap ? { fieldMap: { ...x.storage.fieldMap } } : {}) } } : {}),
    ...(x.tree ? { tree: { ...x.tree } } : {}),
    ...(x.sections ? { sections: { ...x.sections } } : {}),
  });
  const savedType = () => types.find((x) => x.slug === active);
  const fieldLabel = (f) => lang === 'en' ? (f.labelEn || f.label) : f.label;
  const optionsText = (f) => (f.options || []).map((o) => (typeof o === 'string' ? o : String(o.value ?? ''))).join('\n');
  function markDirty(which) {
    if (which === 'type') typeDirty = true; else recordDirty = true;
    dirty = true; setSaveState(t('unsaved'), 'warn');
  }
  function clearDirty() { typeDirty = false; recordDirty = false; dirty = false; }

  async function loadTypes(keep = '') {
    const data = await api('/api/admin/types');
    types = data.types || [];
    builtin = '';
    active = keep && types.some((x) => x.slug === keep) ? keep : (types[0]?.slug || '');
    isNew = false;
    draft = active ? copyType(savedType()) : blankDraft();
    await loadRecords();
  }
  async function loadRecords() {
    if (!active) { items = []; recordFile = ''; sections = {}; sectionDirty = {}; return; }
    const data = await api(`/api/admin/type-data?type=${encodeURIComponent(active)}`);
    items = (data.items || []).map((x) => ({ ...x }));
    recordFile = data.file || '';
    sections = {};
    sectionDirty = {};
    for (const alias of Object.values(savedType()?.sections || {})) {
      if (alias in data) sections[alias] = data[alias];
    }
  }

  function fieldOptionsHtml(f) {
    const check = (key, label, on) => `<label><input type="checkbox" data-fo="${key}" ${on ? 'checked' : ''} /> ${t(label)}</label>`;
    const text = (key, label, val, ph = '') => `<label>${t(label)}<input data-fo="${key}" class="wide" value="${esc(val ?? '')}" placeholder="${esc(ph)}" /></label>`;
    return `<div class="type-field-opts">
      ${check('required', 'fieldRequired', f.required === true)}
      ${text('placeholder', 'fieldPlaceholder', f.placeholder)}
      ${text('defaultValue', 'fieldDefaultValue', f.defaultValue)}
      ${f.type === 'textarea' ? text('rows', 'fieldRows', f.rows, '2') : ''}
      ${f.type === 'number' ? check('integer', 'fieldInteger', f.integer === true) : ''}
      ${f.type === 'date' ? check('withTime', 'fieldWithTime', f.withTime === true) : ''}
      ${f.type === 'select' ? check('multiple', 'fieldMultiple', f.multiple === true) : ''}
      ${f.type === 'select' ? `<label>${t('fieldOptions')}<textarea data-fo="options" rows="2" placeholder="${esc(t('typeOptionsHint'))}">${esc(optionsText(f))}</textarea></label>` : ''}
    </div>`;
  }

  function cellInput(f, val, idx) {
    const v = val ?? '';
    if (f.type === 'checkbox') return `<input type="checkbox" data-r="${idx}" data-f="${esc(f.key)}" ${v ? 'checked' : ''} />`;
    if (f.type === 'textarea') return `<textarea data-r="${idx}" data-f="${esc(f.key)}" rows="${Number(f.rows) > 0 ? Number(f.rows) : 2}" ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''}>${esc(v)}</textarea>`;
    if (f.type === 'select') {
      const opts = (f.options || []).map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
      const cur = f.multiple ? (Array.isArray(v) ? v.map(String) : []) : [String(v)];
      return `<select data-r="${idx}" data-f="${esc(f.key)}" ${f.multiple ? 'multiple size="3" data-multi="1"' : ''}>${opts.map((o) => `<option value="${esc(String(o.value))}" ${cur.includes(String(o.value)) ? 'selected' : ''}>${esc(o.label || String(o.value))}</option>`).join('')}</select>`;
    }
    if (f.type === 'image') {
      // image 是独立字段类型；值必须是媒体库路径字符串，不能存成对象
      const path = String(v);
      return `<div class="image-row"><input data-r="${idx}" data-f="${esc(f.key)}" data-image-input value="${esc(path)}" placeholder="${esc(t('typeImageHint'))}" />
        <button type="button" class="btn-mini" data-image-pick="${idx}" data-f="${esc(f.key)}">${t('typeSelectImage')}</button>
        ${path ? `<img class="type-thumb" src="${esc(path)}" alt="" />` : ''}</div>`;
    }
    let inputType = 'text';
    if (f.type === 'number') inputType = 'number';
    else if (f.type === 'date') inputType = f.withTime ? 'datetime-local' : 'date';
    else if (f.type === 'url') inputType = 'url';
    const shown = inputType === 'datetime-local' ? String(v).replace(' ', 'T').slice(0, 16) : String(v);
    return `<input type="${inputType}" ${f.type === 'number' && f.integer ? 'step="1"' : ''} data-r="${idx}" data-f="${esc(f.key)}" value="${esc(shown)}" ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''} class="wide" />`;
  }

  function storageSettingsHtml() {
    const st = draft.storage || {};
    const kind = st.kind || '';
    const tree = draft.tree || null;
    const kindOpts = [['', 'typeStorageDefault'], ['json', 'storageJson'], ['dir', 'storageDir'], ['links', 'storageLinks'], ['ts', 'storageTs']]
      .map(([v, k]) => `<option value="${v}" ${kind === v ? 'selected' : ''}>${esc(t(k))}</option>`).join('');
    const field = (id, key, value, ph = '', dataKey = 'file') => `<div class="field"><div class="field-label">${t(key)}</div>
      <input id="${id}" data-storage-field="${dataKey}" value="${esc(value ?? '')}" placeholder="${esc(ph)}" /></div>`;
    let extra = '';
    if (kind === 'dir') {
      extra = `<div class="field-grid">
        ${field('type-storage-dir', 'typeStorageDir', st.dir, '../src/data/xxx', 'dir')}
        ${field('type-storage-groupKey', 'typeStorageGroupKey', st.groupKey, 'category', 'groupKey')}
      </div>`;
    } else if (kind) {
      const ph = kind === 'ts' ? '../src/data/xxx.ts' : kind === 'links' ? '../data/store.json' : '../src/data/xxx.json';
      extra = `<div class="field-grid">
        ${field('type-storage-file', 'typeStorageFile', st.file, ph)}
        ${kind === 'ts' ? field('type-storage-varName', 'typeStorageVar', st.varName, 'ITEMS', 'varName') : ''}
        ${kind === 'json' ? field('type-storage-itemKey', 'typeStorageItemKey', st.itemKey, 'RECORDS', 'itemKey') : ''}
      </div>`;
    }
    const ro = kind ? `<label style="display:block;margin-top:6px"><input type="checkbox" id="type-storage-ro" ${st.readOnly === true ? 'checked' : ''}/> ${t('typeStorageReadOnly')}</label>` : '';
    const treeFields = tree ? `<div class="field-grid">
        <div class="field"><div class="field-label">${t('typeTreeSection')}</div>
          <input id="type-tree-section" value="${esc(tree.section || '')}" placeholder="section" /></div>
        <div class="field"><div class="field-label">${t('typeTreeFormat')}</div>
          <select id="type-tree-format">
            <option value="nodes" ${tree.format !== 'groups' ? 'selected' : ''}>${t('typeTreeNodes')}</option>
            <option value="groups" ${tree.format === 'groups' ? 'selected' : ''}>${t('typeTreeGroups')}</option>
          </select></div>
      </div><div class="hint">${t('typeTreeHint')}</div>` : '';
    return `<div class="toolbar" style="margin-top:14px"><strong>${t('typeStorage')}</strong><span class="sub">${t('typeStorageHint')}</span></div>
      <div class="field-grid"><div class="field"><div class="field-label">${t('typeStorageKind')}</div>
        <select id="type-storage-kind">${kindOpts}</select></div></div>
      ${extra}${ro}
      <div class="toolbar" style="margin-top:14px"><strong>${t('typeTree')}</strong>
        <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="type-tree-on" ${tree ? 'checked' : ''}/> ${t('typeTreeEnable')}</label></div>
      ${treeFields}`;
  }

  function treeCard() {
    const tree = savedType()?.tree;
    if (!tree) return '';
    const alias = tree.section;
    if (tree.format === 'groups') {
      if (!sections[alias] || typeof sections[alias] !== 'object' || Array.isArray(sections[alias])) sections[alias] = {};
      const entries = Object.entries(sections[alias]);
      return `<div class="card" style="padding:16px;margin-bottom:16px">
        <div class="toolbar"><strong>${t('typeTree')}</strong><span class="sub">${esc(alias)} · ${t('typeTreeGroups')}</span>
          <button class="btn-mini" id="tree-group-add">+ ${t('treeAddGroup')}</button></div>
        ${entries.map(([group, list], gi) => `<div class="card" style="padding:10px;margin-top:10px">
          <div class="toolbar"><input data-tree-group="${gi}" value="${esc(group)}" placeholder="${esc(t('treeGroupName'))}" />
            <button class="btn-mini" data-tree-leaf-add="${gi}">+ ${t('treeAddItem')}</button>
            <button class="btn-mini danger" data-tree-group-del="${gi}">${t('delete')}</button></div>
          ${(Array.isArray(list) ? list : []).map((item, ii) => `<div style="display:flex;gap:6px;align-items:center;margin-top:6px;padding-left:20px">
            <input data-tree-leaf="${gi}.${ii}" value="${esc(String(item))}" />
            <button class="btn-mini danger" data-tree-leaf-del="${gi}.${ii}">${t('delete')}</button></div>`).join('')}
        </div>`).join('') || `<div class="empty small" style="margin-top:8px">${t('treeEmpty')}</div>`}
        <div class="hint">${t('typeTreeSaveHint')}</div>
      </div>`;
    }
    if (!Array.isArray(sections[alias])) sections[alias] = [];
    const idKey = tree.idKey || 'slug';
    const labelKey = tree.labelKey || 'name';
    const childrenKey = tree.childrenKey || 'children';
    const nodeHtml = (nodes, path = [], depth = 0) => nodes.map((node, i) => {
      const p = [...path, i];
      const pid = p.join('.');
      const kids = Array.isArray(node?.[childrenKey]) ? node[childrenKey] : [];
      return `<div style="display:flex;gap:6px;align-items:center;margin-top:6px;padding-left:${depth * 20}px">
          <input data-tree-node="${pid}" data-tree-prop="id" value="${esc(node?.[idKey] ?? '')}" placeholder="${esc(t('treeNodeId'))}" />
          <input data-tree-node="${pid}" data-tree-prop="label" value="${esc(node?.[labelKey] ?? '')}" placeholder="${esc(t('treeNodeLabel'))}" />
          <button class="btn-mini" data-tree-child-add="${pid}">+ ${t('treeAddChild')}</button>
          <button class="btn-mini danger" data-tree-node-del="${pid}">${t('delete')}</button></div>
        ${kids.length ? nodeHtml(kids, p, depth + 1) : ''}`;
    }).join('');
    return `<div class="card" style="padding:16px;margin-bottom:16px">
      <div class="toolbar"><strong>${t('typeTree')}</strong><span class="sub">${esc(alias)} · ${t('typeTreeNodes')}</span>
        <button class="btn-mini" id="tree-node-add">+ ${t('treeAddNode')}</button></div>
      ${nodeHtml(sections[alias]) || `<div class="empty small" style="margin-top:8px">${t('treeEmpty')}</div>`}
      <div class="hint">${t('typeTreeSaveHint')}</div>
    </div>`;
  }

  function settingsCard() {
    return `<div class="card" style="padding:16px;margin-bottom:16px">
      <div class="toolbar"><strong>${isNew ? t('typeNew') : t('typeSettings')}</strong>
        <span class="sub">${isNew ? t('typeNewHint') : t('typeSlug') + ': ' + esc(active)}</span></div>
      <div class="field-grid">
        <div class="field"><div class="field-label">${t('typeName')}</div>
          <input id="type-name" value="${esc(draft.name)}" /></div>
        <div class="field"><div class="field-label">${t('typeFieldEn')}</div>
          <input id="type-name-en" value="${esc(draft.nameEn)}" /></div>
        <div class="field"><div class="field-label">${t('typeSlug')}</div>
          <input id="type-slug" value="${esc(draft.slug)}" ${isNew ? '' : 'readonly'} title="${esc(t('typeSlugHint'))}" /></div>
      </div>
      <div class="toolbar" style="margin-top:14px"><strong>${t('typeFields')}</strong>
        <button class="btn-mini" id="type-field-add">+ ${t('typeAddField')}</button></div>
      <table class="data-table editable"><thead><tr><th>${t('typeFieldKey')}</th><th>${t('typeFieldLabel')}</th><th>${t('typeFieldEn')}</th><th>${t('typeFieldType')}</th><th>${t('typeFieldOptions')}</th><th>${t('actions')}</th></tr></thead><tbody>
        ${draft.fields.map((f, i) => `<tr data-fi="${i}">
          <td><input data-fk="key" value="${esc(f.key)}" /></td>
          <td><input data-fk="label" value="${esc(f.label)}" /></td>
          <td><input data-fk="labelEn" value="${esc(f.labelEn)}" /></td>
          <td><select data-fk="type">${CONTENT_FIELD_TYPES.map((k) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${t('field' + k[0].toUpperCase() + k.slice(1))}</option>`).join('')}</select></td>
          <td>${fieldOptionsHtml(f)}</td>
          <td><button class="btn-mini danger" data-field-del="${i}">${t('delete')}</button></td>
        </tr>`).join('')}
      </tbody></table>
      ${storageSettingsHtml()}
      <div class="toolbar" style="margin-top:14px">
        <button class="btn primary" id="type-save" ${typeDirty ? '' : 'disabled'}>${t('save')}</button>
        ${isNew ? '' : `<button class="btn-mini danger" id="type-delete">${t('typeDelete')}</button>`}
      </div>
    </div>`;
  }

  function recordsCard() {
    const fields = savedType()?.fields || [];
    const keyField = savedType()?.keyField || 'slug';
    const hasKey = fields.some((f) => f.key === keyField);
    return `${treeCard()}${hasKey ? '' : `<div class="hint">${esc(t('typeKeyFieldHint'))}</div>`}
    <div class="toolbar"><strong>${t('typeRecords')}</strong>
      <button class="btn-mini" id="type-row-add">+ ${t('typeAddRow')}</button>
      <button class="btn primary" id="type-records-save" ${recordDirty ? '' : 'disabled'}>${t('typeSaveRecords')}</button>
      <span class="count">${items.length}</span>
      <span class="sub">${t('typeRecordsHint')} · ${t('typeDataFile')}: <code>${esc(recordFile)}</code></span>
    </div>
    ${items.length ? `<div class="card"><table class="data-table editable"><thead><tr>
      ${fields.map((f) => `<th>${esc(fieldLabel(f))}${f.required ? ' *' : ''}</th>`).join('')}
      <th>${t('actions')}</th></tr></thead><tbody>
      ${items.map((r, idx) => `<tr data-ri="${idx}">
        ${fields.map((f) => `<td>${cellInput(f, r[f.key], idx)}</td>`).join('')}
        <td class="nowrap"><button class="btn-mini danger" data-row-del="${idx}">${t('delete')}</button></td>
      </tr>`).join('')}
    </tbody></table></div>` : `<div class="empty small">${t('typeNoRecords')}</div>`}`;
  }

  function draw() {
    const builtinItem = BUILTIN_TYPES.find((x) => x.slug === builtin);
    let body;
    if (builtinItem) {
      body = `<div class="card" style="padding:16px">
        <div class="toolbar"><strong>${esc(builtinItem.label())}</strong><span class="badge">${t('typeBuiltin')}</span></div>
        <div class="hint">${esc(t('typeBuiltinHint'))}</div>
        <button class="btn-mini" id="type-open-panel">${t('typeOpenPanel', { name: builtinItem.label() })} →</button>
      </div>`;
    } else if (!isNew && !active) {
      // 一个自建类型都没有：空态 + 新建按钮，绝不自动进入新建表单
      body = `<div class="card empty" style="padding:24px">${t('typeNoTypes')}
        <div style="margin-top:12px"><button class="btn primary" id="type-empty-new">+ ${t('typeNew')}</button></div></div>`;
    } else {
      body = settingsCard() + (isNew ? `<div class="hint">${t('typeSelectHint')}</div>` : recordsCard());
    }
    box.innerHTML = `<div class="toolbar">
      <span class="sub">${t('typeList')}</span>
      ${BUILTIN_TYPES.map((b) => `<button class="chip ${builtin === b.slug ? 'active' : ''}" data-builtin="${b.slug}">${esc(b.label())} · ${t('typeBuiltin')}</button>`).join('')}
      ${types.map((x) => `<button class="chip ${!isNew && !builtin && x.slug === active ? 'active' : ''}" data-type-pick="${esc(x.slug)}">${esc(lang === 'en' ? (x.nameEn || x.name) : x.name)}</button>`).join('')}
      <button class="chip ${isNew ? 'active' : ''}" id="type-new">+ ${t('typeNew')}</button>
    </div>${body}`;
    bind();
  }

  function startNew() {
    if (dirty && !confirm(t('discardLeave'))) return;
    clearDirty(); builtin = ''; isNew = true; active = ''; draft = blankDraft(); items = []; recordFile = '';
    setSaveState(''); draw();
  }

  function bind() {
    box.querySelectorAll('[data-builtin]').forEach((b) => b.addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      clearDirty(); builtin = b.dataset.builtin; active = ''; isNew = false; draft = null; items = []; recordFile = '';
      setSaveState(''); draw();
    }));
    const openBuiltin = document.getElementById('type-open-panel');
    if (openBuiltin) openBuiltin.addEventListener('click', () => navigate(BUILTIN_TYPES.find((x) => x.slug === builtin).panel));
    box.querySelectorAll('[data-type-pick]').forEach((b) => b.addEventListener('click', () => {
      const slug = b.dataset.typePick;
      if (!isNew && !builtin && slug === active) return;
      if (dirty && !confirm(t('discardLeave'))) return;
      clearDirty(); builtin = ''; active = slug; isNew = false; draft = copyType(savedType());
      loadRecords().then(() => { setSaveState(''); draw(); }).catch((e) => setSaveState(e.message, 'err'));
    }));
    // 工具栏与空态卡片各有一个新建按钮，两个都要绑（用 || 会漏掉空态那个）
    ['type-new', 'type-empty-new'].forEach((id) => {
      const b = document.getElementById(id);
      if (b) b.addEventListener('click', startNew);
    });
    const bindText = (id, key) => {
      const input = document.getElementById(id);
      if (!input) return;
      input.addEventListener('input', () => {
        draft[key] = input.value; markDirty('type');
        const btn = document.getElementById('type-save'); if (btn) btn.disabled = false;
      });
    };
    bindText('type-name', 'name'); bindText('type-name-en', 'nameEn'); bindText('type-slug', 'slug');

    // 数据绑定（json / dir / links / ts）
    const enableTypeSave = () => { const btn = document.getElementById('type-save'); if (btn) btn.disabled = false; };
    const storageKind = document.getElementById('type-storage-kind');
    if (storageKind) storageKind.addEventListener('change', () => {
      const v = storageKind.value;
      if (!v) delete draft.storage;
      else if (draft.storage?.kind === v) draft.storage = { ...draft.storage, kind: v };
      else draft.storage = { kind: v };
      markDirty('type');
      draw();
    });
    box.querySelectorAll('[data-storage-field]').forEach((inp) => inp.addEventListener('input', () => {
      if (!draft.storage) draft.storage = { kind: 'json' };
      draft.storage[inp.dataset.storageField] = inp.value;
      markDirty('type'); enableTypeSave();
    }));
    const storageRo = document.getElementById('type-storage-ro');
    if (storageRo) storageRo.addEventListener('change', () => {
      if (!draft.storage) draft.storage = { kind: 'json' };
      draft.storage.readOnly = storageRo.checked;
      markDirty('type'); enableTypeSave();
    });

    // 树形视图配置
    const treeOn = document.getElementById('type-tree-on');
    if (treeOn) treeOn.addEventListener('change', () => {
      if (treeOn.checked) draft.tree = { section: draft.tree?.section || '', format: draft.tree?.format || 'nodes' };
      else delete draft.tree;
      markDirty('type');
      draw();
    });
    const treeSectionInput = document.getElementById('type-tree-section');
    if (treeSectionInput) treeSectionInput.addEventListener('input', () => {
      if (!draft.tree) return;
      draft.tree.section = treeSectionInput.value.trim();
      markDirty('type'); enableTypeSave();
    });
    const treeFormatInput = document.getElementById('type-tree-format');
    if (treeFormatInput) treeFormatInput.addEventListener('change', () => {
      if (!draft.tree) return;
      draft.tree = { ...draft.tree, format: treeFormatInput.value };
      markDirty('type');
      draw();
    });

    // 树形区块编辑：随记录一起保存（sectionDirty 标脏，保存时放进 patch）
    const treeDef = () => savedType()?.tree || null;
    const markSection = (alias) => {
      sectionDirty[alias] = true;
      markDirty('records');
      const btn = document.getElementById('type-records-save');
      if (btn) btn.disabled = false;
    };
    const parseTreePath = (s) => String(s).split('.').filter((x) => x !== '').map(Number);
    const nodeRef = (path) => {
      const tree = treeDef();
      if (!tree || tree.format === 'groups' || !Array.isArray(sections[tree.section])) return null;
      let list = sections[tree.section];
      let node = null;
      for (let i = 0; i < path.length; i++) {
        const idx = path[i];
        node = list[idx];
        if (!node) return null;
        if (i < path.length - 1) {
          const ck = tree.childrenKey || 'children';
          if (!Array.isArray(node[ck])) node[ck] = [];
          list = node[ck];
        }
      }
      return { list, node, index: path[path.length - 1] };
    };
    const blankNode = (tree) => ({ [tree.idKey || 'slug']: '', [tree.labelKey || 'name']: '' });
    box.querySelectorAll('[data-tree-node]').forEach((inp) => inp.addEventListener('input', () => {
      const tree = treeDef(); if (!tree) return;
      const ref = nodeRef(parseTreePath(inp.dataset.treeNode)); if (!ref) return;
      ref.node[inp.dataset.treeProp === 'id' ? (tree.idKey || 'slug') : (tree.labelKey || 'name')] = inp.value;
      markSection(tree.section);
    }));
    const treeNodeAdd = document.getElementById('tree-node-add');
    if (treeNodeAdd) treeNodeAdd.addEventListener('click', () => {
      const tree = treeDef(); if (!tree) return;
      if (!Array.isArray(sections[tree.section])) sections[tree.section] = [];
      sections[tree.section].push(blankNode(tree));
      markSection(tree.section); draw();
    });
    box.querySelectorAll('[data-tree-child-add]').forEach((b) => b.addEventListener('click', () => {
      const tree = treeDef(); if (!tree) return;
      const ref = nodeRef(parseTreePath(b.dataset.treeChildAdd)); if (!ref) return;
      const ck = tree.childrenKey || 'children';
      if (!Array.isArray(ref.node[ck])) ref.node[ck] = [];
      ref.node[ck].push(blankNode(tree));
      markSection(tree.section); draw();
    }));
    box.querySelectorAll('[data-tree-node-del]').forEach((b) => b.addEventListener('click', () => {
      const ref = nodeRef(parseTreePath(b.dataset.treeNodeDel)); if (!ref) return;
      ref.list.splice(ref.index, 1);
      markSection(treeDef().section); draw();
    }));
    const groupObj = (tree) => {
      if (!sections[tree.section] || typeof sections[tree.section] !== 'object' || Array.isArray(sections[tree.section])) sections[tree.section] = {};
      return sections[tree.section];
    };
    box.querySelectorAll('[data-tree-group]').forEach((inp) => inp.addEventListener('input', () => {
      const tree = treeDef(); if (!tree) return;
      const obj = groupObj(tree);
      const gi = Number(inp.dataset.treeGroup);
      const entries = Object.entries(obj);
      const oldKey = entries[gi]?.[0];
      if (oldKey === undefined || inp.value === oldKey) return;
      if (Object.prototype.hasOwnProperty.call(obj, inp.value)) { setSaveState(t('treeGroupDup'), 'err'); return; }
      const next = {};
      entries.forEach(([k, v], i) => { next[i === gi ? inp.value : k] = v; });
      sections[tree.section] = next;
      markSection(tree.section);
    }));
    box.querySelectorAll('[data-tree-leaf]').forEach((inp) => inp.addEventListener('input', () => {
      const tree = treeDef(); if (!tree) return;
      const obj = groupObj(tree);
      const [gi, li] = inp.dataset.treeLeaf.split('.').map(Number);
      const key = Object.keys(obj)[gi];
      if (key === undefined || !Array.isArray(obj[key])) return;
      obj[key][li] = inp.value;
      markSection(tree.section);
    }));
    const treeGroupAdd = document.getElementById('tree-group-add');
    if (treeGroupAdd) treeGroupAdd.addEventListener('click', () => {
      const tree = treeDef(); if (!tree) return;
      const obj = groupObj(tree);
      const base = t('treeGroupNew');
      let name = base, n = 2;
      while (Object.prototype.hasOwnProperty.call(obj, name)) name = `${base} ${n++}`;
      obj[name] = [];
      markSection(tree.section); draw();
    });
    box.querySelectorAll('[data-tree-leaf-add]').forEach((b) => b.addEventListener('click', () => {
      const tree = treeDef(); if (!tree) return;
      const obj = groupObj(tree);
      const key = Object.keys(obj)[Number(b.dataset.treeLeafAdd)];
      if (key === undefined) return;
      if (!Array.isArray(obj[key])) obj[key] = [];
      obj[key].push('');
      markSection(tree.section); draw();
    }));
    box.querySelectorAll('[data-tree-group-del]').forEach((b) => b.addEventListener('click', () => {
      const tree = treeDef(); if (!tree) return;
      const obj = groupObj(tree);
      const entries = Object.entries(obj);
      const gi = Number(b.dataset.treeGroupDel);
      if (!entries[gi]) return;
      const next = {};
      entries.forEach(([k, v], i) => { if (i !== gi) next[k] = v; });
      sections[tree.section] = next;
      markSection(tree.section); draw();
    }));
    box.querySelectorAll('[data-tree-leaf-del]').forEach((b) => b.addEventListener('click', () => {
      const tree = treeDef(); if (!tree) return;
      const obj = groupObj(tree);
      const [gi, li] = b.dataset.treeLeafDel.split('.').map(Number);
      const key = Object.keys(obj)[gi];
      if (key === undefined || !Array.isArray(obj[key])) return;
      obj[key].splice(li, 1);
      markSection(tree.section); draw();
    }));
    box.querySelectorAll('tr[data-fi] input[data-fk]').forEach((inp) => inp.addEventListener('input', () => {
      draft.fields[Number(inp.closest('tr').dataset.fi)][inp.dataset.fk] = inp.value;
      markDirty('type');
      const btn = document.getElementById('type-save'); if (btn) btn.disabled = false;
    }));
    box.querySelectorAll('tr[data-fi] select[data-fk]').forEach((sel) => sel.addEventListener('change', () => {
      const f = draft.fields[Number(sel.closest('tr').dataset.fi)];
      f.type = sel.value;
      markDirty('type');
      const btn = document.getElementById('type-save'); if (btn) btn.disabled = false;
      draw(); // 选项区随字段类型变化重画
    }));
    box.querySelectorAll('tr[data-fi] [data-fo]').forEach((el) => {
      const ev = el.type === 'checkbox' || el.tagName === 'TEXTAREA' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        const f = draft.fields[Number(el.closest('tr').dataset.fi)];
        const key = el.dataset.fo;
        if (el.type === 'checkbox') f[key] = el.checked;
        else if (key === 'options') f.options = el.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
        else f[key] = el.value;
        markDirty('type');
        const btn = document.getElementById('type-save'); if (btn) btn.disabled = false;
      });
    });
    const fieldAdd = document.getElementById('type-field-add');
    if (fieldAdd) fieldAdd.addEventListener('click', () => {
      draft.fields.push({ key: '', label: '', labelEn: '', type: 'text' }); markDirty('type'); draw();
    });
    box.querySelectorAll('[data-field-del]').forEach((b) => b.addEventListener('click', () => {
      draft.fields.splice(Number(b.dataset.fieldDel), 1); markDirty('type'); draw();
    }));
    const saveBtn = document.getElementById('type-save');
    if (saveBtn) saveBtn.addEventListener('click', saveType);
    const delType = document.getElementById('type-delete');
    if (delType) delType.addEventListener('click', deleteType);
    const rowAdd = document.getElementById('type-row-add');
    if (rowAdd) rowAdd.addEventListener('click', () => {
      const row = {};
      for (const f of (savedType()?.fields || [])) {
        const def = f.defaultValue;
        if (f.type === 'checkbox') row[f.key] = def === true || String(def).toLowerCase() === 'true';
        else if (f.type === 'select' && f.multiple) row[f.key] = Array.isArray(def) ? def.slice() : String(def || '').split(',').map((x) => x.trim()).filter(Boolean);
        else row[f.key] = def ?? '';
      }
      items.push(row); markDirty('records'); draw();
    });
    const recSave = document.getElementById('type-records-save');
    if (recSave) recSave.addEventListener('click', saveRecords);
    box.querySelectorAll('[data-ri] input, [data-ri] textarea, [data-ri] select').forEach((inp) => {
      const ev = inp.dataset.multi === '1' || inp.type === 'checkbox' ? 'change' : 'input';
      inp.addEventListener(ev, () => {
        const idx = Number(inp.closest('tr').dataset.ri);
        if (inp.dataset.multi === '1') items[idx][inp.dataset.f] = [...inp.selectedOptions].map((o) => o.value);
        else if (inp.type === 'checkbox') items[idx][inp.dataset.f] = inp.checked;
        else items[idx][inp.dataset.f] = inp.value;
        markDirty('records');
        const btn = document.getElementById('type-records-save'); if (btn) btn.disabled = false;
        if (inp.dataset.imageInput !== undefined) {
          const td = inp.closest('td');
          td.querySelector('.type-thumb')?.remove();
          if (inp.value) {
            const img = document.createElement('img');
            img.className = 'type-thumb'; img.src = inp.value; img.alt = '';
            img.addEventListener('error', () => img.remove());
            inp.insertAdjacentElement('afterend', img); // 缩略图放在输入框后，选图按钮前
          }
        }
      });
    });
    box.querySelectorAll('[data-image-pick]').forEach((b) => b.addEventListener('click', () => {
      const idx = Number(b.dataset.imagePick);
      openMediaPicker((url) => {
        items[idx][b.dataset.f] = url;
        markDirty('records'); draw();
      }, { upload: true });
    }));
    box.querySelectorAll('.type-thumb').forEach((img) => img.addEventListener('error', () => img.remove()));
    box.querySelectorAll('[data-row-del]').forEach((b) => b.addEventListener('click', () => {
      items.splice(Number(b.dataset.rowDel), 1); markDirty('records'); draw();
    }));
  }

  async function saveType() {
    if (recordDirty && !confirm(t('discardLeave'))) return;
    if (!draft.fields.length) { setSaveState(t('typeNeedField'), 'err'); return; }
    if (draft.tree && !String(draft.tree.section || '').trim()) { setSaveState(t('typeTreeSectionRequired'), 'err'); return; }
    setSaveState(t('saving'), '');
    try {
      const payload = { type: draft };
      if (!isNew) payload.slug = active;
      const res = await api('/api/admin/types', { method: isNew ? 'POST' : 'PUT', body: JSON.stringify(payload) });
      const slug = res.type?.slug || active;
      clearDirty();
      await loadTypes(slug);
      setSaveState(t('typeSaved'), 'ok'); draw();
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  async function deleteType() {
    if (!confirm(t('typeDeleteConfirm', { name: draft.name, count: items.length }))) return;
    setSaveState(t('saving'), '');
    try {
      await api('/api/admin/types', { method: 'DELETE', body: JSON.stringify({ slug: active, deleteData: true }) });
      clearDirty(); await loadTypes('');
      setSaveState(t('typeDeleted'), 'ok'); draw();
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  async function saveRecords() {
    const missing = (savedType()?.fields || []).filter((f) => f.required && f.type !== 'checkbox'
      && items.some((row) => { const v = row[f.key]; return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length); }));
    if (missing.length) { setSaveState(t('typeRequiredMissing', { names: missing.map(fieldLabel).join('、') }), 'err'); return; }
    setSaveState(t('saving'), '');
    try {
      const payload = { type: active, items };
      const patch = {};
      for (const [alias, flag] of Object.entries(sectionDirty)) if (flag) patch[alias] = sections[alias];
      if (Object.keys(patch).length) payload.patch = patch;
      await api('/api/admin/type-data', { method: 'PUT', body: JSON.stringify(payload) });
      clearDirty(); await loadRecords();
      setSaveState(t('typeRecordSaved'), 'ok'); draw();
    } catch (e) { setSaveState(e.message, 'err'); }
  }

  await loadTypes();
  draw();
}

// ---------------- 优惠活动（deals.csv） ----------------

async function renderDeals(box, data) {
  let rows = (data.deals || []).map((d) => ({ ...d }));
  const readOnly = data.readOnly === true; // 品牌 JSON 由 CSV 生成，后台只读
  let query = '';
  let editing = null; // { row, isNew, index }

  function drawList() {
    const shown = query
      ? rows.filter((r) => (r.id + r.title + (r.campaign || '') + r.href).toLowerCase().includes(query.toLowerCase()))
      : rows;
    const info = paginate('deals', shown);
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="deal-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini" id="deal-import">${t('import')}</button>
        <button class="btn-mini" id="deal-import-file">${t('importFile')}</button>
        <input type="file" id="deal-file" accept=".csv,.txt,.json" style="display:none" />
        ${readOnly ? '' : `
        <button class="btn-mini primary" id="deal-add">+ ${t('dealNew')}</button>
        <button class="btn primary" id="deal-save" ${dirty ? '' : 'disabled'}>${t('saveAll')}</button>`}
        <span class="count">${shown.length} / ${rows.length}</span>
      </div>
      <div class="hint">${readOnly ? t('dealsReadOnlyHint') : t('dealDateHint')} · ${t('dealImportHint')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('title')}</th><th>${t('dealCampaign')}</th><th>${t('dealCoupon')}</th>
        <th>${t('dealTime')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => {
        const i = rows.indexOf(r);
        return `<tr data-idx="${i}">
          <td><a class="row-name" href="${esc(adminFrontHref(r.campaign ? `/deals?campaign=${encodeURIComponent(String(r.campaign).toLowerCase().replace(/[^a-z0-9]+/g, '-'))}` : '/deals'))}" target="_blank" rel="noopener" title="${esc(t('openFrontend'))}">${esc(r.title || '—')}</a><span class="row-sub">${esc(r.id)}</span></td>
          <td>${esc(r.campaign || '—')}</td>
          <td>${r.coupon ? `<code>${esc(r.coupon)}</code>` : '<span class="muted-dash">—</span>'}</td>
          <td class="nowrap sub">${esc(r.startDate || '')}${r.endDate ? ' → ' + esc(r.endDate) : ''}</td>
          <td class="nowrap">${readOnly ? '' : `<button class="btn-mini" data-edit="${i}">${t('edit')}</button>
            <button class="btn-mini danger" data-del="${i}">${t('delete')}</button>`}</td>
        </tr>`;
      }).join('')}</tbody></table></div>
      ${pagerHtml('deals', info, query ? t('filteredNote', { count: rows.length }) : '')}`;
    bindPager(box, 'deals', drawList);
    const search = document.getElementById('deal-search');
    search.addEventListener('input', () => {
      query = search.value;
      pageState.deals = 1;
      const pos = search.selectionStart;
      drawList();
      const s2 = document.getElementById('deal-search');
      s2.focus(); s2.setSelectionRange(pos, pos);
    });
    document.getElementById('deal-import').addEventListener('click', () => {
      const text = prompt(t('dealImportHint'));
      if (text) importText(text);
    });
    document.getElementById('deal-import-file').addEventListener('click', () => document.getElementById('deal-file').click());
    document.getElementById('deal-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (f) importText(await f.text());
    });
    if (!readOnly) {
    document.getElementById('deal-add').addEventListener('click', () => {
      editing = { row: { id: '', title: '', content: '', campaign: '', coupon: '', href: '', startDate: '', endDate: '', image: '' }, isNew: true, index: -1 };
      drawEditor();
    });
    document.getElementById('deal-save').addEventListener('click', persist);
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.edit);
      editing = { row: { ...rows[i] }, isNew: false, index: i };
      drawEditor();
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const i = Number(b.dataset.del);
      const r = rows[i];
      if (!confirm(`${t('delete')} ${r.title || r.id}?`)) return;
      const backup = rows.slice();
      rows.splice(i, 1);
      try {
        await api('/api/admin/deals', { method: 'PUT', body: JSON.stringify({ deals: rows }) });
        dirty = false; setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { rows = backup; setSaveState(e.message, 'err'); drawList(); }
    }));
    }
  }

  async function importText(text) {
    if (!text.trim()) return;
    try {
      const r = await api('/api/admin/deals/import', { method: 'POST', body: JSON.stringify({ text }) });
      rows = (await api('/api/admin/deals')).deals.map((d) => ({ ...d }));
      setSaveState(`${t('imported')} ${r.imported} · ${t('title')} ${r.total}`, 'ok');
      drawList();
    } catch (e) { setSaveState(e.message, 'err'); }
  }

  function drawEditor() {
    const r = editing.row;
    const f = (key, label, opts = {}) => `<div class="art-field ${opts.full ? 'full' : ''}"><label>${label}</label>
      ${opts.area
        ? `<textarea data-df="${key}" rows="${opts.rows || 4}">${esc(r[key] ?? '')}</textarea>`
        : `<input data-df="${key}" value="${esc(r[key] ?? '')}" ${opts.type ? `type="${opts.type}"` : ''} />`}
      ${opts.hint ? `<div class="field-hint">${opts.hint}</div>` : ''}</div>`;
    box.innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="deal-back">← ${t('backList')}</button>
        ${editing.isNew ? '' : `<button class="btn-mini" id="deal-history">${t('history')}</button>`}
        <h2>${editing.isNew ? t('dealNew') : t('dealDetail')}</h2>
        <span class="badge">${esc(r.id || '')}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="deal-apply">${t('save')}</button>
      </div>
      <div class="card">
        <div class="section-title">${t('productMain')}</div>
        <div class="art-fields form-grid">
          ${f('title', t('title'))}
          ${f('id', t('dealId'))}
          ${f('campaign', t('dealCampaign'))}
          ${f('coupon', t('dealCoupon'))}
          ${f('href', t('url'))}
          ${f('image', t('dealImage'))}
          ${f('startDate', t('dealStart'))}
          ${f('endDate', t('dealEnd'), { hint: t('dealDateHint') })}
          ${f('content', t('content'), { area: true, full: true, rows: 6, hint: t('dealContentHint') })}
        </div>
        <div class="form-actions">
          <button class="btn primary" id="deal-apply2">${t('save')}</button>
          ${editing.isNew ? '' : `<button class="btn-mini danger" id="deal-del">${t('delete')}</button>`}
        </div>
      </div>`;
    box.querySelectorAll('[data-df]').forEach((inp) => inp.addEventListener('input', () => { r[inp.dataset.df] = inp.value; dirty = true; setSaveState(t('unsaved'), 'warn'); }));
    const dealImage = box.querySelector('[data-df="image"]');
    if (dealImage) { dealImage.dataset.mediaInput = '1'; bindMediaPickers(box); }
    box.querySelector('#deal-back').addEventListener('click', () => { if (dirty && !confirm(t('discardLeave'))) return; dirty = false; drawList(); });
    const hist = box.querySelector('#deal-history');
    if (hist) hist.addEventListener('click', () => {
      openHistory({ type: 'deals', slug: r.id, currentText: JSON.stringify(r, null, 2), onRestored: async () => {
        rows = (await api('/api/admin/deals')).deals.map((x) => ({ ...x })); editing = null; drawList();
      } });
    });
    const apply = async () => {
      if (!r.id.trim()) { setSaveState(t('idRequired', { name: r.title || '—' }), 'err'); return; }
      if (!r.title.trim()) { setSaveState(t('titleRequired', { id: r.id }), 'err'); return; }
      if (rows.some((x, i) => i !== editing.index && x.id === r.id)) { setSaveState(t('idDup', { id: r.id }), 'err'); return; }
      const backup = rows.slice();
      if (editing.isNew) rows.push({ ...r }); else rows[editing.index] = { ...r };
      try {
        setSaveState(t('saving'), '');
        await api('/api/admin/deals', { method: 'PUT', body: JSON.stringify({ deals: rows }) });
        dirty = false; setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { rows = backup; setSaveState(e.message, 'err'); }
    };
    box.querySelector('#deal-apply').addEventListener('click', apply);
    box.querySelector('#deal-apply2').addEventListener('click', apply);
    const del = box.querySelector('#deal-del');
    if (del) del.addEventListener('click', async () => {
      if (!confirm(`${t('delete')} ${r.title || r.id}?`)) return;
      const backup = rows.slice();
      rows.splice(editing.index, 1);
      try {
        await api('/api/admin/deals', { method: 'PUT', body: JSON.stringify({ deals: rows }) });
        dirty = false; setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { rows = backup; setSaveState(e.message, 'err'); }
    });
  }

  async function persist() {
    for (const r of rows) {
      if (!String(r.id || '').trim()) { setSaveState(t('idRequired', { name: r.title || '—' }), 'err'); return; }
      if (!String(r.title || '').trim()) { setSaveState(t('titleRequired', { id: r.id }), 'err'); return; }
    }
    try {
      setSaveState(t('saving'), '');
      const res = await api('/api/admin/deals', { method: 'PUT', body: JSON.stringify({ deals: rows }) });
      dirty = false;
      setSaveState(t('saved') + ' · ' + res.count, 'ok');
      drawList();
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  drawList();
}

// ---------------- 工具目录（tools.ts） ----------------

async function renderTools(box, data) {
  // GET 返回全量；本页只编辑 tools，保存时带上未动的 categoryTree/featuredSlugs
  const rest = { categoryTree: data.categoryTree, featuredSlugs: data.featuredSlugs };
  const migrate = (t0) => {
    const type = t0.hrefType || 'official';
    return {
      ...t0,
      officialUrl: t0.officialUrl ?? (type === 'official' ? (t0.href || '') : ''),
      affiliateUrl: t0.affiliateUrl ?? (type === 'affiliate' ? (t0.href || '') : (t0.affiliateSlug ? `/goto/${t0.affiliateSlug}/` : '')),
      reviewUrl: t0.reviewUrl ?? (type === 'review' ? (t0.href || '') : ''),
      linkType: t0.linkType || type,
      hrefType: type,
    };
  };
  let rows = data.tools.map(migrate);
  let query = '';
  let editing = null;   // 当前编辑的行副本
  let editOrig = null;  // slug 原名（改 slug 要删旧记录）
  let editIndex = -1;   // 在 rows 里的位置；新建为 -1

  function drawList() {
    const shown = query
      ? rows.filter((r) => (r.slug + r.name + r.tagline + (r.categories || []).join(',')).toLowerCase().includes(query.toLowerCase()))
      : rows;
    const info = paginate('tools', shown);
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="tool-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini primary" id="tool-add">+ ${t('add')}</button>
        <button class="btn primary" id="tool-save" ${dirty ? '' : 'disabled'}>${t('saveAll')}</button>
        <span class="count">${shown.length} / ${rows.length}</span>
      </div>
      <div class="hint">${t('toolCatsHint')} · ${t('toolSaved')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('toolName')}</th><th>slug</th><th>${t('toolTagline')}</th><th>${t('toolCats')}</th><th>${t('toolActive')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => {
        const i = rows.indexOf(r);
        return `<tr data-i="${i}">
          <td><span class="row-name">${esc(r.name)}</span></td>
          <td><code>${esc(r.slug)}</code></td><td class="sub">${esc(r.tagline || '')}</td>
          <td>${esc((r.categories || []).join(', '))}</td>
          <td class="sub">${esc(t(r.linkType === 'review' ? 'toolReviewShort' : r.linkType === 'affiliate' ? 'toolAffiliateShort' : 'toolOfficialShort'))}
            <div class="row-sub">${esc(r[r.linkType === 'review' ? 'reviewUrl' : r.linkType === 'affiliate' ? 'affiliateUrl' : 'officialUrl'] || '—')}</div></td>
          <td class="nowrap"><button class="btn-mini" data-edit="${i}">${t('edit')}</button>
            <button class="btn-mini danger" data-del="${i}">${t('delete')}</button></td>
        </tr>`;
      }).join('')}</tbody></table></div>
      ${pagerHtml('tools', info, query ? t('filteredNote', { count: rows.length }) : '')}`;
    bindPager(box, 'tools', drawList);
    const search = box.querySelector('#tool-search');
    search.addEventListener('input', () => {
      query = search.value; pageState.tools = 1; const pos = search.selectionStart;
      drawList();
      const s2 = box.querySelector('#tool-search'); s2.focus(); s2.setSelectionRange(pos, pos);
    });
    box.querySelector('#tool-add').addEventListener('click', () => {
      editing = migrate({ slug: '', name: '', tagline: '', startPrice: '', freeTier: '', categories: [], icon: '', href: '', hrefType: 'official' });
      editOrig = null; editIndex = -1; drawEditor();
    });
    box.querySelector('#tool-save').addEventListener('click', save);
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      editIndex = Number(b.dataset.edit);
      editing = { ...rows[editIndex] }; editOrig = editing.slug; drawEditor();
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      rows.splice(Number(b.dataset.del), 1); markDirty(); drawList();
    }));
  }

  function drawEditor() {
    const r = editing;
    const f = (key, label, opts = {}) => `<div class="art-field ${opts.full ? 'full' : ''}"><label>${label}</label>
      <input data-tf="${key}" value="${esc(r[key] ?? '')}" />
      ${opts.hint ? `<div class="field-hint">${opts.hint}</div>` : ''}</div>`;
    const linkRow = (key, label, hint, ph = '') => `<div class="art-field"><label>${label}</label>
      <input data-tf="${key}" value="${esc(r[key] ?? '')}" placeholder="${esc(ph)}" />
      ${hint ? `<div class="field-hint">${hint}</div>` : ''}</div>`;
    box.innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="tool-back">← ${t('backList')}</button>
        <h2>${editOrig ? t('edit') : t('add')}</h2>
        <span class="badge">${esc(editOrig || t('add'))}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="tool-apply">${editOrig ? t('save') : t('add')}</button>
      </div>
      <div class="art-grid">
        <div class="art-main">
          <div class="card">
            <div class="section-title">${t('toolName')}</div>
            <div class="art-fields form-grid">
              ${f('name', t('toolName'))}
              ${f('slug', t('linkSlug'))}
              ${f('tagline', t('toolTagline'), { full: true })}
              ${f('categories', t('toolCats'), { hint: t('toolCatsHint') })}
              ${f('icon', t('toolIcon'))}
              ${f('startPrice', t('toolPrice'))}
              ${f('freeTier', t('toolFree'))}
            </div>
          </div>
          <div class="card" style="margin-top:16px">
            <div class="section-title">${t('toolLinks')}<span class="sub">${t('toolLinkHint')}</span></div>
            <div class="art-fields">
              ${linkRow('officialUrl', t('toolOfficial'), '', 'https://example.com')}
              ${linkRow('affiliateUrl', t('toolAffiliateUrl'), t('toolAffiliateUrlHint'), t('toolAffiliatePh'))}
              ${linkRow('reviewUrl', t('toolReviewUrl'), t('toolReviewHint'), '/wordpress-com-review/')}
            </div>
          </div>
        </div>
        <aside class="art-side">
          <div class="card">
            <div class="section-title">${t('toolActive')}</div>
            <div class="art-fields">
              <div class="type-choice">
                ${[['official', 'toolOfficialShort'], ['affiliate', 'toolAffiliateShort'], ['review', 'toolReviewShort']].map(([v, k]) =>
                  `<label class="${r.linkType === v ? 'on' : ''}"><input type="radio" name="tool-link-type" value="${v}" ${r.linkType === v ? 'checked' : ''} />${t(k)}</label>`).join('')}
              </div>
              <div class="field-hint">${t('toolActiveHint')}</div>
            </div>
            <div class="form-actions">
              <button class="btn primary" id="tool-apply2">${editOrig ? t('save') : t('add')}</button>
            </div>
          </div>
        </aside>
      </div>`;
    box.querySelector('#tool-back').addEventListener('click', () => { if (dirty && !confirm(t('discardLeave'))) return; dirty = false; editing = null; drawList(); });
    box.querySelectorAll('[data-tf]').forEach((inp) => inp.addEventListener('input', () => {
      r[inp.dataset.tf] = inp.value; dirty = true; setSaveState(t('unsaved'), 'warn');
    }));
    box.querySelectorAll('input[name="tool-link-type"]').forEach((inp) => inp.addEventListener('change', () => {
      r.linkType = inp.value; dirty = true;
      box.querySelectorAll('.type-choice label').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
      setSaveState(t('unsaved'), 'warn');
    }));
    const apply = () => {
      const data = {};
      box.querySelectorAll('[data-tf]').forEach((inp) => {
        const k = inp.dataset.tf;
        data[k] = k === 'categories' ? inp.value.split(',').map((x) => x.trim()).filter(Boolean) : inp.value;
      });
      data.linkType = r.linkType;
      if (!data.slug.trim()) { setSaveState(t('toolSlugRequired', { name: data.name }), 'err'); return; }
      if (!data.name.trim()) { setSaveState(t('toolNameRequired', { slug: data.slug }), 'err'); return; }
      if (rows.some((x, i) => i !== editIndex && x.slug === data.slug)) { setSaveState(t('linkSlugDup', { slug: data.slug }), 'err'); return; }
      const type = data.linkType;
      const active = data[type === 'review' ? 'reviewUrl' : type === 'affiliate' ? 'affiliateUrl' : 'officialUrl'];
      if (!String(active || '').trim()) {
        setSaveState(t('toolLinkEmpty', { type: t(type === 'review' ? 'toolReviewShort' : type === 'affiliate' ? 'toolAffiliateShort' : 'toolOfficialShort') }), 'err');
        return;
      }
      Object.assign(editing, data);
      editing.href = String(active).trim();
      editing.hrefType = type;
      const goto = String(data.affiliateUrl || '').trim().match(/^\/goto\/([^/]+)\/?$/);
      if (goto) editing.affiliateSlug = goto[1];
      else delete editing.affiliateSlug;
      for (const k of ['officialUrl', 'affiliateUrl', 'reviewUrl']) if (!String(editing[k] || '').trim()) delete editing[k];
      if (editIndex >= 0) rows[editIndex] = editing; else rows.push(editing);
      editing = null; markDirty(); drawList();
    };
    box.querySelector('#tool-apply').addEventListener('click', apply);
    box.querySelector('#tool-apply2').addEventListener('click', apply);
  }

  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); }
  async function save() {
    for (const r of rows) {
      if (!r.slug.trim()) { setSaveState(t('toolSlugRequired', { name: r.name || '—' }), 'err'); return; }
      if (!r.name.trim()) { setSaveState(t('toolNameRequired', { slug: r.slug }), 'err'); return; }
    }
    try {
      setSaveState(t('saving'), '');
      const cleaned = rows.map((r) => {
        const c = { ...r };
        for (const k of ['officialUrl', 'affiliateUrl', 'reviewUrl']) if (!String(c[k] || '').trim()) delete c[k];
        return c;
      });
      const res = await api('/api/admin/tools', { method: 'PUT', body: JSON.stringify({ ...rest, tools: cleaned }) });
      dirty = false;
      setSaveState(t('saved') + ' · ' + res.tools, 'ok');
      const btn = box.querySelector('#tool-save'); if (btn) btn.disabled = true;
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  drawList();
}

// ---------------- 页面（src/content/pages/*.md） ----------------

function pageMakeMd(data, body) {
  const order = ['title', 'description', 'seoTitle', 'lead', 'template', 'crumb', 'path', 'component', 'image'];
  const keys = [...order.filter((k) => k in data), ...Object.keys(data).filter((k) => !order.includes(k) && k !== 'draft')];
  const lines = [];
  for (const key of keys) {
    const v = data[key];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
    lines.push(`${key}: ${JSON.stringify(v)}`);
  }
  return `---\n${lines.join('\n')}\n---\n\n${String(body || '').replace(/^\n+/, '').replace(/\s*$/, '')}\n`;
}

async function renderPages(box, data) {
  let pages = data.pages || [];
  const templatePages = Array.isArray(data.templatePages) ? data.templatePages : [];
  let blockPages = Array.isArray(data.blockPages) ? data.blockPages.map((p) => ({ ...p })) : [];
  let query = '';
  let current = null;
  let mode = 'preview';
  const siteBase = currentProjectInfo?.siteUrl || location.origin;
  const frontHref = (path) => {
    try { return new URL(path || '/', siteBase).href; } catch { return path || '/'; }
  };
  const tplTitle = (p) => (lang === 'en' ? (p.titleEn || p.title) : p.title);
  const hit = (text, q) => !q || String(text).toLowerCase().includes(q.toLowerCase());
  /** md 页前台地址：frontmatter.path 可覆盖文件名（与 [slug].astro 的规则一致） */
  const pagePath = (p) => String(p.path || `/${p.slug}/`);

  function drawList() {
    const shown = query ? pages.filter((p) => hit(`${p.slug} ${p.title} ${p.template || ''}`, query)) : pages;
    const tplShown = templatePages.filter((p) => hit(`${p.title} ${p.titleEn || ''} ${p.path}`, query));
    const blockShown = blockPages.filter((p) => hit(`${p.title} ${p.id} ${p.path}`, query));
    const info = paginate('pages', shown);
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="page-search" placeholder="${t('filterTitleSlug')}" value="${esc(query)}" />
        <button class="btn-mini primary" id="page-new">+ ${t('newPage')}</button>
        <span class="count">${shown.length + tplShown.length + blockShown.length} / ${pages.length + templatePages.length + blockPages.length}</span>
      </div>
      <div class="card"><table class="data-table"><thead><tr>
        <th class="col-title">${t('articleTitle')}</th><th>slug</th><th>${t('pageTemplate')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((p) => `<tr data-slug="${esc(p.slug)}">
        <td class="col-title"><a class="row-name" href="${esc(frontHref(pagePath(p)))}" target="_blank" rel="noopener" title="${esc(t('openFrontend'))}">${esc(p.title)}</a><span class="badge">${t('mdPageBadge')}</span>${p.component ? `<span class="badge">${t('componentPage')}</span>` : ''}${p.path ? `<span class="row-sub"><code>${esc(p.path)}</code></span>` : ''}</td>
        <td><code>${esc(p.slug)}</code></td><td>${esc(p.template || '—')}</td>
        <td class="nowrap actions"><button class="btn-mini" data-act="edit">${t('edit')}</button><button class="btn-mini danger" data-act="del">${t('delete')}</button></td>
      </tr>`).join('')}</tbody>
      ${blockShown.length ? `<tbody>${blockShown.map((p) => `<tr data-block="${esc(p.id)}">
        <td class="col-title"><a class="row-name" href="${esc(frontHref(p.path))}" target="_blank" rel="noopener" title="${esc(t('openFrontend'))}">${esc(p.title)}</a><span class="badge">${esc(t('blockPageBadge'))}</span>${p.error ? `<span class="badge">${esc(p.error)}</span>` : ''}</td>
        <td><code>${esc(p.id)}</code></td><td>${esc(p.path || '—')}</td>
        <td class="nowrap actions"><button class="btn-mini" data-block-act="edit" ${p.error ? 'disabled' : ''}>${t('edit')}</button></td>
      </tr>`).join('')}</tbody>` : ''}
      ${tplShown.length ? `<tbody>${tplShown.map((p) => `<tr data-tpl="${esc(p.id)}">
        <td class="col-title"><a class="row-name" href="${esc(frontHref(p.path))}" target="_blank" rel="noopener" title="${esc(t('openFrontend'))}">${esc(tplTitle(p))}</a><span class="badge">${t('tplPageBadge')}</span></td>
        <td><code>${esc(p.path)}</code></td>
        <td>${t('templatePage')}</td>
        <td class="nowrap actions"><button class="btn-mini" data-tpl-act="edit">${t('edit')}</button></td>
      </tr>`).join('')}</tbody>` : ''}
      </table></div>
      ${pagerHtml('pages', info, query ? t('filteredNote', { count: pages.length }) : '')}
      ${templatePages.length ? `<p class="hint">${t('tplPagesHint')}</p>` : ''}`;
    bindPager(box, 'pages', drawList);
    const search = document.getElementById('page-search');
    search.addEventListener('input', () => {
      query = search.value; pageState.pages = 1; const pos = search.selectionStart;
      drawList();
      const s2 = document.getElementById('page-search'); s2.focus(); s2.setSelectionRange(pos, pos);
    });
    document.getElementById('page-new').addEventListener('click', () => openEditor(null));
    box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      const slug = b.closest('tr').dataset.slug;
      if (b.dataset.act === 'edit') return openEditor(slug);
      if (!confirm(`${t('delete')} ${slug}?`)) return;
      try {
        await api('/api/admin/pages', { method: 'DELETE', body: JSON.stringify({ slug }) });
        pages = pages.filter((p) => p.slug !== slug); setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    box.querySelectorAll('[data-tpl-act]').forEach((b) => b.addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      dirty = false;
      openTemplateEditor(b.closest('tr').dataset.tpl);
    }));
    box.querySelectorAll('[data-block-act]').forEach((b) => b.addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      dirty = false;
      openBlockEditor(b.closest('tr').dataset.block);
    }));
  }

  function openBlockEditor(id) {
    const page = blockPages.find((x) => x.id === id);
    if (!page) return;
    const values = JSON.parse(JSON.stringify(page.values || {}));
    const fields = Array.isArray(page.fields) ? page.fields : [];
    const blockOpenRows = new Set();

    function drawFields() {
      const scalar = fields.filter((f) => f.type !== 'list');
      const lists = fields.filter((f) => f.type === 'list');
      const host = box.querySelector('#blockpage-fields');
      host.innerHTML = (scalar.length
        ? `<div class="card art-fields">${scalar.map((f) => fieldHtml(f, values, '', values)).join('')}</div>` : '')
        + lists.map((f) => fieldHtml(f, values, '', values)).join('');
      bindMediaPickers(box);

      // 标量 / 数组字段：按完整路径写回（lines 字段在 fieldHtml 里已标 data-lines）
      host.querySelectorAll('[data-f]').forEach((inp) => {
        const ev = inp.tagName === 'SELECT' ? 'change' : 'input';
        inp.addEventListener(ev, () => {
          let v = inp.value;
          if (inp.dataset.lines === '1') v = v.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
          // 布尔 select：值域只有 true/false 的字段存回布尔，保持前台 truthy 判断正确
          if (inp.tagName === 'SELECT' && (v === 'true' || v === 'false')) {
            const def = findField(fields, inp.dataset.f);
            const optVals = (def?.options || []).map((o) => String(o.value));
            if (optVals.includes('true') && optVals.includes('false')) v = v === 'true';
          }
          pathSet(values, inp.dataset.f, v);
          dirty = true; setSaveState(t('unsaved'), 'warn');
        });
      });
      // 列表增删 / 排序：路径为完整点路径（支持嵌套 list）
      host.querySelectorAll('details.tpl-list-row').forEach((d) => {
        d.addEventListener('toggle', () => {
          if (d.open) blockOpenRows.add(d.dataset.listRow); else blockOpenRows.delete(d.dataset.listRow);
        });
      });
      const stop = (b) => b.addEventListener('click', (e) => e.stopPropagation());
      host.querySelectorAll('[data-list-add]').forEach((b) => b.addEventListener('click', () => {
        const f = findField(fields, b.dataset.listAdd);
        const row = {};
        for (const sub of f?.fields || []) row[sub.key] = sub.type === 'list' ? [] : '';
        const list = Array.isArray(pathGet(values, b.dataset.listAdd)) ? pathGet(values, b.dataset.listAdd) : [];
        list.push(row);
        pathSet(values, b.dataset.listAdd, list);
        blockOpenRows.add(`${b.dataset.listAdd}:${list.length - 1}`);
        dirty = true; setSaveState(t('unsaved'), 'warn'); drawFields();
      }));
      host.querySelectorAll('[data-list-del]').forEach((b) => {
        stop(b);
        b.addEventListener('click', () => {
          if (!confirm(t('tplDeleteRow'))) return;
          const list = pathGet(values, b.dataset.listDel);
          if (!Array.isArray(list)) return;
          const i = Number(b.dataset.i);
          list.splice(i, 1);
          blockOpenRows.delete(`${b.dataset.listDel}:${i}`);
          dirty = true; setSaveState(t('unsaved'), 'warn'); drawFields();
        });
      });
      host.querySelectorAll('[data-list-move]').forEach((b) => {
        stop(b);
        b.addEventListener('click', () => {
          const list = pathGet(values, b.dataset.listMove);
          if (!Array.isArray(list)) return;
          const i = Number(b.dataset.i), j = i + Number(b.dataset.dir);
          if (j < 0 || j >= list.length) return;
          [list[i], list[j]] = [list[j], list[i]];
          dirty = true; setSaveState(t('unsaved'), 'warn'); drawFields();
        });
      });
      host.querySelectorAll('[data-list-toggle]').forEach((b) => b.addEventListener('click', () => {
        const list = pathGet(values, b.dataset.listToggle);
        if (!Array.isArray(list)) return;
        const expand = b.dataset.open === '1';
        list.forEach((_, i) => { if (expand) blockOpenRows.add(`${b.dataset.listToggle}:${i}`); else blockOpenRows.delete(`${b.dataset.listToggle}:${i}`); });
        drawFields();
      }));
    }
    // 按完整点路径找字段定义（fieldHtml 传进来的 path 会带索引，如 sections.0.images）
    function findField(defs, path) {
      const parts = String(path).split('.');
      let cur = defs, found = null;
      for (const p of parts) {
        found = (cur || []).find((x) => x.key === p);
        if (!found) return null;
        cur = (found.type === 'list' || found.type === 'object') ? found.fields : null;
      }
      return found;
    }
    function pathGet(obj, path) {
      return String(path).split('.').reduce((cur, k) => (cur == null ? undefined : cur[k]), obj);
    }
    function pathSet(obj, path, val) {
      const parts = String(path).split('.');
      let cur = obj;
      for (let i = 0; i < parts.length - 1; i++) {
        if (cur[parts[i]] == null) cur[parts[i]] = {};
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = val;
    }
    box.innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="blockpage-back">← ${t('backList')}</button>
        <h2>${esc(page.title)}</h2><span class="badge">${esc(page.path)}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="blockpage-save">${t('save')}</button>
      </div>
      <div class="hint">${esc(t('blockPageHint'))} <code>${esc(page.file)}</code></div>
      <div id="blockpage-fields"></div>`;
    drawFields();
    box.querySelector('#blockpage-back').addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      dirty = false; drawList();
    });
    box.querySelector('#blockpage-save').addEventListener('click', async () => {
      try {
        setSaveState(t('saving'), '');
        await api('/api/admin/pages/block', { method: 'PUT', body: JSON.stringify({ id, values }) });
        const fresh = await api('/api/admin/pages');
        blockPages = (fresh.blockPages || []).map((p) => ({ ...p }));
        dirty = false; setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }

  async function openEditor(slug) {
    let md = '';
    if (slug) {
      try { md = (await api('/api/admin/pages?slug=' + encodeURIComponent(slug))).md; }
      catch (e) { setSaveState(e.message, 'err'); return; }
    } else {
      md = pageMakeMd({ title: '', description: '', template: 'standard', crumb: '', lead: '', path: '', component: '' }, '');
    }
    let parsed;
    try { parsed = artParse(md); }
    catch (e) { setSaveState(e.message, 'err'); return; }
    current = { slug: slug || '', source: slug ? 'repo' : 'none', data: parsed.data, body: parsed.body };
    mode = parsed.body.trim() || parsed.data.component ? 'preview' : 'source';
    drawEditor();
  }

  function drawEditor() {
    const d = current.data;
    const isComponent = Boolean(d.component);
    const fields = [
      ['title', t('articleTitle')], ['slug', t('articleSlug')], ['description', t('description')],
      ['seoTitle', t('seoTitle')], ['lead', t('pageLead')], ['template', t('pageTemplate')], ['crumb', t('pageCrumb')],
      ['path', t('pagePath')], ['component', t('pageComponent')], ['image', t('image')],
    ];
    // 组件页（正文由前台组件渲染）只留页头文案，不再放一个空的 Markdown 编辑器
    const mainKeys = isComponent ? ['title', 'description', 'lead', 'crumb'] : ['title'];
    const mainFields = fields.filter(([key]) => mainKeys.includes(key));
    const sideFields = fields.filter(([key]) => !mainKeys.includes(key));
    const fieldInput = ([key, label], opts = {}) => {
      const value = key === 'slug' ? current.slug : (d[key] || '');
      const control = opts.area
        ? `<textarea rows="2" data-page="${key}">${esc(value)}</textarea>`
        : `<input data-page="${key}" ${key === 'image' ? 'data-media-input' : ''} ${opts.readonly ? 'readonly' : ''} value="${esc(value)}" />`;
      return `<div class="art-field"><label>${esc(label)}</label>${control}</div>`;
    };
    const front = frontHref(pagePath({ slug: current.slug, path: d.path }));
    box.innerHTML = `
      <div class="art-head">
        <button class="btn-mini" id="page-back">← ${t('backList')}</button>
        <button class="btn-mini" id="page-history">${t('history')}</button>
        <span class="badge">${esc(current.slug || t('newPage'))}</span>
        <span class="spacer"></span>
        ${current.slug ? `<a class="btn-mini" href="${esc(front)}" target="_blank" rel="noopener">${t('viewFrontend')} ↗</a>` : ''}
        <button class="btn primary" id="page-save">${t('save')}</button>
      </div>
      <div class="art-grid">
        <div class="art-main">
          ${isComponent ? `<div class="hint">${t('componentPageHint')} <code>${esc(d.component)}</code>${d.component === 'tools-directory' ? ` · <a class="row-link" href="#content-tools">${t('manageTools')}</a>` : ''}</div>` : ''}
          <div class="card art-fields">${mainFields.map((f) => fieldInput(f, { area: ['description', 'lead'].includes(f[0]) })).join('')}</div>
          ${isComponent ? '' : `<div class="art-body-card">
            <div class="art-body-head">
              <div class="art-modes">
                <button class="chip ${mode === 'preview' ? 'active' : ''}" data-mode="preview">${t('preview')}</button>
                <button class="chip ${mode === 'source' ? 'active' : ''}" data-mode="source">${t('source')}</button>
              </div>
            </div>
            <div id="page-body-box"></div>
          </div>`}
        </div>
        <aside class="art-side">
          <div class="card art-fields">${sideFields.map((f) => fieldInput(f, { readonly: f[0] === 'component' && Boolean(current.slug) })).join('')}</div>
        </aside>
      </div>`;
    function drawBody() {
      const el = document.getElementById('page-body-box');
      if (!el) return; // 组件页没有正文编辑器
      if (mode === 'source') el.innerHTML = `<textarea id="page-body" class="art-body-input" rows="22" placeholder="${t('pageBodyPlaceholder')}">${esc(current.body)}</textarea>`;
      else el.innerHTML = `<div class="card art-preview">${current.body.trim() ? renderMarkdown(current.body) : `<div class="empty small">${current.data.component ? t('componentPage') : t('body')}</div>`}</div>`;
      const ta = document.getElementById('page-body');
      if (ta) ta.addEventListener('input', () => { dirty = true; setSaveState(t('unsaved'), 'warn'); });
    }
    drawBody();
    box.querySelectorAll('[data-page]').forEach((inp) => inp.addEventListener('input', () => {
      dirty = true; setSaveState(t('unsaved'), 'warn');
    }));
    bindMediaPickers(box);
    box.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
      if (mode === 'source') current.body = document.getElementById('page-body').value;
      mode = b.dataset.mode;
      box.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('active', x.dataset.mode === mode));
      drawBody();
    }));
    document.getElementById('page-back').addEventListener('click', () => { if (dirty && !confirm(t('discardLeave'))) return; dirty = false; drawList(); });
    document.getElementById('page-history').addEventListener('click', () => {
      const slug = current.slug;
      openHistory({ type: 'pages', slug, currentText: pageMakeMd(current.data, current.body), onRestored: () => openEditor(slug) });
    });
    document.getElementById('page-save').addEventListener('click', async () => {
      const vals = {};
      box.querySelectorAll('[data-page]').forEach((inp) => { vals[inp.dataset.page] = inp.value; });
      const slug = String(vals.slug || '').trim();
      if (!slug) { setSaveState(t('slugRequired'), 'err'); return; }
      const dataOut = { ...current.data };
      for (const [key] of fields) if (key !== 'slug') dataOut[key] = vals[key];
      const bodyEl = document.getElementById('page-body');
      const body = bodyEl ? bodyEl.value : current.body;
      try {
        setSaveState(t('saving'), '');
        const res = await api('/api/admin/pages', { method: 'POST', body: JSON.stringify({ slug, md: pageMakeMd(dataOut, body) }) });
        current.slug = res.slug; current.body = body; dirty = false;
        const idx = pages.findIndex((p) => p.slug === slug);
        const row = { slug, title: dataOut.title || slug, template: dataOut.template || '' };
        if (idx >= 0) pages[idx] = row; else pages.push(row);
        setSaveState(t('pageSaved'), 'ok');
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }

  // ---------------- 模板页（版式在 Astro 模板里，只编辑文案字段） ----------------

  /** 按 schema 渲染一个字段；prefix 用于列表项里的嵌套路径，如 items.3 */
  function fieldHtml(f, values, prefix, root) {
    const doc = root || values;
    const label = lang === 'en' ? (f.labelEn || f.label) : f.label;
    const hint = lang === 'en' ? (f.hintEn || f.hint || '') : (f.hint || '');
    const path = prefix ? `${prefix}.${f.key}` : f.key;
    // values 就是这一层的对象（顶层是 current.values，列表里是单行），值永远从它取
    const value = values?.[f.key];
    if (f.type === 'list') {
      const rows = Array.isArray(values[f.key]) ? values[f.key] : [];
      // 按钮携带完整点路径（含嵌套索引），区块页的字段表单据此读写任意深度的列表
      const rowKey = (i) => `${path}:${i}`;
      const allOpen = rows.length > 0 && rows.every((_, i) => openRows.has(rowKey(i)));
      const head = `<div class="tpl-list-head"><h2>${esc(label)}</h2>
        <span class="tpl-list-count">${rows.length}</span>
        <span class="spacer"></span>
        ${rows.length > 1 ? `<button class="btn-mini" data-list-toggle="${esc(path)}" data-open="${allOpen ? '0' : '1'}">${allOpen ? t('tplCollapseAll') : t('tplExpandAll')}</button>` : ''}
        <button class="btn-mini primary" data-list-add="${esc(path)}">+ ${t('tplListAdd')}</button></div>`;
      const body = rows.length ? rows.map((row, i) => {
        const open = openRows.has(rowKey(i));
        const sub = listRowSub(f, row, doc);
        return `<details class="tpl-list-row" data-list-row="${esc(rowKey(i))}" ${open ? 'open' : ''}>
          <summary class="tpl-list-row-head">
            <span class="tpl-caret" aria-hidden="true"></span>
            <span class="tpl-row-title">${esc(String(row[f.itemLabel || 'title'] || '') || `#${i + 1}`)}</span>
            ${sub ? `<span class="tpl-row-sub">${esc(sub)}</span>` : ''}
            <span class="spacer"></span>
            <button type="button" class="btn-mini" data-list-move="${esc(path)}" data-i="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn-mini" data-list-move="${esc(path)}" data-i="${i}" data-dir="1" ${i === rows.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="btn-mini danger" data-list-del="${esc(path)}" data-i="${i}">${t('delete')}</button>
          </summary>
          <div class="art-fields">${(f.fields || []).map((sub2) => fieldHtml(sub2, row, `${path}.${i}`, doc)).join('')}</div>
        </details>`;
      }).join('') : `<div class="empty small">${t('tplListEmpty')}</div>`;
      return `<div class="card tpl-list">${head}${hint ? `<p class="hint">${esc(hint)}</p>` : ''}${body}</div>`;
    }
    // 长文本字段默认 2 行就够，字段想高一点在 schema 里写 rows；span 让问题/答案这类占满一行
    const rowCount = Number(f.rows) > 0 ? Number(f.rows) : 2;
    const spanAttr = f.span === 'full' ? ' style="grid-column:1 / -1"'
      : Number(f.span) > 1 ? ` style="grid-column:span ${Number(f.span)}"` : '';
    let control;
    if (f.type === 'textarea') {
      const raw = String(value ?? '');
      // 答案这类值外层包着一层 <p>（前台按 HTML 渲染），编辑时剥掉壳，保存时原样补回
      const shown = f.unwrapP ? raw.replace(P_WRAP_RE, '$1') : raw;
      const wrapped = f.unwrapP && shown !== raw ? ' data-wrap-p="1"' : '';
      control = `<textarea rows="${rowCount}" data-f="${esc(path)}"${wrapped}>${esc(shown)}</textarea>`;
    }
    else if (f.type === 'lines') {
      // 字符串数组：一行一条，保存时按行拆回数组（空行丢弃）
      const lines = Array.isArray(value) ? value.map((x) => String(x ?? '')) : [];
      control = `<textarea rows="${rowCount}" data-f="${esc(path)}" data-lines="1">${esc(lines.join('\n'))}</textarea>`;
    }
    else if (f.type === 'select') {
      const src = f.optionsFrom ? (doc[f.optionsFrom] || []) : [];
      const opts = Array.isArray(f.options) && f.options.length
        ? f.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))
        : src.map((o) => ({ value: String(o.id ?? o.value ?? ''), label: String(o.title ?? o.label ?? o.id ?? '') }));
      const cur = String(value ?? '');
      control = `<select data-f="${esc(path)}">${opts.length ? '' : `<option value="">${t('tplSelectEmpty')}</option>`}${opts.map((o) => `<option value="${esc(String(o.value))}" ${String(o.value) === cur ? 'selected' : ''}>${esc(o.label || String(o.value))}</option>`).join('')}</select>`;
    } else if (f.type === 'object') {
      // 内联对象：展开成一组子字段，路径为 key.subkey
      control = `<div class="art-fields">${(f.fields || []).map((sub) => fieldHtml(sub, value || {}, path, doc)).join('')}</div>`;
    } else if (f.media) control = `<div class="image-row"><input data-f="${esc(path)}" data-media-input value="${esc(String(value ?? ''))}" /></div>`;
    else control = `<input data-f="${esc(path)}" value="${esc(String(value ?? ''))}" />`;
    return `<div class="art-field"${spanAttr}><label>${esc(label)}</label>${control}${hint ? `<div class="field-hint">${esc(hint)}</div>` : ''}</div>`;
  }

  /** 折叠行的副标题：列表项里若有 select（如 FAQ 的所属分组），把所选值翻成中文标签 */
  function listRowSub(f, row, doc) {
    const sel = (f.fields || []).find((x) => x.type === 'select' && x.optionsFrom);
    if (!sel) return '';
    const cur = String(row?.[sel.key] ?? '');
    if (!cur) return '';
    const hitRow = (doc[sel.optionsFrom] || []).find((o) => String(o.id ?? o.value ?? '') === cur);
    return hitRow ? String(hitRow.title ?? hitRow.label ?? cur) : cur;
  }

  function pathSet(obj, path, val) {
    const parts = String(path).split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) cur = cur?.[parts[i]];
    if (cur) cur[parts[parts.length - 1]] = val;
  }

  /** 折叠状态：key 形如 builderCards:0 / items:3（列表字段名 + 行号） */
  const openRows = new Set();
  function removeOpenRow(key, i) {
    openRows.delete(`${key}:${i}`);
    for (const k of [...openRows]) {
      const [k0, i0] = k.split(':');
      const idx = Number(i0);
      if (k0 === key && idx > i) { openRows.delete(k); openRows.add(`${k0}:${idx - 1}`); }
    }
  }
  function swapOpenRows(key, i, j) {
    const a = openRows.has(`${key}:${i}`);
    const b = openRows.has(`${key}:${j}`);
    if (b) openRows.add(`${key}:${i}`); else openRows.delete(`${key}:${i}`);
    if (a) openRows.add(`${key}:${j}`); else openRows.delete(`${key}:${j}`);
  }

  async function openTemplateEditor(id) {
    const meta = templatePages.find((p) => p.id === id);
    if (!meta) return;
    let payload;
    try { payload = await api('/api/admin/pages?template=' + encodeURIComponent(id)); }
    catch (e) { setSaveState(e.message, 'err'); return; }
    current = { kind: 'template', id, meta, values: payload.values || {} };
    openRows.clear();
    drawTemplateEditor();
  }

  function drawTemplateEditor() {
    const { meta, values } = current;
    box.innerHTML = `
      <div class="art-head">
        <button class="btn-mini" id="tpl-back">← ${t('backList')}</button>
        <span class="badge">${t('tplPageBadge')}</span>
        <span class="badge">${esc(meta.path || '/')}</span>
        <span class="spacer"></span>
        <a class="btn-mini" href="${esc(frontHref(meta.path || '/'))}" target="_blank" rel="noopener">${t('viewFrontend')} ↗</a>
        <button class="btn primary" id="tpl-save">${t('save')}</button>
      </div>
      <div class="hint">${t('tplEditorHint')}<span class="source">${t('target')}: <code>data/systemPages.json · ${esc(meta.id)}</code></span></div>
      <div id="tpl-fields"></div>`;
    drawTemplateFields();
    document.getElementById('tpl-back').addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      dirty = false; drawList();
    });
    document.getElementById('tpl-save').addEventListener('click', async () => {
      try {
        setSaveState(t('saving'), '');
        await api('/api/admin/pages/template', { method: 'PUT', body: JSON.stringify({ id: current.id, values: current.values }) });
        dirty = false; setSaveState(t('tplSaved'), 'ok');
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }

  function drawTemplateFields() {
    const { meta, values } = current;
    const host = document.getElementById('tpl-fields');
    const scalarFields = (meta.fields || []).filter((f) => f.type !== 'list');
    const listFields = (meta.fields || []).filter((f) => f.type === 'list');
    host.innerHTML = (scalarFields.length
      ? `<div class="card art-fields">${scalarFields.map((f) => fieldHtml(f, values, '', values)).join('')}</div>` : '')
      + listFields.map((f) => fieldHtml(f, values, '', values)).join('');
    bindMediaPickers(host);
    host.querySelectorAll('[data-f]').forEach((inp) => {
      const ev = inp.tagName === 'SELECT' ? 'change' : 'input';
      inp.addEventListener(ev, () => {
        let v = inp.value;
        // 字符串数组字段：按行拆回数组，空行丢弃
        if (inp.dataset.lines === '1') v = v.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
        // 剥过 <p> 壳的字段：用户没自己写段落标签时，保存前把壳补回去，前台结构不变
        if (inp.dataset.wrapP === '1' && v.trim() && !/<p[\s>]/i.test(v)) v = `<p>${v}</p>`;
        pathSet(current.values, inp.dataset.f, v);
        dirty = true; setSaveState(t('unsaved'), 'warn');
      });
    });
    // 折叠状态记在 openRows 里，重渲染（增删/排序）后还能保持
    host.querySelectorAll('details.tpl-list-row').forEach((d) => {
      d.addEventListener('toggle', () => {
        if (d.open) openRows.add(d.dataset.listRow); else openRows.delete(d.dataset.listRow);
      });
    });
    // 折叠行里的按钮不能顺带把这一行展开
    const stop = (b) => b.addEventListener('click', (e) => e.stopPropagation());
    host.querySelectorAll('[data-list-add]').forEach((b) => b.addEventListener('click', () => {
      const f = (meta.fields || []).find((x) => x.key === b.dataset.listAdd);
      const row = {};
      for (const sub of f?.fields || []) {
        // 下拉默认选中第一个选项（如新问答默认落到第一个分组），省一次点击
        const first = sub.type === 'select' && sub.optionsFrom ? (current.values[sub.optionsFrom] || [])[0] : null;
        row[sub.key] = first ? String(first.id ?? first.value ?? '') : '';
      }
      const list = Array.isArray(current.values[f.key]) ? current.values[f.key] : [];
      list.push(row);
      current.values[f.key] = list;
      openRows.add(`${f.key}:${list.length - 1}`); // 新增的那条自动展开，直接可编辑
      dirty = true; setSaveState(t('unsaved'), 'warn');
      drawTemplateFields();
    }));
    host.querySelectorAll('[data-list-del]').forEach((b) => {
      stop(b);
      b.addEventListener('click', () => {
        const key = b.dataset.listDel;
        if (!confirm(t('tplDeleteRow'))) return;
        const i = Number(b.dataset.i);
        current.values[key].splice(i, 1);
        removeOpenRow(key, i);
        dirty = true; setSaveState(t('unsaved'), 'warn');
        drawTemplateFields();
      });
    });
    host.querySelectorAll('[data-list-move]').forEach((b) => {
      stop(b);
      b.addEventListener('click', () => {
        const key = b.dataset.listMove;
        const rows = current.values[key];
        const i = Number(b.dataset.i);
        const j = i + Number(b.dataset.dir);
        if (!rows || j < 0 || j >= rows.length) return;
        [rows[i], rows[j]] = [rows[j], rows[i]];
        swapOpenRows(key, i, j);
        dirty = true; setSaveState(t('unsaved'), 'warn');
        drawTemplateFields();
      });
    });
    host.querySelectorAll('[data-list-toggle]').forEach((b) => b.addEventListener('click', () => {
      const key = b.dataset.listToggle;
      const rows = Array.isArray(current.values[key]) ? current.values[key] : [];
      const expand = b.dataset.open === '1';
      rows.forEach((_, i) => { if (expand) openRows.add(`${key}:${i}`); else openRows.delete(`${key}:${i}`); });
      drawTemplateFields();
    }));
  }

  drawList();
}

// ---------------- 站点信息（site.ts · SITE） ----------------

async function renderSite(box, item, data) {
  const values = { ...data.values };
  let managerNames = [];
  try { managerNames = (await api('/api/admin/authors')).names || []; } catch { /* 没有用户表也能编辑 */ }
  function draw() {
    box.innerHTML = `
      <div class="card"><div class="art-fields">
        ${(item.fields || []).map((f) => {
          const label = pick(f, 'labelEn', 'label');
          if (f.type === 'textarea') return `<div class="art-field"><label>${esc(label)}</label><textarea data-site="${esc(f.key)}" rows="${Number(f.rows) || 4}">${esc(values[f.key] || '')}</textarea>${f.hint ? `<div class="field-hint">${esc(f.hint)}</div>` : ''}</div>`;
          if (f.type === 'user') {
            const cur = String(values[f.key] || '').trim();
            const opts = [...new Set([...managerNames, ...(cur ? [cur] : [])])];
            return `<div class="art-field"><label>${esc(label)}</label><select data-site="${esc(f.key)}">${opts.map((n) => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`;
          }
          return `<div class="art-field"><label>${esc(label)}</label><input data-site="${esc(f.key)}" ${/^(logo|favicon|image)$/i.test(f.key) ? 'data-media-input' : ''} value="${esc(values[f.key] || '')}" /></div>`;
        }).join('')}
      </div></div>
      <div class="toolbar" style="margin-top:14px"><button class="btn primary" id="site-save">${t('save')}</button></div>`;
    box.querySelectorAll('[data-site]').forEach((inp) => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => {
      values[inp.dataset.site] = inp.value;
      dirty = true; setSaveState(t('unsaved'), 'warn');
    }));
    bindMediaPickers(box);
    document.getElementById('site-save').addEventListener('click', async () => {
      try {
        setSaveState(t('saving'), '');
        await api('/api/admin/site', { method: 'PUT', body: JSON.stringify({ values }) });
        dirty = false; setSaveState(t('siteSaved'), 'ok');
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }
  draw();
}

// ---------------- 外观 → 样式（8 个语义色 + 字体） ----------------

function renderStyle(box, item, data) {
  const values = { ...(data.values || {}), colors: { ...((data.values || {}).colors || {}) } };
  const fields = item.fields || [];
  const colorFields = fields.filter((f) => f.type === 'color');
  const fontFields = fields.filter((f) => ['fontBody', 'fontHeading'].includes(f.key));
  const googleField = fields.find((f) => f.type === 'googleFont');
  const presets = item.googleFonts || [];
  const fallbacks = {
    primary: '#4f46e5', background: '#f7f8fa', text: '#1a1d21', textSecondary: '#8b919b',
    heading: '#1a1d21', link: '#4f46e5', onPrimary: '#ffffff', border: '#e8eaee',
  };
  const label = (f) => pick(f, 'labelEn', 'label');
  const hint = (f) => pick(f, 'hintEn', 'hint');

  function googleFamily(value) {
    return String(value || '').split(':')[0].replace(/\+/g, ' ').trim();
  }
  function applyGoogleLink(value) {
    let link = document.getElementById('intence-google-font');
    if (!value) { link?.remove(); return; }
    if (!link) {
      link = document.createElement('link');
      link.id = 'intence-google-font';
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    link.href = `https://fonts.googleapis.com/css2?family=${value}&display=swap`;
  }
  function changed() {
    // 预览按「前台样式 + 后台样式覆盖」叠起来看，跟保存后的实际效果一致
    applyThemeVars(mergeTheme(values, currentProjectInfo?.adminUi?.style || null));
    dirty = true; setSaveState(t('unsaved'), 'warn');
  }

  function draw() {
    box.innerHTML = `
      <div class="card"><div class="art-fields">
        <div class="section-title">${lang === 'en' ? 'Colors' : '颜色'}</div>
        ${colorFields.map((f) => {
          const v = values.colors[f.key] || '';
          return `<div class="art-field" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <label style="min-width:132px">${esc(label(f))}</label>
            <input type="color" data-theme-color="${esc(f.key)}" value="${esc(v || fallbacks[f.key] || '#4f46e5')}" style="width:44px;height:30px;padding:0;border:1px solid var(--border);border-radius:6px;background:transparent;cursor:pointer" />
            <input type="text" data-theme-hex="${esc(f.key)}" value="${esc(v)}" placeholder="${lang === 'en' ? 'Default' : '留空 = 默认'}" style="width:150px" />
            ${hint(f) ? `<span class="field-hint" style="flex-basis:100%">${esc(hint(f))}</span>` : ''}
          </div>`;
        }).join('')}
      </div></div>
      <div class="card" style="margin-top:14px"><div class="art-fields">
        <div class="section-title">${lang === 'en' ? 'Fonts' : '字体'}</div>
        ${googleField ? `<div class="art-field"><label>${esc(label(googleField))}</label>
          <select data-theme-google>
            ${presets.map((p) => `<option value="${esc(p.value || '')}" ${p.value === values.googleFont ? 'selected' : ''}>${esc(p.label || p.value || '')}</option>`).join('')}
          </select>
          ${hint(googleField) ? `<div class="field-hint">${esc(hint(googleField))}</div>` : ''}
        </div>` : ''}
        ${fontFields.map((f) => `<div class="art-field"><label>${esc(label(f))}</label>
          <input type="text" data-theme-font="${esc(f.key)}" value="${esc(values[f.key] || '')}" placeholder="${lang === 'en' ? 'Default' : '留空 = 默认'}" />
          ${hint(f) ? `<div class="field-hint">${esc(hint(f))}</div>` : ''}
        </div>`).join('')}
      </div></div>
      <div class="toolbar" style="margin-top:14px">
        <button class="btn primary" id="theme-save">${t('save')}</button>
        <button class="btn-mini" id="theme-reset" style="margin-left:8px">${lang === 'en' ? 'Reset to default' : '恢复默认'}</button>
      </div>`;

    box.querySelectorAll('[data-theme-color]').forEach((inp) => inp.addEventListener('input', () => {
      values.colors[inp.dataset.themeColor] = inp.value;
      const hex = box.querySelector(`[data-theme-hex="${inp.dataset.themeColor}"]`);
      if (hex) hex.value = inp.value;
      changed();
    }));
    box.querySelectorAll('[data-theme-hex]').forEach((inp) => inp.addEventListener('input', () => {
      const v = inp.value.trim();
      const key = inp.dataset.themeHex;
      values.colors[key] = /^(#[0-9a-fA-F]{3,8}|[A-Za-z]{3,20}|(?:rgb|rgba|hsl|hsla|oklch|oklab)\([^;{}]+\))$/.test(v) ? v : '';
      const picker = box.querySelector(`[data-theme-color="${key}"]`);
      if (picker && /^#[0-9a-fA-F]{6}$/.test(values.colors[key])) picker.value = values.colors[key];
      changed();
    }));
    box.querySelectorAll('[data-theme-font]').forEach((inp) => inp.addEventListener('input', () => {
      values[inp.dataset.themeFont] = inp.value;
      changed();
    }));
    box.querySelector('[data-theme-google]')?.addEventListener('change', (e) => {
      const v = e.target.value;
      values.googleFont = v;
      if (v) {
        const family = googleFamily(v);
        values.fontBody = family;
        values.fontHeading = family;
        for (const inp of box.querySelectorAll('[data-theme-font]')) inp.value = values[inp.dataset.themeFont] || '';
      }
      applyGoogleLink(v);
      changed();
    });
    document.getElementById('theme-reset').addEventListener('click', () => {
      for (const key of Object.keys(values.colors)) values.colors[key] = '';
      for (const key of ['fontBody', 'fontHeading', 'googleFont']) values[key] = '';
      applyGoogleLink('');
      draw(); changed();
    });
    document.getElementById('theme-save').addEventListener('click', async () => {
      try {
        setSaveState(t('saving'), '');
        const saved = await api('/api/admin/theme', { method: 'PUT', body: JSON.stringify({ values }) });
        Object.assign(values, saved.values || values);
        values.colors = { ...((saved.values || values).colors || {}) };
        if (currentProjectInfo) currentProjectInfo.theme = values;
        applyThemeVars(mergeTheme(values, currentProjectInfo?.adminUi?.style || null));
        dirty = false; setSaveState(t('siteSaved'), 'ok');
      } catch (e) { setSaveState(e.message, 'err'); }
    });
    applyThemeVars(mergeTheme(values, currentProjectInfo?.adminUi?.style || null));
    applyGoogleLink(values.googleFont || '');
  }
  draw();
}

// ---------------- 后台设置（<dataDir>/admin-ui.json） ----------------
/**
 * 后台自己的设置，三块：
 * - 语言：后台界面语言（zh / en），跟前台语言无关；顶栏只显示当前值
 * - 登录页：模式（center / split）、登录页 logo、split 右侧图
 * - 样式：后台自己的配色与字体，留空沿用「外观 → 样式」那套前台配色
 * 写文件由服务端做（按项目一套），保存后登录页、顶栏、后台界面一起变。
 */
const ADMIN_LANGS = [['zh', '中文'], ['en', 'English']];
const ADMIN_STYLE_FIELDS = [
  { key: 'primary', label: '主色 / 强调色', labelEn: 'Primary', type: 'color' },
  { key: 'background', label: '页面背景色', labelEn: 'Background', type: 'color' },
  { key: 'text', label: '正文颜色', labelEn: 'Body text', type: 'color' },
  { key: 'textSecondary', label: '次要文字颜色', labelEn: 'Secondary text', type: 'color' },
  { key: 'heading', label: '标题颜色', labelEn: 'Heading', type: 'color' },
  { key: 'link', label: '链接颜色', labelEn: 'Link', type: 'color' },
  { key: 'onPrimary', label: '按钮文字颜色', labelEn: 'On primary', type: 'color' },
  { key: 'border', label: '边框 / 分隔线颜色', labelEn: 'Border', type: 'color' },
  { key: 'fontBody', label: '正文字体', labelEn: 'Body font', type: 'font' },
  { key: 'fontHeading', label: '标题字体', labelEn: 'Heading font', type: 'font' },
];
const ADMIN_GOOGLE_FONTS = [
  { value: '', label: '不使用 Google 字体' },
  { value: 'Noto+Sans+SC:wght@400;500;600;700', label: 'Noto Sans SC（中文）' },
  { value: 'Noto+Serif+SC:wght@400;600;700', label: 'Noto Serif SC（中文衬线）' },
  { value: 'Inter:wght@400;500;600;700', label: 'Inter' },
  { value: 'Roboto:wght@400;500;700', label: 'Roboto' },
  { value: 'Mona+Sans:wght@400;500;600;700', label: 'Mona Sans' },
  { value: 'Figtree:wght@400;500;600;700', label: 'Figtree' },
  { value: 'Urbanist:wght@400;500;600;700', label: 'Urbanist' },
  { value: 'JetBrains+Mono:wght@400;500;600', label: 'JetBrains Mono' },
];
const ADMIN_COLOR_FALLBACK = {
  primary: '#4f46e5', background: '#f7f8fa', text: '#1a1d21', textSecondary: '#8b919b',
  heading: '#1a1d21', link: '#4f46e5', onPrimary: '#ffffff', border: '#e8eaee',
};

/** Google 字体在线加载（后台专用 id，跟「外观 → 样式」那条互不覆盖） */
function applyGoogleFontLink(value) {
  let link = document.getElementById('intence-admin-google-font');
  if (!value) { link?.remove(); return; }
  if (!link) {
    link = document.createElement('link');
    link.id = 'intence-admin-google-font';
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  link.href = `https://fonts.googleapis.com/css2?family=${value}&display=swap`;
}

// ---------------- 邮件设置（SMTP）：像 WordPress 的 SMTP 插件那样简单 ----------------
async function renderSmtp(box, item, data) {
  const cfg = {
    enabled: false, host: '', port: 587, encryption: 'starttls',
    user: '', pass: '', from: '', fromName: '', hasPassword: false,
    ...(data.config || {}),
  };
  const encOpts = [
    ['starttls', 'smtpStarttls'], ['ssl', 'smtpSsl'], ['none', 'smtpNone'],
  ];
  function draw(msg) {
    box.innerHTML = `
      <div class="hint">${esc(t('smtpHint'))}</div>
      ${msg ? `<div class="hint ${msg.ok ? 'ok' : 'err'}">${esc(msg.text)}</div>` : ''}
      <div class="card"><div class="art-fields">
        <div class="section-title">${esc(t('smtpSection'))}</div>
        <div class="art-field"><label class="check-line"><input type="checkbox" id="sm-enabled" ${cfg.enabled ? 'checked' : ''} /> ${esc(t('smtpEnabled'))}</label>
          <div class="field-hint">${esc(t('smtpEnabledHint'))}</div></div>
        <div class="art-field row-2">
          <div><label>${esc(t('smtpHost'))}</label><input id="sm-host" value="${esc(cfg.host)}" placeholder="smtp.example.com" /></div>
          <div><label>${esc(t('smtpPort'))}</label><input id="sm-port" type="number" min="1" max="65535" value="${esc(String(cfg.port))}" /></div>
        </div>
        <div class="art-field"><label>${esc(t('smtpEncryption'))}</label>
          <div class="mode-picker">${encOpts.map(([key, label]) => `<button type="button" class="mode-card ${cfg.encryption === key ? 'active' : ''}" data-enc="${key}"><span class="mode-card-name">${esc(t(label))}</span></button>`).join('')}</div>
          <div class="field-hint">${esc(t('smtpEncryptionHint'))}</div></div>
        <div class="art-field"><label>${esc(t('smtpUser'))}</label><input id="sm-user" value="${esc(cfg.user)}" placeholder="name@example.com" /></div>
        <div class="art-field"><label>${esc(t('smtpPass'))}</label><input id="sm-pass" type="password" value="" placeholder="${cfg.hasPassword ? esc(t('smtpPassKeep')) : esc(t('smtpPassPlaceholder'))}" autocomplete="new-password" />
          <div class="field-hint">${esc(t('smtpPassHint'))}${cfg.hasPassword ? ` <button type="button" class="link-btn" id="sm-clear-pass">${esc(t('smtpPassClear'))}</button>` : ''}</div></div>
      </div></div>
      <div class="card" style="margin-top:14px"><div class="art-fields">
        <div class="section-title">${esc(t('smtpFromSection'))}</div>
        <div class="art-field"><label>${esc(t('smtpFrom'))}</label><input id="sm-from" type="email" value="${esc(cfg.from)}" placeholder="name@example.com" />
          <div class="field-hint">${esc(t('smtpFromHint'))}</div></div>
        <div class="art-field"><label>${esc(t('smtpFromName'))}</label><input id="sm-fromname" value="${esc(cfg.fromName)}" placeholder="${esc(session.siteName || 'Intence')}" /></div>
      </div></div>
      <div class="form-actions" style="margin-top:14px">
        <button class="btn primary" id="sm-save">${esc(t('save'))}</button>
        <button class="btn" id="sm-test">${esc(t('smtpTest'))}</button>
        <input id="sm-test-to" type="email" placeholder="${esc(t('smtpTestTo'))}" style="width:220px" />
      </div>`;

    box.querySelectorAll('[data-enc]').forEach((b) => b.addEventListener('click', () => {
      cfg.encryption = b.dataset.enc;
      box.querySelectorAll('[data-enc]').forEach((x) => x.classList.toggle('active', x === b));
    }));
    const clearPass = box.querySelector('#sm-clear-pass');
    if (clearPass) clearPass.addEventListener('click', () => {
      cfg.pass = '__CLEAR__'; cfg.hasPassword = false;
      const inp = box.querySelector('#sm-pass');
      inp.value = ''; inp.placeholder = t('smtpPassPlaceholder');
      clearPass.remove();
    });
    const collect = () => ({
      enabled: box.querySelector('#sm-enabled').checked,
      host: box.querySelector('#sm-host').value.trim(),
      port: Number(box.querySelector('#sm-port').value) || 587,
      encryption: cfg.encryption,
      user: box.querySelector('#sm-user').value.trim(),
      pass: box.querySelector('#sm-pass').value,
      from: box.querySelector('#sm-from').value.trim(),
      fromName: box.querySelector('#sm-fromname').value.trim(),
    });
    box.querySelector('#sm-save').addEventListener('click', async () => {
      Object.assign(cfg, collect());
      const currentPass = box.querySelector('#sm-pass').value;
      const payload = { ...cfg };
      // 没输入新密码就不要把掩码当明文发；清空标记要保留
      if (!currentPass && cfg.hasPassword) delete payload.pass;
      try {
        const r = await api('/api/admin/smtp', { method: 'PUT', body: JSON.stringify({ config: payload }) });
        cfg.hasPassword = r.config?.hasPassword || false;
        if (currentPass) cfg.pass = '';
        if (cfg.pass === '__CLEAR__') cfg.pass = '';
        setSaveState(t('saved'), 'ok');
        draw({ ok: true, text: t('smtpSaved') });
      } catch (e) { setSaveState(e.message, 'err'); }
    });
    box.querySelector('#sm-test').addEventListener('click', async () => {
      const to = box.querySelector('#sm-test-to').value.trim();
      const btn = box.querySelector('#sm-test');
      btn.disabled = true; btn.textContent = t('smtpSending');
      try {
        const r = await api('/api/admin/smtp/test', { method: 'POST', body: JSON.stringify({ to }) });
        draw({ ok: true, text: t('smtpTestOk', { to: r.to }) });
      } catch (e) { draw({ ok: false, text: e.message }); }
    });
  }
  draw();
}

async function renderAdminSettings(box, item, data) {
  const values = {
    lang: data.lang || (lang === 'en' ? 'en' : 'zh'),
    login: { mode: 'center', logo: '', image: '', ...(data.login || {}) },
    style: { colors: { ...((data.style || {}).colors || {}) }, fontBody: '', fontHeading: '', googleFont: '', ...(data.style || {}) },
  };
  values.style.colors = { ...((data.style || {}).colors || {}) };
  const file = data.file || '';
  const modes = [
    ['center', 'loginModeCenter', 'loginModeCenterHint'],
    ['split', 'loginModeSplit', 'loginModeSplitHint'],
  ];
  const fields = item.styleFields || ADMIN_STYLE_FIELDS;
  const colorFields = fields.filter((f) => (f.type || 'color') === 'color');
  const fontFields = fields.filter((f) => f.type === 'font' || ['fontBody', 'fontHeading'].includes(f.key));
  const presets = item.googleFonts || ADMIN_GOOGLE_FONTS;
  function touch() { dirty = true; setSaveState(t('unsaved'), 'warn'); }

  // 内置标记直接从页面里已有的那份 SVG 复制，不再多写一份图形
  function builtinMark() {
    const node = document.getElementById('brand-mark');
    if (!node) return '';
    const clone = node.cloneNode(true);
    clone.removeAttribute('hidden');
    clone.removeAttribute('id');
    return clone.outerHTML;
  }
  function thumb(url, alt) {
    return url
      ? `<img class="login-ui-thumb" src="${esc(url)}" alt="${esc(alt)}" onerror="this.hidden=true" />`
      : `<span class="login-ui-thumb">${builtinMark()}</span>`;
  }
  /** 后台样式实时预览：前台样式打底，后台自己的覆盖上去（留空项不覆盖） */
  function previewStyle() {
    applyThemeVars(mergeTheme(currentProjectInfo?.theme || null, values.style));
    applyGoogleFontLink(values.style.googleFont || '');
  }

  function draw() {
    box.innerHTML = `
      <div class="hint">${esc(t('adminSettingsHint', { file }))}</div>
      <div class="card"><div class="art-fields">
        <div class="section-title">${esc(t('adminLangSection'))}</div>
        <div class="art-field">
          <div class="mode-picker">
            ${ADMIN_LANGS.map(([key, label]) => `<button type="button" class="mode-card ${values.lang === key ? 'active' : ''}" data-adm-lang="${key}">
              <span class="mode-card-name">${esc(label)}</span></button>`).join('')}
          </div>
          <div class="field-hint">${esc(t('adminLangHint'))}</div>
        </div>
      </div></div>

      <div class="card" style="margin-top:14px"><div class="art-fields">
        <div class="section-title">${esc(t('adminLoginSection'))}</div>
        <div class="art-field">
          <div class="mode-picker">
            ${modes.map(([key, label, hint]) => `<button type="button" class="mode-card ${values.login.mode === key ? 'active' : ''}" data-mode="${key}">
              <span class="mode-card-name">${esc(t(label))}</span>
              <span class="mode-card-hint">${esc(t(hint))}</span></button>`).join('')}
          </div>
        </div>
        <div class="art-field"><label>${esc(t('loginLogo'))}</label>
          <div class="image-row">
            <input id="ui-logo" value="${esc(values.login.logo)}" placeholder="${esc(t('loginLogoPlaceholder'))}" />
            <button type="button" class="btn-mini" data-pick="logo">${t('mediaPick')}</button>
            <button type="button" class="btn-mini" data-clear="logo">${t('loginUiClear')}</button>
          </div>
          <div class="field-hint">${esc(t('loginLogoHint'))}</div>
          <div class="login-ui-preview">${thumb(values.login.logo, 'logo')}</div>
        </div>
        <div class="art-field"><label>${esc(t('loginImage'))}</label>
          <div class="image-row">
            <input id="ui-image" value="${esc(values.login.image)}" placeholder="${esc(t('loginImagePlaceholder'))}" />
            <button type="button" class="btn-mini" data-pick="image">${t('mediaPick')}</button>
            <button type="button" class="btn-mini" data-clear="image">${t('loginUiClear')}</button>
          </div>
          <div class="field-hint">${esc(t('loginImageHint'))}</div>
          <div class="login-ui-preview">${values.login.image
            ? `<img class="login-ui-thumb wide" src="${esc(values.login.image)}" alt="" onerror="this.hidden=true" />`
            : `<span class="login-ui-thumb wide builtin">${esc(t('loginImageNone'))}</span>`}</div>
        </div>
      </div></div>

      <div class="card" style="margin-top:14px"><div class="art-fields">
        <div class="section-title">${esc(t('adminStyleSection'))}</div>
        <div class="field-hint" style="margin:0 0 6px">${esc(t('adminStyleHint'))}</div>
        ${colorFields.map((f) => {
          const v = values.style.colors[f.key] || '';
          return `<div class="art-field" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <label style="min-width:132px">${esc(pick(f, 'labelEn', 'label'))}</label>
            <input type="color" data-adm-color="${esc(f.key)}" value="${esc(v || ADMIN_COLOR_FALLBACK[f.key] || '#4f46e5')}" style="width:44px;height:30px;padding:0;border:1px solid var(--border);border-radius:6px;background:transparent;cursor:pointer" />
            <input type="text" data-adm-hex="${esc(f.key)}" value="${esc(v)}" placeholder="${lang === 'en' ? 'Inherit' : '留空 = 沿用前台'}" style="width:150px" />
          </div>`;
        }).join('')}
        <div class="art-field"><label>${esc(t('adminGoogleFont'))}</label>
          <select data-adm-google>
            ${presets.map((p) => `<option value="${esc(p.value || '')}" ${p.value === values.style.googleFont ? 'selected' : ''}>${esc(p.label || p.value || '')}</option>`).join('')}
          </select>
        </div>
        ${fontFields.map((f) => `<div class="art-field"><label>${esc(pick(f, 'labelEn', 'label'))}</label>
          <input type="text" data-adm-font="${esc(f.key)}" value="${esc(values.style[f.key] || '')}" placeholder="${lang === 'en' ? 'Inherit' : '留空 = 沿用前台'}" />
        </div>`).join('')}
      </div></div>

      <div class="toolbar" style="margin-top:14px">
        <button class="btn primary" id="adm-save">${t('save')}</button>
        <button class="btn-mini" id="adm-style-reset" style="margin-left:8px">${lang === 'en' ? 'Reset style' : '恢复默认样式'}</button>
      </div>`;

    box.querySelectorAll('[data-adm-lang]').forEach((b) => b.addEventListener('click', () => {
      values.lang = b.dataset.admLang;
      box.querySelectorAll('[data-adm-lang]').forEach((x) => x.classList.toggle('active', x === b));
      touch();
    }));
    const logoInput = box.querySelector('#ui-logo');
    const imageInput = box.querySelector('#ui-image');
    logoInput.addEventListener('input', () => { values.login.logo = logoInput.value.trim(); touch(); });
    imageInput.addEventListener('input', () => { values.login.image = imageInput.value.trim(); touch(); });
    box.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
      values.login.mode = b.dataset.mode;
      box.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('active', x.dataset.mode === values.login.mode));
      touch();
    }));
    box.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      const key = b.dataset.pick;
      openMediaPicker((url) => {
        values.login[key] = url;
        (key === 'logo' ? logoInput : imageInput).value = url;
        touch();
        draw();
      }, { upload: true });
    }));
    box.querySelectorAll('[data-clear]').forEach((b) => b.addEventListener('click', () => {
      const key = b.dataset.clear;
      values.login[key] = '';
      (key === 'logo' ? logoInput : imageInput).value = '';
      touch();
      draw();
    }));
    box.querySelectorAll('[data-adm-color]').forEach((inp) => inp.addEventListener('input', () => {
      values.style.colors[inp.dataset.admColor] = inp.value;
      const hex = box.querySelector(`[data-adm-hex="${inp.dataset.admColor}"]`);
      if (hex) hex.value = inp.value;
      previewStyle();
      touch();
    }));
    box.querySelectorAll('[data-adm-hex]').forEach((inp) => inp.addEventListener('input', () => {
      const key = inp.dataset.admHex;
      const v = inp.value.trim();
      values.style.colors[key] = /^(#[0-9a-fA-F]{3,8}|[A-Za-z]{3,20}|(?:rgb|rgba|hsl|hsla|oklch|oklab)\([^;{}]+\))$/.test(v) ? v : '';
      const picker = box.querySelector(`[data-adm-color="${key}"]`);
      if (picker && /^#[0-9a-fA-F]{6}$/.test(values.style.colors[key])) picker.value = values.style.colors[key];
      previewStyle();
      touch();
    }));
    box.querySelectorAll('[data-adm-font]').forEach((inp) => inp.addEventListener('input', () => {
      values.style[inp.dataset.admFont] = inp.value;
      previewStyle();
      touch();
    }));
    box.querySelector('[data-adm-google]')?.addEventListener('change', (e) => {
      const v = e.target.value;
      values.style.googleFont = v;
      if (v) {
        const family = String(v).split(':')[0].replace(/\+/g, ' ').trim();
        values.style.fontBody = family;
        values.style.fontHeading = family;
        for (const inp of box.querySelectorAll('[data-adm-font]')) inp.value = values.style[inp.dataset.admFont] || '';
      }
      previewStyle();
      touch();
    });
    box.querySelector('#adm-style-reset').addEventListener('click', () => {
      for (const key of Object.keys(values.style.colors)) values.style.colors[key] = '';
      values.style.fontBody = '';
      values.style.fontHeading = '';
      values.style.googleFont = '';
      applyGoogleFontLink('');
      previewStyle();
      draw();
      touch();
    });
    box.querySelector('#adm-save').addEventListener('click', async () => {
      try {
        setSaveState(t('saving'), '');
        const saved = await api('/api/admin/admin-ui', { method: 'PUT', body: JSON.stringify({ values }) });
        // 服务端回传的是清洗过的值：以它为准，避免非法颜色留在界面上
        values.login = { ...values.login, ...(saved.login || {}) };
        values.style = { ...values.style, ...(saved.style || {}) };
        values.style.colors = { ...((saved.style || {}).colors || {}) };
        const nextLang = saved.lang || 'zh';
        values.lang = nextLang;
        if (currentProjectInfo) {
          currentProjectInfo.adminUi = { lang: nextLang, style: values.style };
          applyBrand(currentProjectInfo.brand || null);
        }
        dirty = false;
        if (nextLang !== (lang === 'en' ? 'en' : 'zh')) {
          // 语言变了要整页重画；面板会在新语言下重新渲染
          setLang(nextLang);
        } else {
          applyStaticI18n();
          draw();
          setSaveState(t('saved'), 'ok');
        }
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }
  draw();
}

// ---------------- 页头（site.ts · NAV） ----------------

async function renderHeader(box, data) {
  let seq = 0;
  const toRows = (nodes, parentId = null, out = []) => {
    for (const n of nodes) {
      const row = { _id: ++seq, _parentId: parentId, label: n.label || '', href: n.href || '', hot: Boolean(n.hot) };
      out.push(row);
      toRows(n.children || [], row._id, out);
    }
    return out;
  };
  let rows = toRows(data.nav || []);
  const find = (id) => rows.find((r) => r._id === id);
  function chainOf(row) {
    const chain = [];
    let cur = row, guard = 0;
    while (cur && guard++ < 100) { chain.unshift(cur); cur = find(cur._parentId); }
    return chain;
  }
  function descendants(row) {
    const out = [];
    let changed = true;
    while (changed) {
      changed = false;
      for (const r of rows) {
        if (out.includes(r) || r === row) continue;
        if (r._parentId === row._id || out.some((x) => x._id === r._parentId)) { out.push(r); changed = true; }
      }
    }
    return out;
  }
  function buildTree() {
    const nodes = new Map(rows.map((r) => [r._id, { label: r.label.trim(), href: r.href.trim(), hot: Boolean(r.hot), children: [] }]));
    const root = [];
    for (const r of rows) {
      const node = nodes.get(r._id);
      const p = r._parentId ? nodes.get(r._parentId) : null;
      if (p) p.children.push(node); else root.push(node);
    }
    const prune = (list) => list.map((n) => { if (n.children.length) n.children = prune(n.children); else delete n.children; return n; });
    return prune(root);
  }
  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); const b = document.getElementById('header-save'); if (b) b.disabled = false; }
  function draw() {
    box.innerHTML = `
      <div class="toolbar">
        <button class="btn-mini primary" id="header-add">+ ${t('headerAdd')}</button>
        <button class="btn primary" id="header-save" disabled>${t('saveAll')}</button>
        <span class="count">${rows.length}</span>
      </div>
      <div class="hint">${t('headerSaved')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('headerLabel')}</th><th>${t('headerHref')}</th><th>${t('headerHot')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${rows.map((r) => {
        const chain = chainOf(r);
        const sibs = rows.filter((x) => x._parentId === r._parentId);
        const sibAt = sibs.indexOf(r);
        return `<tr data-id="${r._id}">
          <td><div style="padding-left:${(chain.length - 1) * 20}px">${chain.length > 1 ? '<span class="sub">└ </span>' : ''}
            <span class="row-name" style="display:inline">${esc(r.label || '—')}</span></div></td>
          <td class="sub">${esc(r.href)}</td>
          <td>${r.hot ? '<span class="badge">HOT</span>' : '—'}</td>
          <td class="nowrap actions">
            <button class="btn-mini" data-act="edit">${t('edit')}</button>
            <button class="btn-mini" data-act="up" ${sibAt <= 0 ? 'disabled' : ''}>↑</button><button class="btn-mini" data-act="down" ${sibAt >= sibs.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="btn-mini" data-act="child">${t('catChildShort')}</button>
            <button class="btn-mini danger" data-act="del">${t('delete')}</button>
          </td></tr>`;
      }).join('')}</tbody></table></div>`;
    document.getElementById('header-add').addEventListener('click', () => {
      const row = { _id: ++seq, _parentId: null, label: '', href: '', hot: false };
      rows.push(row); markDirty(); drawHeaderEditor(row);
    });
    document.getElementById('header-save').addEventListener('click', save);
    box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      const row = find(Number(b.closest('tr').dataset.id));
      const act = b.dataset.act;
      if (act === 'edit') return drawHeaderEditor(row);
      if (act === 'del') {
        if (!confirm(t('catDeleteConfirm'))) return;
        const gone = new Set([row._id, ...descendants(row).map((x) => x._id)]);
        rows = rows.filter((r) => !gone.has(r._id));
      } else if (act === 'child') {
        const child = { _id: ++seq, _parentId: row._id, label: '', href: '', hot: false };
        rows.push(child); markDirty(); drawHeaderEditor(child); return;
      } else {
        const sibs = rows.filter((r) => r._parentId === row._parentId);
        const target = sibs[sibs.indexOf(row) + (act === 'up' ? -1 : 1)];
        if (!target) return;
        const mine = [row, ...descendants(row)], theirs = [target, ...descendants(target)];
        const positions = [...mine, ...theirs].map((x) => rows.indexOf(x)).sort((a, c) => a - c);
        const ordered = act === 'up' ? [...theirs, ...mine] : [...mine, ...theirs];
        positions.forEach((pos, i) => { rows[pos] = ordered[i]; });
      }
      markDirty(); draw();
    }));
  }
  function drawHeaderEditor(row) {
    const options = rows.filter((c) => c !== row && !descendants(row).includes(c)).map((c) =>
      `<option value="${c._id}" ${c._id === row._parentId ? 'selected' : ''}>${esc(chainOf(c).map((x) => x.label || '—').join(' › '))}</option>`).join('');
    box.innerHTML = `
      <div class="detail-head"><button class="btn-mini" id="nav-back">← ${t('backList')}</button>
        <h2>${esc(row.label || t('headerAdd'))}</h2>
        <span class="badge">${esc(t('headerHref'))}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="nav-done">${t('save')}</button></div>
      <div class="card art-fields">
        <div class="art-field"><label>${t('headerLabel')}</label><input data-hf="label" value="${esc(row.label)}" /></div>
        <div class="art-field"><label>${t('headerHref')}</label><input data-hf="href" value="${esc(row.href)}" />
          <div class="field-hint">${t('headerSaved')}</div></div>
        <div class="art-field"><label>${t('catParent')}</label>
          <select data-hf="parent"><option value="" ${!row._parentId ? 'selected' : ''}>${t('catTopLevel')}</option>${options}</select></div>
        <div class="art-checks"><label><input type="checkbox" data-hf="hot" ${row.hot ? 'checked' : ''} /> ${t('headerHot')}</label></div>
      </div>`;
    box.querySelector('#nav-back').addEventListener('click', draw);
    box.querySelector('#nav-done').addEventListener('click', async () => { await save(); draw(); });
    box.querySelectorAll('[data-hf]').forEach((inp) => inp.addEventListener(inp.type === 'checkbox' || inp.tagName === 'SELECT' ? 'change' : 'input', () => {
      const f = inp.dataset.hf;
      if (f === 'parent') row._parentId = inp.value ? Number(inp.value) : null;
      else if (f === 'hot') row.hot = inp.checked;
      else row[f] = inp.value;
      markDirty();
    }));
  }
  async function save() {
    for (const r of rows) {
      if (!r.label.trim() || !r.href.trim()) { setSaveState(t('headerLabel') + ' / ' + t('headerHref'), 'err'); return; }
    }
    try {
      setSaveState(t('saving'), '');
      await api('/api/admin/nav', { method: 'PUT', body: JSON.stringify({ nav: buildTree() }) });
      dirty = false; setSaveState(t('headerSaved'), 'ok');
      const btn = document.getElementById('header-save'); if (btn) btn.disabled = true;
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  draw();
}

// ---------------- 页脚（site.ts · FOOTER_COLUMNS / SOCIALS） ----------------

async function renderFooter(box, data) {
  const linksToText = (links) => (links || []).map((l) => `${l.label} | ${l.href}`).join('\n');
  const textToLinks = (text) => String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const i = line.indexOf('|');
    return i < 0 ? { label: line.trim(), href: '' } : { label: line.slice(0, i).trim(), href: line.slice(i + 1).trim() };
  });
  const socialsToText = (list) => (list || []).map((s) => `${s.label} | ${s.href} | ${s.icon || ''} | ${s.size || 22} | ${s.type || 'img'}`).join('\n');
  const textToSocials = (text) => String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const p = line.split('|').map((x) => x.trim());
    return { label: p[0] || '', href: p[1] || '', icon: p[2] || undefined, size: Number(p[3]) || 22, type: p[4] === 'rss' ? 'rss' : 'img' };
  });
  let columns = (data.columns || []).map((c) => ({
    title: c.title || '',
    links: (c.links || []).map((l) => ({ label: l.label || '', href: l.href || '' })),
  }));
  let socials = (data.socials || []).map((s) => ({
    label: s.label || '', href: s.href || '', icon: s.icon || '', size: Number(s.size) || 22, type: s.type || 'img',
  }));
  let editing = null; // { kind: 'column'|'social', i }
  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); const b = document.getElementById('foot-save'); if (b) b.disabled = false; }
  function draw() {
    box.innerHTML = `
      <div class="toolbar"><button class="btn-mini primary" id="foot-add">+ ${t('footAdd')}</button>
        <button class="btn-mini" id="foot-social-add">+ ${t('footSocialAdd')}</button>
        <button class="btn primary" id="foot-save" ${dirty ? '' : 'disabled'}>${t('saveAll')}</button></div>
      <div class="card">
        <div class="section-title">${t('footColumns')}</div>
        ${columns.map((c, i) => `<div class="toolbar" style="margin:0;padding:11px 18px;border-bottom:1px solid var(--border-soft)">
          <span class="row-name">${esc(c.title || '—')}</span>
          <span class="sub">${t('footLinkCount', { count: c.links.length })}</span>
          <span class="spacer" style="flex:1"></span>
          <button class="btn-mini" data-col-edit="${i}">${t('edit')}</button>
          <button class="btn-mini danger" data-del-col="${i}">${t('delete')}</button>
        </div>`).join('') || `<div class="table-empty">${t('blockEmpty')}</div>`}
      </div>
      <div class="card" style="margin-top:14px">
        <div class="section-title">${t('footSocials')}</div>
        ${socials.map((s, i) => `<div class="toolbar" style="margin:0;padding:11px 18px;border-bottom:1px solid var(--border-soft)">
          <span class="row-name">${esc(s.label || '—')}</span><span class="sub">${esc(s.href)}</span>
          <span class="spacer" style="flex:1"></span>
          <button class="btn-mini" data-social-edit="${i}">${t('edit')}</button>
          <button class="btn-mini danger" data-social-del="${i}">${t('delete')}</button>
        </div>`).join('') || `<div class="table-empty">${t('blockEmpty')}</div>`}
      </div>`;
    box.querySelector('#foot-add').addEventListener('click', () => {
      columns.push({ title: '', links: [] }); markDirty(); drawColEditor(columns.length - 1);
    });
    box.querySelector('#foot-social-add').addEventListener('click', () => {
      socials.push({ label: '', href: '', icon: '', size: 22, type: 'img' }); markDirty(); drawSocialEditor(socials.length - 1);
    });
    box.querySelector('#foot-save').addEventListener('click', save);
    box.querySelectorAll('[data-col-edit]').forEach((b) => b.addEventListener('click', () => drawColEditor(Number(b.dataset.colEdit))));
    box.querySelectorAll('[data-del-col]').forEach((b) => b.addEventListener('click', () => { columns.splice(Number(b.dataset.delCol), 1); markDirty(); draw(); }));
    box.querySelectorAll('[data-social-edit]').forEach((b) => b.addEventListener('click', () => drawSocialEditor(Number(b.dataset.socialEdit))));
    box.querySelectorAll('[data-social-del]').forEach((b) => b.addEventListener('click', () => { socials.splice(Number(b.dataset.socialDel), 1); markDirty(); draw(); }));
  }
  function drawColEditor(i) {
    const c = columns[i];
    box.innerHTML = `
      <div class="detail-head"><button class="btn-mini" id="foot-back">← ${t('backList')}</button>
        <h2>${esc(c.title || t('footColumnTitle'))}</h2>
        <span class="spacer"></span><button class="btn primary" id="foot-done">${t('save')}</button></div>
      <div class="card art-fields"><div class="art-field"><label>${t('footColumnTitle')}</label><input id="foot-title" value="${esc(c.title)}" /></div></div>
      <div class="card">
        <div class="section-title">${t('footLinks')}<button class="btn-mini" id="foot-link-add">+ ${t('add')}</button></div>
        ${c.links.map((l, n) => `<div class="link-edit-row">
          <div class="art-field"><label>${t('headerLabel')}</label><input data-link-label="${n}" value="${esc(l.label)}" /></div>
          <div class="art-field"><label>${t('headerHref')}</label><input data-link-href="${n}" value="${esc(l.href)}" /></div>
          <button class="btn-mini danger" data-link-del="${n}">${t('delete')}</button></div>`).join('') || `<div class="table-empty">${t('blockEmpty')}</div>`}
      </div>`;
    box.querySelector('#foot-back').addEventListener('click', draw);
    box.querySelector('#foot-done').addEventListener('click', async () => { await save(); draw(); });
    box.querySelector('#foot-title').addEventListener('input', (e) => { c.title = e.target.value; markDirty(); });
    box.querySelector('#foot-link-add').addEventListener('click', () => { c.links.push({ label: '', href: '' }); markDirty(); drawColEditor(i); });
    box.querySelectorAll('[data-link-label]').forEach((inp) => inp.addEventListener('input', () => { c.links[Number(inp.dataset.linkLabel)].label = inp.value; markDirty(); }));
    box.querySelectorAll('[data-link-href]').forEach((inp) => inp.addEventListener('input', () => { c.links[Number(inp.dataset.linkHref)].href = inp.value; markDirty(); }));
    box.querySelectorAll('[data-link-del]').forEach((b) => b.addEventListener('click', () => { c.links.splice(Number(b.dataset.linkDel), 1); markDirty(); drawColEditor(i); }));
  }
  function drawSocialEditor(i) {
    const s = socials[i];
    box.innerHTML = `
      <div class="detail-head"><button class="btn-mini" id="foot-back">← ${t('backList')}</button>
        <h2>${esc(s.label || t('footSocialAdd'))}</h2>
        <span class="spacer"></span><button class="btn primary" id="foot-done">${t('save')}</button></div>
      <div class="card art-fields">
        <div class="art-field"><label>${t('headerLabel')}</label><input data-sf="label" value="${esc(s.label)}" /></div>
        <div class="art-field"><label>${t('headerHref')}</label><input data-sf="href" value="${esc(s.href)}" /></div>
        <div class="art-field"><label>${t('toolIcon')}</label><input data-sf="icon" value="${esc(s.icon)}" /></div>
        <div class="art-field"><label>Size</label><input data-sf="size" type="number" value="${esc(s.size)}" /></div>
        <div class="art-field"><label>Type</label><select data-sf="type"><option value="img" ${s.type !== 'rss' ? 'selected' : ''}>img</option><option value="rss" ${s.type === 'rss' ? 'selected' : ''}>rss</option></select></div>
      </div>`;
    box.querySelector('#foot-back').addEventListener('click', draw);
    box.querySelector('#foot-done').addEventListener('click', async () => { await save(); draw(); });
    box.querySelectorAll('[data-sf]').forEach((inp) => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => {
      s[inp.dataset.sf] = inp.dataset.sf === 'size' ? Number(inp.value) || 22 : inp.value; markDirty();
    }));
  }
  async function save() {
    try {
      setSaveState(t('saving'), '');
      await api('/api/admin/footer', { method: 'PUT', body: JSON.stringify({
        columns: columns.map((c) => ({ title: c.title.trim(), links: c.links.map((l) => ({ label: l.label.trim(), href: l.href.trim() })) })),
        socials: socials.map((s) => ({ label: s.label.trim(), href: s.href.trim(), icon: s.icon || undefined, size: Number(s.size) || 22, type: s.type === 'rss' ? 'rss' : 'img' })),
      }) });
      dirty = false; setSaveState(t('footSaved'), 'ok');
      const btn = box.querySelector('#foot-save'); if (btn) btn.disabled = true;
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  draw();
}

// ---------------- 区块管理器（promos.ts，区块定义来自清单） ----------------

async function renderBlocks(box, data) {
  let blocks = (data.blocks || []).map((b) => ({ ...b, value: JSON.parse(JSON.stringify(b.value)) }));
  let tab = blocks[0]?.slug;
  function current() { return blocks.find((b) => b.slug === tab); }
  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); const b = document.getElementById('block-save'); if (b) b.disabled = false; }
  function draw() {
    box.innerHTML = `
      <div class="toolbar">
        ${blocks.map((b) => `<button class="chip ${b.slug === tab ? 'active' : ''}" data-tab="${esc(b.slug)}">${esc(pick(b, 'nameEn', 'name'))}</button>`).join('')}
        <button class="btn primary" id="block-save" disabled>${t('saveAll')}</button>
      </div>
      <div class="hint">${t('blocksScopeHint')} ${t('blockSaved')} · <code>${esc(current()?.file || '')}</code></div>
      <div id="block-body"></div>`;
    box.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      tab = b.dataset.tab; dirty = false; draw();
    }));
    document.getElementById('block-save').addEventListener('click', save);
    const block = current();
    if (!block) return;
    const body = document.getElementById('block-body');
    if (block.kind === 'list') {
      const rows = Array.isArray(block.value) ? block.value : [];
      const labelOf = (r) => String(r.title || r.name || r.label || r.text || r.linkText || r.image || r.link || r.slug || '—').slice(0, 50);
      body.innerHTML = `
        <div class="toolbar"><button class="btn-mini primary" id="block-add">+ ${t('blockAdd')}</button><span class="count">${rows.length}</span></div>
        ${rows.length ? `<div class="card">${rows.map((r, i) => `
          <div class="toolbar" style="margin:0;padding:10px 18px;border-bottom:1px solid var(--border-soft)">
            <span class="row-name">${esc(labelOf(r))}</span>
            <span class="spacer" style="flex:1"></span>
            <button class="btn-mini" data-edit="${i}">${t('edit')}</button>
            <button class="btn-mini" data-up="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button class="btn-mini" data-down="${i}" ${i === rows.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="btn-mini danger" data-del="${i}">${t('delete')}</button>
          </div>`).join('')}</div>` : `<div class="card"><div class="empty small">${t('blockEmpty')}</div></div>`}`;
      document.getElementById('block-add').addEventListener('click', () => {
        const row = {}; for (const f of block.fields) row[f.key] = f.type === 'checkbox' ? false : f.type === 'number' ? 0 : '';
        block.value.push(row); markDirty(); drawBlockItem(block, block.value.length - 1);
      });
      body.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => drawBlockItem(block, Number(b.dataset.edit))));
      body.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { block.value.splice(Number(b.dataset.del), 1); markDirty(); draw(); }));
      body.querySelectorAll('[data-up],[data-down]').forEach((b) => b.addEventListener('click', () => {
        const i = Number(b.dataset.up ?? b.dataset.down);
        const j = b.dataset.up !== undefined ? i - 1 : i + 1;
        [block.value[i], block.value[j]] = [block.value[j], block.value[i]];
        markDirty(); draw();
      }));
    } else {
      body.innerHTML = `<div class="card"><div class="art-fields">${block.fields.map((f) => {
        const label = esc(pick(f, 'labelEn', 'label'));
        const v = block.value[f.key];
        if (f.type === 'checkbox') return `<div class="art-field"><label><input type="checkbox" data-f="${esc(f.key)}" ${v ? 'checked' : ''} /> ${label}</label></div>`;
        if (f.type === 'textarea') return `<div class="art-field"><label>${label}</label><textarea data-f="${esc(f.key)}" rows="3">${esc(v ?? '')}</textarea></div>`;
        return `<div class="art-field"><label>${label}</label><input data-f="${esc(f.key)}" type="${f.type === 'number' ? 'number' : 'text'}" value="${esc(v ?? '')}" /></div>`;
      }).join('')}</div></div>`;
      body.querySelectorAll('[data-f]').forEach((inp) => inp.addEventListener(inp.type === 'checkbox' ? 'change' : 'input', () => {
        block.value[inp.dataset.f] = inp.type === 'checkbox' ? inp.checked : (inp.type === 'number' ? Number(inp.value) || 0 : inp.value);
        markDirty();
      }));
    }
  }
  function drawBlockItem(block, i) {
    const row = block.value[i];
    box.innerHTML = `
      <div class="detail-head"><button class="btn-mini" id="bi-back">← ${t('backList')}</button>
        <h2>${esc(pick(block, 'nameEn', 'name'))}</h2>
        <span class="spacer"></span>
        <button class="btn primary" id="bi-save">${t('save')}</button></div>
      <div class="card art-fields">${block.fields.map((f) => {
        const label = esc(pick(f, 'labelEn', 'label'));
        if (f.type === 'checkbox') return `<div class="art-field"><label><input data-bf="${esc(f.key)}" type="checkbox" ${row[f.key] ? 'checked' : ''} /> ${label}</label></div>`;
        if (f.type === 'textarea' || String(row[f.key] ?? '').length > 60)
          return `<div class="art-field"><label>${label}</label><textarea data-bf="${esc(f.key)}" rows="3">${esc(row[f.key] ?? '')}</textarea></div>`;
        return `<div class="art-field"><label>${label}</label><input data-bf="${esc(f.key)}" type="${f.type === 'number' ? 'number' : 'text'}" value="${esc(row[f.key] ?? '')}" /></div>`;
      }).join('')}</div>`;
    box.querySelector('#bi-back').addEventListener('click', draw);
    box.querySelector('#bi-save').addEventListener('click', async () => { await save(); draw(); });
    box.querySelectorAll('[data-bf]').forEach((inp) => inp.addEventListener(inp.type === 'checkbox' ? 'change' : 'input', () => {
      row[inp.dataset.bf] = inp.type === 'checkbox' ? inp.checked : (inp.type === 'number' ? Number(inp.value) || 0 : inp.value);
      markDirty();
    }));
  }
  async function save() {
    const block = current();
    if (!block) return;
    try {
      setSaveState(t('saving'), '');
      await api('/api/admin/blocks', { method: 'PUT', body: JSON.stringify({ slug: block.slug, value: block.value }) });
      dirty = false; setSaveState(t('blockSaved'), 'ok');
      const btn = document.getElementById('block-save'); if (btn) btn.disabled = true;
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  draw();
}

// ---------------- 分类（一个菜单，类目树 + 标签两个 tab） ----------------

async function renderTaxonomy(box, data, item, taxApi = '/api/admin/taxonomy') {
  // 「分类」菜单只管文章分类（taxonomy.json#categories）；联盟的类目/标签复用同一套树形编辑器，
  // 通过 taxApi 带 ?scope=affiliate 读写产品分类 + 标签，界面与操作完全一致。
  const showTabs = (item?.tabs || []).map((x) => x.slug);
  let seq = 0;
  const blank = (parentId = null) => ({ _id: ++seq, _parentId: parentId, slug: '', name: '', description: '', legacyPath: '', aliases: [], legacyAliases: [] });
  const toRows = (nodes, parentId = null, out = []) => {
    for (const n of nodes) {
      const row = { ...n, _id: ++seq, _parentId: parentId, aliases: n.aliases || [], legacyAliases: n.legacyAliases || [] };
      out.push(row);
      toRows(n.children || [], row._id, out);
    }
    return out;
  };
  let rows = toRows(data.tree || []);
  let tags = (data.tags || []).map((x) => ({ ...x }));
  let tab = 'categories';
  let query = '';
  let catEdit = null;  // { mode: 'new'|'edit', row, backup }
  let tagEdit = null;

  const catCounts = {};
  const tagCounts = {};
  try {
    const arts = await api('/api/admin/articles');
    for (const a of (arts.articles || [])) {
      if (a.category) catCounts[a.category] = (catCounts[a.category] || 0) + 1;
      for (const name of (a.tags || [])) tagCounts[name] = (tagCounts[name] || 0) + 1;
    }
  } catch { /* 没配文章数据源时只显示 0 */ }

  const find = (id) => rows.find((r) => r._id === id);
  function chainOf(row) {
    const chain = [];
    let cur = row, guard = 0;
    while (cur && guard++ < 100) { chain.unshift(cur); cur = find(cur._parentId); }
    return chain;
  }
  function descendants(row) {
    const out = [];
    let changed = true;
    while (changed) {
      changed = false;
      for (const r of rows) {
        if (out.includes(r) || r === row) continue;
        if (r._parentId === row._id || out.some((x) => x._id === r._parentId)) { out.push(r); changed = true; }
      }
    }
    return out;
  }
  function buildTree() {
    const nodes = new Map(rows.map((r) => [r._id, {
      slug: String(r.slug || '').trim(), name: String(r.name || '').trim(),
      description: String(r.description || '').trim() || undefined,
      legacyPath: String(r.legacyPath || '').trim() || undefined,
      legacyAliases: r.legacyAliases?.length ? r.legacyAliases : undefined,
      aliases: r.aliases?.length ? r.aliases : undefined,
      children: [],
    }]));
    const root = [];
    for (const r of rows) {
      const node = nodes.get(r._id);
      const parent = r._parentId ? nodes.get(r._parentId) : null;
      if (parent) parent.children.push(node); else root.push(node);
    }
    const prune = (list) => list.map((n) => {
      if (n.children.length) n.children = prune(n.children); else delete n.children;
      for (const k of Object.keys(n)) if (n[k] === undefined) delete n[k];
      return n;
    });
    return prune(root);
  }

  /** 写回 taxonomy；成功返回 true。列表里的排序 / 删除 / 详情保存都走这里 */
  async function persist() {
    for (const r of rows) {
      if (!String(r.slug || '').trim()) { setSaveState(t('slugRequired') + ' · ' + (r.name || '—'), 'err'); return false; }
      if (!String(r.name || '').trim()) { setSaveState(t('catName') + ' · ' + r.slug, 'err'); return false; }
    }
    for (const tag of tags) {
      if (!String(tag.name || '').trim() || !String(tag.slug || '').trim()) { setSaveState(t('tagName') + ' / ' + t('tagSlug'), 'err'); return false; }
    }
    try {
      setSaveState(t('saving'), '');
      const res = await api(taxApi, { method: 'PUT', body: JSON.stringify({ tree: buildTree(), tags }) });
      const fresh = await api(taxApi);
      seq = 0; rows = toRows(fresh.tree); tags = fresh.tags.map((x) => ({ ...x }));
      dirty = false;
      setSaveState(t('catSaved') + ' · ' + res.categories + ' / ' + res.tags, 'ok');
      return true;
    } catch (e) { setSaveState(e.message, 'err'); return false; }
  }

  function draw() {
    const allTabs = [['categories', 'catTree'], ['tags', 'catTags']];
    const tabs = showTabs.length ? allTabs.filter(([v]) => showTabs.includes(v)) : allTabs;
    if (!tabs.some(([v]) => v === tab)) tab = tabs[0][0];
    box.innerHTML = `
      <div class="toolbar">
        ${tabs.map(([v, k]) => `<button class="chip ${tab === v ? 'active' : ''}" data-tab="${v}">${t(k)}</button>`).join('')}
        <span class="count" id="tax-count"></span>
      </div>
      <div id="tax-body"></div>`;
    box.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      tab = b.dataset.tab; dirty = false; catEdit = null; tagEdit = null; draw();
    }));
    if (tab === 'categories') drawCategories(); else drawTags();
  }

  function drawCategories() {
    if (catEdit) return drawCatEditor();
    const shown = query ? rows.filter((r) => {
      const chain = chainOf(r).map((x) => x.name || x.slug || '').join(' ').toLowerCase();
      return (chain + ' ' + (r.slug || '')).includes(query.toLowerCase());
    }) : rows;
    const info = paginate('tax-cat', shown);
    document.getElementById('tax-count').textContent = `${shown.length} / ${rows.length}`;
    document.getElementById('tax-body').innerHTML = `
      <div class="toolbar">
        <button class="btn-mini primary" id="cat-add">+ ${t('catAdd')}</button>
        <input class="search" id="cat-search" placeholder="${t('search')}" value="${esc(query)}" style="margin-left:auto" />
      </div>
      <div class="hint">${t('catSaved')} · ${t('slugTip')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('catName')}</th><th>${t('catSlug')}</th><th>${t('catArticles')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => {
        const chain = chainOf(r);
        const depth = chain.length - 1;
        const sibs = rows.filter((x) => x._parentId === r._parentId);
        const sibAt = sibs.indexOf(r);
        return `<tr data-id="${r._id}">
          <td><span class="cat-indent" style="padding-left:${depth * 18}px"></span>${depth > 0 ? '<span class="muted-dash">— </span>' : ''}<span class="row-name" style="display:inline">${esc(r.name || '—')}</span></td>
          <td><code>${esc(r.slug)}</code></td>
          <td>${catCounts[r.name] || 0}</td>
          <td class="nowrap"><button class="btn-mini" data-act="edit">${t('edit')}</button>
            <button class="btn-mini" data-act="child">${t('catChildShort')}</button>
            <button class="btn-mini" data-act="up" ${sibAt <= 0 ? 'disabled' : ''}>↑</button>
            <button class="btn-mini" data-act="down" ${sibAt >= sibs.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="btn-mini danger" data-act="del">${t('delete')}</button></td>
        </tr>`;
      }).join('') || `<tr><td colspan="4"><div class="table-empty">${t('catAddForm')}</div></td></tr>`}</tbody></table></div>
      ${pagerHtml('tax-cat', info, query ? t('filteredNote', { count: rows.length }) : '')}`;
    bindPager(box, 'tax-cat', drawCategories);
    const search = document.getElementById('cat-search');
    search.addEventListener('input', () => {
      query = search.value; pageState['tax-cat'] = 1;
      const pos = search.selectionStart;
      drawCategories();
      const s2 = document.getElementById('cat-search');
      s2.focus(); s2.setSelectionRange(pos, pos);
    });
    document.getElementById('cat-add').addEventListener('click', () => {
      catEdit = { mode: 'new', row: blank() }; drawCatEditor();
    });
    box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      const row = find(Number(b.closest('tr').dataset.id));
      const act = b.dataset.act;
      if (act === 'edit') { catEdit = { mode: 'edit', row, backup: { ...row } }; drawCatEditor(); return; }
      if (act === 'child') { catEdit = { mode: 'new', row: blank(row._id) }; drawCatEditor(); return; }
      if (act === 'del') {
        if (!confirm(t('catDeleteConfirm'))) return;
        const backup = rows.slice();
        const gone = new Set([row._id, ...descendants(row).map((x) => x._id)]);
        rows = rows.filter((r) => !gone.has(r._id));
        const ok = await persist();
        if (!ok) rows = backup;
        drawCategories();
        return;
      }
      const sibs = rows.filter((r) => r._parentId === row._parentId);
      const target = sibs[sibs.indexOf(row) + (act === 'up' ? -1 : 1)];
      if (!target) return;
      const mine = [row, ...descendants(row)];
      const theirs = [target, ...descendants(target)];
      const positions = [...mine, ...theirs].map((x) => rows.indexOf(x)).sort((a, c) => a - c);
      const ordered = act === 'up' ? [...theirs, ...mine] : [...mine, ...theirs];
      const backup = rows.slice();
      positions.forEach((pos, i) => { rows[pos] = ordered[i]; });
      const ok = await persist();
      if (!ok) rows = backup;
      drawCategories();
    }));
  }

  function drawCatEditor() {
    const f = catEdit;
    const r = f.row;
    const parentOptions = rows.filter((c) => c !== r && !descendants(r).includes(c)).map((c) => {
      const label = chainOf(c).map((x) => x.name || x.slug || '—').join(' › ');
      return `<option value="${c._id}" ${c._id === r._parentId ? 'selected' : ''}>${esc(label)}</option>`;
    }).join('');
    document.getElementById('tax-body').innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="cat-back">← ${t('backList')}</button>
        <h2>${f.mode === 'new' ? t('catAddForm') : t('catEditForm')}</h2>
        <span class="badge">${esc(r.slug || '')}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="cat-save">${t('save')}</button>
      </div>
      <div class="card">
        <div class="art-fields form-grid">
          <div class="art-field"><label>${t('catName')}</label><input data-caf="name" value="${esc(r.name)}" /></div>
          <div class="art-field"><label>${t('catSlug')}</label><input data-caf="slug" value="${esc(r.slug)}" /><div class="field-hint">${t('slugTip')}</div></div>
          <div class="art-field"><label>${t('catParent')}</label>
            <select data-caf="parent"><option value="" ${!r._parentId ? 'selected' : ''}>${t('catTopLevel')}</option>${parentOptions}</select></div>
          <div class="art-field full"><label>${t('catDesc')}</label><textarea data-caf="description" rows="3">${esc(r.description || '')}</textarea></div>
        </div>
        <div class="art-fields" style="padding-top:0">
          <details class="wp-advanced"><summary>${t('catAdvanced')}</summary>
            <div class="art-field"><label>${t('catLegacy')}</label><input data-caf="legacyPath" value="${esc(r.legacyPath || '')}" /></div>
            <div class="art-field"><label>${t('catAliases')}</label><input data-caf="aliases" value="${esc((r.aliases || []).join(', '))}" /></div>
            <div class="art-field"><label>${t('catLegacyAliases')}</label><input data-caf="legacyAliases" value="${esc((r.legacyAliases || []).join(', '))}" /></div>
          </details>
        </div>
      </div>`;
    document.getElementById('cat-back').addEventListener('click', () => {
      if (f.mode === 'edit') Object.assign(f.row, f.backup);
      catEdit = null; dirty = false; drawCategories();
    });
    document.querySelectorAll('[data-caf]').forEach((inp) => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => {
      const k = inp.dataset.caf;
      if (k === 'parent') r._parentId = inp.value ? Number(inp.value) : null;
      else if (k === 'aliases' || k === 'legacyAliases') r[k] = inp.value.split(',').map((x) => x.trim()).filter(Boolean);
      else r[k] = inp.value;
      dirty = true; setSaveState(t('unsaved'), 'warn');
    }));
    document.getElementById('cat-save').addEventListener('click', async () => {
      if (!String(r.name || '').trim()) { setSaveState(t('catName'), 'err'); return; }
      if (!String(r.slug || '').trim()) { setSaveState(t('slugRequired'), 'err'); return; }
      if (f.mode === 'new') rows.push(r);
      const backup = rows.slice();
      const ok = await persist();
      if (!ok) { rows = backup; return; }
      catEdit = null; dirty = false; drawCategories();
    });
  }

  function drawTags() {
    if (tagEdit) return drawTagEditor();
    const shown = query ? tags.filter((x) => (x.name + x.slug).toLowerCase().includes(query.toLowerCase())) : tags;
    const info = paginate('tax-tag', shown);
    document.getElementById('tax-count').textContent = `${shown.length} / ${tags.length}`;
    document.getElementById('tax-body').innerHTML = `
      <div class="toolbar">
        <button class="btn-mini primary" id="tag-add">+ ${t('tagAdd')}</button>
        <input class="search" id="tag-search" placeholder="${t('search')}" value="${esc(query)}" style="margin-left:auto" />
      </div>
      <div class="hint">${t('slugTip')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('tagName')}</th><th>${t('tagSlug')}</th><th>${t('tagCount')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => `<tr data-id="${tags.indexOf(r)}">
        <td><span class="row-name">${esc(r.name)}</span></td>
        <td><code>${esc(r.slug)}</code></td>
        <td>${Math.max(Number(r.count) || 0, tagCounts[r.name] || 0)}</td>
        <td class="nowrap"><button class="btn-mini" data-edit="${tags.indexOf(r)}">${t('edit')}</button>
          <button class="btn-mini danger" data-del="${tags.indexOf(r)}">${t('delete')}</button></td>
      </tr>`).join('') || `<tr><td colspan="4"><div class="table-empty">${t('tagAddForm')}</div></td></tr>`}</tbody></table></div>
      ${pagerHtml('tax-tag', info, query ? t('filteredNote', { count: tags.length }) : '')}`;
    bindPager(box, 'tax-tag', drawTags);
    const search = document.getElementById('tag-search');
    search.addEventListener('input', () => {
      query = search.value; pageState['tax-tag'] = 1;
      const pos = search.selectionStart;
      drawTags();
      const s2 = document.getElementById('tag-search');
      s2.focus(); s2.setSelectionRange(pos, pos);
    });
    document.getElementById('tag-add').addEventListener('click', () => {
      tagEdit = { mode: 'new', row: { name: '', slug: '', count: 0 } }; drawTagEditor();
    });
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const row = tags[Number(b.dataset.edit)];
      tagEdit = { mode: 'edit', row, backup: { ...row } }; drawTagEditor();
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm(t('tagDeleteConfirm'))) return;
      const backup = tags.slice();
      tags.splice(Number(b.dataset.del), 1);
      const ok = await persist();
      if (!ok) tags = backup;
      drawTags();
    }));
  }

  function drawTagEditor() {
    const f = tagEdit;
    const tg = f.row;
    document.getElementById('tax-body').innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="tag-back">← ${t('backList')}</button>
        <h2>${f.mode === 'new' ? t('tagAddForm') : t('tagEditForm')}</h2>
        <span class="badge">${esc(tg.slug || '')}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="tag-save">${t('save')}</button>
      </div>
      <div class="card">
        <div class="art-fields">
          <div class="art-field"><label>${t('tagName')}</label><input data-tgf="name" value="${esc(tg.name)}" /></div>
          <div class="art-field"><label>${t('tagSlug')}</label><input data-tgf="slug" value="${esc(tg.slug)}" /><div class="field-hint">${t('slugTip')}</div></div>
          <div class="art-field"><label>${t('tagCount')}</label><input value="${Math.max(Number(tg.count) || 0, tagCounts[tg.name] || 0)}" readonly /></div>
        </div>
      </div>`;
    document.getElementById('tag-back').addEventListener('click', () => {
      if (f.mode === 'edit') Object.assign(f.row, f.backup);
      tagEdit = null; dirty = false; drawTags();
    });
    document.querySelectorAll('[data-tgf]').forEach((inp) => inp.addEventListener('input', () => {
      tg[inp.dataset.tgf] = inp.value; dirty = true; setSaveState(t('unsaved'), 'warn');
    }));
    document.getElementById('tag-save').addEventListener('click', async () => {
      if (!String(tg.name || '').trim() || !String(tg.slug || '').trim()) { setSaveState(t('tagName') + ' / ' + t('tagSlug'), 'err'); return; }
      if (f.mode === 'new') tags.push(tg);
      const backup = tags.slice();
      const ok = await persist();
      if (!ok) { tags = backup; return; }
      tagEdit = null; dirty = false; drawTags();
    });
  }
  draw();
}

// ---------------- 联盟类目 / 标签：词条 + 产品分配（参考 susilky 的两栏版式） ----------------

// ---------------- 评论 ----------------

async function renderComments(box) {
  const KEY = 'comments';
  let status = 'all';
  let source = 'all';
  let query = '';
  let timer = null;
  let caret = null;
  const fetchPage = async (pg) => {
    const d = await api(`/api/admin/comments?status=${encodeURIComponent(status)}&source=${encodeURIComponent(source)}&`
      + pageParamsFor(KEY, pg, query.trim()));
    return pageRows('comments', d);
  };
  const pager = remoteListPager(KEY, box, fetchPage, draw);

  const pageLabel = (c) => (c.slug === GUESTBOOK_SLUG ? t('sourceGuestbook') : (c.page_title || c.slug));
  const pageHref = (c) => (c.slug === GUESTBOOK_SLUG ? '/faq-leave-message/' : ('/' + c.slug + '/'));
  function draw(rows, info) {
    const filters = [['all', 'statusAll'], ['pending', 'statusPending'], ['approved', 'statusApproved'], ['spam', 'statusSpam']];
    box.innerHTML = `
      <div class="toolbar">
        ${filters.map(([v, k]) => `<button class="chip ${status === v ? 'active' : ''}" data-status="${v}">${t(k)}</button>`).join('')}
        <select id="cm-source" aria-label="${t('sourceAll')}">
          <option value="all" ${source === 'all' ? 'selected' : ''}>${t('sourceAll')}</option>
          <option value="guestbook" ${source === 'guestbook' ? 'selected' : ''}>${t('sourceGuestbook')}</option>
          <option value="article" ${source === 'article' ? 'selected' : ''}>${t('sourceArticle')}</option>
        </select>
        <input class="search" id="cm-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini" id="cm-refresh">${t('refresh')}</button>
        <span class="count">${info.count}</span>
      </div>
      ${info.count ? `<div class="card"><table class="data-table"><thead><tr>
        <th>${t('who')}</th><th>${t('content')}</th><th>${t('page')}</th><th>${t('date')}</th><th>${t('status')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${rows.map((c) => `
        <tr data-key="${esc(c.key)}">
          <td class="nowrap">${avatarHtml(c.name)}${esc(c.name)}${c.isAdmin ? ` <span class="badge">${t('siteOwner')}</span>` : ''}<div class="sub">${esc(c.email || '')}</div></td>
          <td><div class="comment-body">${esc(c.content)}</div>${c.reply_to ? `<div class="sub">${t('replyMark')}</div>` : ''}</td>
          <td><a href="${esc(pageHref(c))}" target="_blank" rel="noopener">${esc(pageLabel(c))}</a></td>
          <td class="nowrap">${esc(String(c.created || '').slice(0, 16).replace('T', ' '))}</td>
          <td><span class="status status-${esc(c.status)}">${t('status' + c.status.charAt(0).toUpperCase() + c.status.slice(1))}</span></td>
          <td class="nowrap actions">
            ${c.status !== 'approved' ? `<button class="btn-mini" data-act="approve">${t('approve')}</button>` : ''}
            ${c.status !== 'spam' ? `<button class="btn-mini" data-act="spam">${t('spam')}</button>` : ''}
            <button class="btn-mini" data-act="reply">${t('reply')}</button>
            <button class="btn-mini danger" data-act="delete">${t('delete')}</button>
          </td>
        </tr>`).join('')}</tbody></table></div>`
      : `<div class="card"><div class="empty small">${t('noComments')}</div></div>`}
      ${pagerHtml(KEY, info, query ? t('filteredNote', { count: info.count }) : '')}`;
    box.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', () => {
      status = b.dataset.status;
      pager.reset();
      pager.load();
    }));
    box.querySelector('#cm-source').addEventListener('change', (e) => {
      source = e.target.value;
      pager.reset();
      pager.load();
    });
    const search = box.querySelector('#cm-search');
    search.addEventListener('input', () => {
      query = search.value;
      caret = search.selectionStart;
      pager.reset();
      clearTimeout(timer);
      timer = setTimeout(() => pager.load(), 200);
    });
    box.querySelector('#cm-refresh').addEventListener('click', () => { pager.reset(); pager.load(); });
    bindPager(box, KEY, () => pager.load());
    box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => onCommentAction(b)));
    if (caret !== null) {
      const s2 = box.querySelector('#cm-search');
      if (s2) { s2.focus(); s2.setSelectionRange(caret, caret); }
      caret = null;
    }
  }
  async function onCommentAction(btn) {
    const key = btn.closest('tr').dataset.key;
    const act = btn.dataset.act;
    if (act === 'delete' && !confirm(t('deleteCommentConfirm'))) return;
    const body = { key, action: act };
    if (act === 'reply') {
      const content = prompt(t('replyPlaceholder'));
      if (!content) return;
      body.content = content;
    }
    try {
      await api('/api/admin/comments', { method: 'POST', body: JSON.stringify(body) });
      setSaveState(t('saved'), 'ok');
      pager.reset();
      await pager.load();
      refreshPendingCount();
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  box.innerHTML = `<div class="empty">${esc(t('loading'))}</div>`;
  pager.load();
}

// ---------------- 联盟产品：products/*.json / products.ts（列表 + 详情编辑） ----------------

const PRODUCT_LABELS = {
  slug: ['slug', 'Slug'], name: ['产品名', 'Name'], brand: ['品牌', 'Brand'], platform: ['平台', 'Platform'],
  categories: ['分类', 'Categories'], price: ['价格', 'Price'], regularPrice: ['原价', 'Regular price'],
  currency: ['币种', 'Currency'], affiliate_url: ['联盟链接', 'Affiliate URL'], officialUrl: ['官网链接', 'Official URL'],
  officialLabel: ['官网按钮文字', 'Official label'], demoUrl: ['演示链接', 'Demo URL'],
  image: ['图片', 'Image'], image_url: ['主图', 'Image'], images: ['图库', 'Gallery'], gallery: ['图库', 'Gallery'],
  short: ['简介', 'Short'], summary: ['简介', 'Summary'], description: ['详细描述', 'Description'],
  shortDescription: ['短描述', 'Short description'], features: ['特点', 'Features'], specs: ['规格', 'Specs'],
  pros: ['优点', 'Pros'], cons: ['缺点', 'Cons'], detailBlocks: ['详情块', 'Detail blocks'],
  rating: ['评分', 'Rating'], rating_count: ['评价数', 'Rating count'], badge: ['角标', 'Badge'],
  featured: ['精选', 'Featured'], date: ['日期', 'Date'], discount: ['折扣', 'Discount'],
  sale_price: ['促销价', 'Sale price'], availability: ['库存', 'Availability'], campaign: ['联盟计划', 'Campaign'],
  impact_id: ['Impact ID', 'Impact ID'], replacement_slug: ['替换 slug', 'Replacement slug'],
  sourceUrl: ['来源链接', 'Source URL'], sourceImage: ['来源图片', 'Source image'],
  originalName: ['原站标题', 'Original name'], noticeChannel: ['购买渠道名称', 'Notice channel'],
  legacySlugs: ['旧 slug', 'Legacy slugs'], _file: ['来源文件', 'Source file'],
};
function productLabel(key) {
  const v = PRODUCT_LABELS[key];
  return v ? (lang === 'en' ? v[1] : v[0]) : key;
}
const PRODUCT_LONG_KEYS = new Set(['description', 'shortDescription', 'summary', 'short', 'features', 'specs', 'pros', 'cons', 'detailBlocks', 'images', 'gallery']);
const PRODUCT_META_KEYS = ['slug', 'name', 'brand', 'platform', 'categories', 'price', 'regularPrice', 'currency', 'campaign', 'date', 'badge', 'featured', 'rating', 'rating_count'];
const PRODUCT_LINK_KEYS = ['officialUrl', 'officialLabel', 'affiliate_url', 'demoUrl', 'image', 'image_url', 'sourceImage', 'sourceUrl'];
const PRODUCT_CONTENT_KEYS = ['short', 'summary', 'description', 'shortDescription', 'features', 'specs', 'pros', 'cons', 'detailBlocks'];

async function renderProducts(box, data, fieldDefs) {
  let rows = (data.products || []).map((p) => ({ ...p }));
  let total = Number(data.count ?? rows.length);
  let currentPage = Number(data.page || 1);
  let currentLimit = Number(data.limit || pageSizeOf('products'));
  const defs = (fieldDefs || []).map((f) => typeof f === 'string' ? { key: f } : f);
  const nameKey = defs.find((f) => /name|title/i.test(f.key))?.key || 'name';
  const slugKey = defs.find((f) => /slug/i.test(f.key))?.key || 'slug';
  const keyOf = (r) => String((r && (r[slugKey] || r.id || r.key)) || '');
  let query = '';
  let editing = null;
  let editIndex = -1;
  let searchTimer = null;
  let caretAfterRender = null;
  // 只提交本页改动，服务端按 key 合并，未加载的记录原样保留
  const pending = new Map();
  const pendingDeletes = new Set();
  const fetchPage = (page) => api('/api/admin/products?' + pageParamsFor('products', page, query.trim()));
  const prefetch = createPagePrefetch(fetchPage, () => box.isConnected);

  function applyPage(r) {
    rows = (r.products || []).map((p) => ({ ...p }));
    total = Number(r.count ?? rows.length);
    currentPage = Number(r.page || 1);
    currentLimit = Number(r.limit || pageSizeOf('products'));
    prefetch.setTotal(Math.ceil(total / currentLimit));
  }

  async function loadPage(redraw = true) {
    const page = Math.max(1, pageState.products || 1);
    let r = prefetch.get(page);
    try {
      if (!r) { r = await fetchPage(page); prefetch.put(page, r); }
      applyPage(r);
    } catch (e) { setSaveState(e.message, 'err'); }
    if (redraw) drawList();
    prefetch.schedule();
  }

  function drawList() {
    const info = paginateRemote('products', { count: total, page: currentPage, limit: currentLimit });
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="prod-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini" id="prod-import">${t('import')}</button>
        <button class="btn-mini" id="prod-import-file">${t('importFile')}</button>
        <input type="file" id="prod-file" accept=".csv,.txt,.json" style="display:none" />
        <button class="btn-mini primary" id="prod-add">+ ${t('addProduct')}</button>
        <button class="btn primary" id="prod-save" ${dirty ? '' : 'disabled'}>${t('saveAll')}</button>
        <span class="count">${total}</span>
      </div>
      <div class="hint">${t('productHint')} · ${t('prodImportHint')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${esc(productLabel(nameKey))}</th><th>slug</th><th>${t('productPrice')}</th><th>${t('productFile')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${rows.map((r, idx) => {
        return `<tr data-idx="${idx}">
          <td><a class="row-name" href="${esc(adminFrontHref(`/products/${encodeURIComponent(String(r[slugKey] || ''))}`))}" target="_blank" rel="noopener" title="${esc(t('openFrontend'))}">${esc(r[nameKey] || r.slug || '—')}</a>
            <span class="row-sub">${esc(r.brand || r.platform || '')}</span></td>
          <td><code>${esc(r[slugKey] || '')}</code></td>
          <td>${esc(r.price || r.startPrice || '')}</td>
          <td class="sub nowrap">${esc(r._file || '')}</td>
          <td class="nowrap"><button class="btn-mini" data-edit="${idx}">${t('edit')}</button>
            <button class="btn-mini danger" data-del="${idx}">${t('delete')}</button></td>
        </tr>`;
      }).join('')}</tbody></table></div>
      ${pagerHtml('products', info, query ? t('filteredNote', { count: total }) : '')}`;
    bindPager(box, 'products', loadPage);
    const search = box.querySelector('#prod-search');
    search.addEventListener('input', () => {
      query = search.value;
      caretAfterRender = search.selectionStart;
      pageState.products = 1;
      prefetch.reset();
      clearTimeout(searchTimer);
      searchTimer = setTimeout(loadPage, 200);
    });
    box.querySelector('#prod-import').addEventListener('click', () => {
      const text = prompt(t('prodImportHint'));
      if (text) importProducts(text);
    });
    box.querySelector('#prod-import-file').addEventListener('click', () => box.querySelector('#prod-file').click());
    box.querySelector('#prod-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (f) importProducts(await f.text());
    });
    box.querySelector('#prod-add').addEventListener('click', () => {
      const row = {};
      for (const f of defs) row[f.key] = ['categories', 'legacySlugs', 'features', 'gallery', 'images', 'pros', 'cons', 'specs'].includes(f.key) ? [] : '';
      if (!('description' in row)) row.description = '';
      editing = row; editIndex = -1; drawEditor();
    });
    box.querySelector('#prod-save').addEventListener('click', () => save(false));
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      editIndex = Number(b.dataset.edit);
      editing = { ...rows[editIndex] }; drawEditor();
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      const idx = Number(b.dataset.del);
      const key = keyOf(rows[idx]);
      pending.delete(key);
      if (key) pendingDeletes.add(key);
      rows.splice(idx, 1); markDirty(); drawList();
    }));
    if (caretAfterRender !== null) {
      const s2 = box.querySelector('#prod-search');
      if (s2) { s2.focus(); s2.setSelectionRange(caretAfterRender, caretAfterRender); }
      caretAfterRender = null;
    }
  }

  async function importProducts(text) {
    if (!text.trim()) return;
    try {
      const r = await api('/api/admin/products/import', { method: 'POST', body: JSON.stringify({ text }) });
      pending.clear(); pendingDeletes.clear();
      query = ''; pageState.products = 1;
      prefetch.reset();
      await loadPage();
      dirty = false;
      setSaveState(`${t('imported')} ${r.imported} · +${r.added} / ~${r.updated} · ${r.total}`, 'ok');
    } catch (e) { setSaveState(e.message, 'err'); }
  }

  function drawEditor() {
    const r = editing;
    const has = (k) => Object.prototype.hasOwnProperty.call(r, k);
    const brandKey = has('platform') ? 'platform' : (has('brand') ? 'brand' : null);
    const shortKey = has('short') ? 'short' : (has('summary') ? 'summary' : null);
    const descKey = has('description') ? 'description' : null;
    const imageKey = has('image') ? 'image' : (has('image_url') ? 'image_url' : null);
    const fields = [];
    const add = (key, label, opts = {}) => { if (key && has(key)) fields.push({ key, label, ...opts }); };
    add(slugKey, 'slug', { hint: t('slugTip') });
    add(brandKey, brandKey === 'platform' ? t('productPlatform') : t('productBrand'));
    add('price', t('productPrice'));
    add('categories', t('productCats'), { hint: t('toolCatsHint') });
    add('campaign', t('productCampaign'));
    add(imageKey, t('productImage'));
    add('officialUrl', t('productOfficialUrl'));
    add('affiliate_url', t('productAffUrl'));
    box.innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="prod-back">← ${t('backList')}</button>
        ${editIndex < 0 ? '' : `<button class="btn-mini" id="prod-history">${t('history')}</button>`}
        <h2>${t('productDetail')}</h2>
        <span class="badge">${esc(r[nameKey] || r[slugKey] || t('add'))}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="prod-apply">${t('save')}</button>
      </div>
      <div class="art-grid">
        <div class="art-main">
          <div class="card">
            <div class="art-fields">
              <div class="art-field"><label>${t('productName')}</label><input data-pk="${esc(nameKey)}" value="${esc(r[nameKey] || '')}" /></div>
              ${shortKey ? `<div class="art-field"><label>${t('productShort')}</label><textarea data-pk="${esc(shortKey)}" rows="3">${esc(r[shortKey] || '')}</textarea></div>` : ''}
              ${descKey ? `<div class="art-field"><label>${t('productDescription')}</label><textarea data-pk="${esc(descKey)}" rows="14">${esc(r[descKey] || '')}</textarea></div>` : ''}
            </div>
          </div>
        </div>
        <aside class="art-side">
          <div class="card">
            <div class="section-title">${t('productMain')}</div>
            <div class="art-fields">${fields.map((f) => `<div class="art-field"><label>${f.label}</label>
              ${Array.isArray(r[f.key])
                ? `<input data-pk="${esc(f.key)}" ${/^image(_url)?$/.test(f.key) ? 'data-media-input' : ''} value="${esc((r[f.key] || []).join(', '))}" />`
                : `<input data-pk="${esc(f.key)}" ${/^image(_url)?$/.test(f.key) ? 'data-media-input' : ''} value="${esc(r[f.key] ?? '')}" />`}
              ${f.hint ? `<div class="field-hint">${f.hint}</div>` : ''}</div>`).join('')}
            ${has('_file') ? `<div class="art-field"><label>${t('productFile')}</label><input value="${esc(r._file)}" readonly /></div>` : ''}
            </div>
          </div>
          <div class="hint" style="margin-top:14px">${esc(t('productKeepHint'))}</div>
        </aside>
      </div>`;
    bindMediaPickers(box);
    const hist = box.querySelector('#prod-history');
    if (hist) hist.addEventListener('click', () => {
      const slug = String(r[slugKey] || '');
      openHistory({ type: 'products', slug, currentText: JSON.stringify(r, null, 2), onRestored: async () => {
        pending.clear(); pendingDeletes.clear();
        editing = null;
        prefetch.reset();
        await loadPage();
      } });
    });
    box.querySelector('#prod-back').addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      editing = null;
      // 只丢弃当前未应用的表单改动；已经攒下的本页改动仍等保存
      dirty = pending.size > 0 || pendingDeletes.size > 0;
      drawList();
    });
    const apply = () => {
      box.querySelectorAll('[data-pk]').forEach((inp) => {
        const k = inp.dataset.pk;
        if (Array.isArray(r[k])) r[k] = inp.value.split(',').map((x) => x.trim()).filter(Boolean);
        else r[k] = inp.value;
      });
      if (!String(r[slugKey] || '').trim()) { setSaveState(t('emptyProductSlug'), 'err'); return; }
      const key = keyOf(r);
      if (editIndex >= 0) {
        const orig = keyOf(rows[editIndex]);
        if (orig && orig !== key) pendingDeletes.add(orig);
        if (orig) pending.delete(orig);
        rows[editIndex] = { ...r };
      } else {
        rows.push({ ...r });
      }
      pending.set(key, { ...r });
      editing = null; markDirty();
      save(true);
    };
    box.querySelector('#prod-apply').addEventListener('click', apply);
  }
  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); }
  async function save(backToList = false) {
    for (const r of pending.values()) {
      if (!String(r[slugKey] || '').trim()) { setSaveState(t('emptyProductSlug'), 'err'); return; }
    }
    if (!pending.size && !pendingDeletes.size) return;
    setSaveState(t('saving'), '');
    try {
      await api('/api/admin/products', {
        method: 'PUT',
        body: JSON.stringify({ products: [...pending.values()], delete: [...pendingDeletes] }),
      });
      pending.clear(); pendingDeletes.clear();
      dirty = false;
      setSaveState(t('productSaved'), 'ok');
      prefetch.reset();
      await loadPage(backToList);
      if (!backToList) { const btn = box.querySelector('#prod-save'); if (btn) btn.disabled = true; }
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  applyPage(data);
  drawList();
  prefetch.schedule();
}

// ---------------- 联盟链接 ----------------

async function renderLinks(box, data) {
  let rows = Object.entries(data.links).map(([slug, v]) => ({
    slug, title: v.title || '', note: v.note || '', url: v.url || '', _orig: slug, _slugTouched: true,
  }));
  const clicks = data.clicks || {};
  let query = '';
  const clickCount = (slug) => Number(clicks[slug] ?? clicks[String(slug).replace(/[^a-zA-Z0-9]/g, '_')] ?? 0);
  const gotoPath = (slug) => '/goto/' + slug + '/';
  const gotoUrl = (slug) => location.origin + gotoPath(slug);
  const toRows = (d) => Object.entries(d.links || {}).map(([slug, v]) => ({
    slug, title: v.title || '', note: v.note || '', url: v.url || '', _orig: slug, _slugTouched: true,
  }));

  let editing = null;

  function draw() {
    const q = query.trim().toLowerCase();
    const shown = q ? rows.filter((r) => (r.slug + r.title + r.url + r.note).toLowerCase().includes(q)) : rows;
    const info = paginate('links', shown);
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="link-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini" id="link-search-clear" ${query ? '' : 'hidden'}>${t('cancel')}</button>
        <button class="btn-mini" id="link-add">+ ${t('addLink')}</button>
        <button class="btn-mini" id="link-refresh">${t('refresh')}</button>
        <button class="btn-mini" id="link-export-json">${t('exportJson')}</button>
        <button class="btn-mini" id="link-export-csv">${t('exportCsv')}</button>
        <button class="btn primary" id="link-save" ${dirty ? '' : 'disabled'}>${t('saveAll')}</button>
        <span class="count">${shown.length} / ${rows.length}</span><span class="sub">${t('linkHint')}</span>
      </div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('title')}</th><th>${t('linkSlug')}</th><th>${t('clicks')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => {
        const idx = rows.indexOf(r);
        return `<tr data-idx="${idx}">
          <td><span class="row-name">${esc(r.title || r.slug)}</span>
            <span class="row-sub">${esc(r.note || r.url || '')}</span></td>
          <td><code>${esc(gotoPath(r.slug || '—'))}</code>
            <button class="btn-mini" data-act="copy-path" title="${t('copyPath')}">${t('linkCopy')}</button></td>
          <td class="nowrap">${clickCount(r.slug)}</td>
          <td class="nowrap"><button class="btn-mini" data-edit="${idx}">${t('edit')}</button>
            <button class="btn-mini danger" data-del="${idx}">${t('delete')}</button></td>
        </tr>`;
      }).join('')}</tbody></table></div>
      ${pagerHtml('links', info, query ? t('filteredNote', { count: rows.length }) : '')}
      <div class="card" style="padding:14px;margin-top:14px">
        <div class="toolbar"><strong>${t('import')}</strong><span class="sub">${t('importHint')}</span></div>
        <textarea id="link-io" class="import-box" placeholder="shopify,https://shopify.pxf.io/Vye0EO,Shopify,首页 Hero"></textarea>
        <div class="toolbar">
          <input type="file" id="link-io-file" accept=".csv,.json,.txt" hidden />
          <select id="link-io-format"><option value="csv">CSV</option><option value="json">JSON</option></select>
          <button class="btn-mini" id="link-io-file-btn">${t('importFromFile')}</button>
          <button class="btn-mini primary" id="link-io-import">${t('import')}</button>
        </div>
      </div>`;
    bind();
  }
  function drawEditor() {
    const r = editing;
    box.innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="link-back">← ${t('backList')}</button>
        <h2>${r._orig ? t('edit') : t('addLink')}</h2>
        <span class="badge">${esc(r.slug || '')}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="link-apply">${t('save')}</button>
      </div>
      <div class="card art-fields">
        <div class="art-field"><label>${t('title')}</label><input data-lf="title" value="${esc(r.title)}" /></div>
        <div class="art-field"><label>${t('linkSlug')}</label><input data-lf="slug" value="${esc(r.slug)}" />
          <div class="goto-cell"><code>${esc(gotoPath(r.slug || '—'))}</code>
          <button class="btn-mini" id="link-copy-path">${t('linkCopy')}</button>
          <button class="btn-mini" id="link-gen-slug">${t('genSlug')}</button></div></div>
        <div class="art-field"><label>${t('url')}</label><input data-lf="url" value="${esc(r.url)}" /></div>
        <div class="art-field"><label>${t('note')}</label><input data-lf="note" value="${esc(r.note)}" /></div>
        <div class="toolbar" style="margin-top:14px">
          <button class="btn primary" id="link-apply2">${t('save')}</button>
          <button class="btn-mini" id="link-copy-url">${t('copyUrl')}</button>
        </div>
      </div>`;
    box.querySelectorAll('[data-lf]').forEach((inp) => inp.addEventListener('input', () => {
      r[inp.dataset.lf] = inp.value;
      if (inp.dataset.lf === 'title' && !r._slugTouched) r.slug = slugify(inp.value);
    }));
    box.querySelector('#link-gen-slug').addEventListener('click', () => {
      r.slug = slugify(r.title); r._slugTouched = true; drawEditor();
    });
    box.querySelector('#link-copy-path').addEventListener('click', () => copyText(gotoPath(r.slug)));
    box.querySelector('#link-copy-url').addEventListener('click', () => copyText(gotoUrl(r.slug)));
    box.querySelector('#link-back').addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      editing = null; draw();
    });
    const applyLink = () => {
      if (!r.slug.trim()) { setSaveState(t('emptyLinkSlug'), 'err'); return; }
      if (!/^[a-zA-Z0-9_-]+$/.test(r.slug)) { setSaveState(t('linkSlugBad'), 'err'); return; }
      if (!/^https?:\/\//i.test(r.url)) { setSaveState(t('linkUrlBad'), 'err'); return; }
      const at = rows.findIndex((x) => x === editing || (r._orig && x.slug === r._orig));
      if (at >= 0) rows[at] = { ...r }; else rows.push({ ...r });
      editing = null; markDirty(); draw();
    };
    box.querySelector('#link-apply').addEventListener('click', applyLink);
    box.querySelector('#link-apply2').addEventListener('click', applyLink);
  }
  function bind() {
    const search = box.querySelector('#link-search');
    search.addEventListener('input', () => {
      query = search.value; box.querySelector('#link-search-clear').hidden = !query;
      pageState.links = 1;
      const pos = search.selectionStart;
      draw();
      const s2 = box.querySelector('#link-search'); s2.focus(); s2.setSelectionRange(pos, pos);
    });
    box.querySelector('#link-search-clear').addEventListener('click', () => {
      query = ''; pageState.links = 1; draw(); box.querySelector('#link-search').focus();
    });
    box.querySelector('#link-add').addEventListener('click', () => {
      editing = { slug: '', title: '', note: '', url: '', _orig: '', _slugTouched: false }; drawEditor();
    });
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      editing = { ...rows[Number(b.dataset.edit)] }; drawEditor();
    }));
    box.querySelector('#link-refresh').addEventListener('click', async () => {
      try { rows = toRows(await api('/api/admin/links')); query = ''; dirty = false; setSaveState(''); draw(); }
      catch (e) { setSaveState(e.message, 'err'); }
    });
    box.querySelector('#link-export-json').addEventListener('click', () => {
      const obj = {};
      for (const r of rows) if (r.slug) obj[r.slug] = { title: r.title || r.slug, note: r.note || '', url: r.url || '' };
      downloadText('goto-links.json', JSON.stringify(obj, null, 2), 'application/json');
    });
    box.querySelector('#link-export-csv').addEventListener('click', () => {
      const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const lines = ['title,slug,url,note'];
      for (const r of [...rows].filter((x) => x.slug).sort((a, b) => (a.slug < b.slug ? -1 : 1))) {
        lines.push([q(r.title || r.slug), q(r.slug), q(r.url || ''), q(r.note || '')].join(','));
      }
      downloadText('goto-links.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    });
    box.querySelector('#link-save').addEventListener('click', save);
    box.querySelectorAll('[data-act="copy-path"]').forEach((b) => b.addEventListener('click', () => {
      copyText(gotoPath(rows[Number(b.closest('tr').dataset.idx)].slug));
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      rows.splice(Number(b.dataset.del), 1); markDirty(); draw();
    }));
    bindPager(box, 'links', draw);
    box.querySelector('#link-io-file-btn').addEventListener('click', () => box.querySelector('#link-io-file').click());
    box.querySelector('#link-io-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const text = await f.text();
      box.querySelector('#link-io').value = text.replace(/^\uFEFF/, '').trim();
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      box.querySelector('#link-io-format').value = ext === 'json' ? 'json' : 'csv';
      e.target.value = '';
      await doImport();
    });
    box.querySelector('#link-io-import').addEventListener('click', doImport);
  }
  async function doImport() {
    const text = box.querySelector('#link-io').value.trim();
    if (!text) return;
    const format = box.querySelector('#link-io-format').value;
    try {
      const res = await api('/api/admin/links/import', { method: 'POST', body: JSON.stringify({ text, format }) });
      rows = toRows(await api('/api/admin/links'));
      query = ''; dirty = false;
      box.querySelector('#link-io').value = '';
      setSaveState(t('imported') + ' ' + res.imported, 'ok');
      draw();
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); }
  async function save() {
    const obj = {};
    const seen = new Set();
    for (const r of rows) {
      const slug = String(r.slug || '').trim();
      if (!slug) { setSaveState(t('emptyLinkSlug'), 'err'); return; }
      if (!/^[a-zA-Z0-9_-]+$/.test(slug)) { setSaveState(t('linkSlugBad'), 'err'); return; }
      if (seen.has(slug)) { setSaveState(t('linkSlugDup', { slug }), 'err'); return; }
      const url = String(r.url || '').trim();
      if (!/^https?:\/\//i.test(url)) { setSaveState(t('linkUrlBad'), 'err'); return; }
      seen.add(slug);
      obj[slug] = { title: String(r.title || '').trim() || slug, note: String(r.note || '').trim(), url };
    }
    // 改了 slug 的旧记录要删掉，否则会多出一条
    for (const r of rows) {
      if (r._orig && r._orig !== String(r.slug || '').trim() && !seen.has(r._orig)) delete obj[r._orig];
    }
    async function submit(force) {
      setSaveState(t('saving'), '');
      const res = await api('/api/admin/links', { method: 'PUT', body: JSON.stringify({ links: obj, force }) });
      for (const r of rows) r._orig = String(r.slug || '').trim();
      dirty = false;
      setSaveState(t('saved') + ' · ' + res.count, 'ok');
      box.querySelector('#link-save').disabled = true;
    }
    try {
      await submit(false);
    } catch (e) {
      if (e.status === 409 && e.data?.before != null && e.data?.after != null
        && confirm(t('dropConfirm', { before: e.data.before, after: e.data.after }))) {
        try { await submit(true); } catch (e2) { setSaveState(e2.message, 'err'); }
      } else { setSaveState(e.message, 'err'); }
    }
  }
  draw();
}

// ---------------- 跳转规则 ----------------

async function renderRedirects(box) {
  const KEY = 'rd';
  let query = '';
  let timer = null;
  let caret = null;
  const fetchPage = async (pg) => {
    const d = await api('/api/admin/redirects?' + pageParamsFor(KEY, pg, query.trim()));
    return pageRows('redirects', d);
  };
  const pager = remoteListPager(KEY, box, fetchPage, draw);
  // 规则一页一页取，编辑中的那一条单独留着（_orig 记住落盘时的来源路径：
  // 改了 from 再保存要先把旧规则删掉，否则会多出一条）
  function draw(rows, info) {
    box.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="section-title">${t('addRedirect')}<span class="sub">${t('redirectHint')}</span></div>
        <div class="art-fields form-grid">
          <div class="art-field"><label>${t('from')}</label><input id="rd-from" placeholder="/old-path/" /></div>
          <div class="art-field"><label>${t('to')}</label><input id="rd-to" placeholder="https://... /new-path" /></div>
          <div class="art-field"><label>${t('code')}</label><select id="rd-code" style="width:100%;box-sizing:border-box;border:1px solid var(--border);border-radius:6px;padding:7px 10px;font:inherit;font-size:13px"><option>301</option><option>302</option></select></div>
        </div>
        <div class="form-actions">
          <button class="btn primary" id="red-add">+ ${t('addRedirect')}</button>
          <button class="btn-mini" id="red-refresh">${t('refresh')}</button>
        </div>
      </div>
      <div class="toolbar"><input class="search" id="rd-search" placeholder="${t('search')}" value="${esc(query)}" />
        <span class="count">${info.count}</span></div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('from')}</th><th>${t('to')}</th><th>${t('code')}</th><th>${t('hits')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${rows.map((r) => `
        <tr data-from="${esc(r.from)}">
          <td><span class="row-name">${esc(r.from)}</span></td>
          <td class="sub">${esc(r.to)}</td>
          <td>${r.code}</td>
          <td class="nowrap"><span class="status">${r.hits}</span></td>
          <td class="nowrap"><button class="btn-mini" data-edit="${esc(r.from)}">${t('edit')}</button>
            <button class="btn-mini danger" data-del="${esc(r.from)}">${t('delete')}</button></td>
        </tr>`).join('')}</tbody></table></div>
      ${pagerHtml(KEY, info, query ? t('filteredNote', { count: info.count }) : '')}`;
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const r = rows.find((x) => x.from === b.dataset.edit);
      if (r) drawRedirectEditor({ ...r, _orig: r.from });
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const from = b.dataset.del;
      if (!confirm(`${t('delete')} ${from || '—'}?`)) return;
      try {
        await api('/api/admin/redirects', { method: 'DELETE', body: JSON.stringify({ from }) });
        setSaveState(t('saved'), 'ok');
        pager.reset();
        await pager.load();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    box.querySelector('#red-add').addEventListener('click', async () => {
      const from = box.querySelector('#rd-from').value.trim();
      const to = box.querySelector('#rd-to').value.trim();
      const code = Number(box.querySelector('#rd-code').value) || 301;
      if (!from.startsWith('/')) { setSaveState(t('redirectFromBad'), 'err'); return; }
      if (!to) { setSaveState(t('redirectToRequired'), 'err'); return; }
      try {
        setSaveState(t('saving'), '');
        await api('/api/admin/redirects', { method: 'PUT', body: JSON.stringify({ from, to, code }) });
        setSaveState(t('saved'), 'ok');
        pager.reset();
        await pager.load();
      } catch (e) { setSaveState(e.message, 'err'); }
    });
    box.querySelector('#red-refresh').addEventListener('click', () => { pager.reset(); pager.load(); });
    const search = box.querySelector('#rd-search');
    search.addEventListener('input', () => {
      query = search.value;
      caret = search.selectionStart;
      pager.reset();
      clearTimeout(timer);
      timer = setTimeout(() => pager.load(), 200);
    });
    bindPager(box, KEY, () => pager.load());
    if (caret !== null) {
      const s2 = box.querySelector('#rd-search');
      if (s2) { s2.focus(); s2.setSelectionRange(caret, caret); }
      caret = null;
    }
  }
  function drawRedirectEditor(r) {
    box.innerHTML = `
      <div class="detail-head"><button class="btn-mini" id="rd-back">← ${t('backList')}</button>
        <h2>${esc(r.from)}</h2>
        <span class="spacer"></span>
        <button class="btn primary" id="rdf-save">${t('save')}</button></div>
      <div class="card">
        <div class="art-fields form-grid">
          <div class="art-field"><label>${t('from')}</label><input id="rdf-from" value="${esc(r.from)}" /></div>
          <div class="art-field"><label>${t('to')}</label><input id="rdf-to" value="${esc(r.to)}" /></div>
          <div class="art-field"><label>${t('code')}</label><select id="rdf-code"><option ${r.code == 301 ? 'selected' : ''}>301</option><option ${r.code == 302 ? 'selected' : ''}>302</option></select></div>
          <div class="art-field"><label>${t('hits')}</label><input value="${r.hits}" disabled /></div>
        </div>
      </div>`;
    // 返回列表直接用缓存页，不必再请求
    box.querySelector('#rd-back').addEventListener('click', () => pager.load());
    box.querySelector('#rdf-save').addEventListener('click', async () => {
      const from = box.querySelector('#rdf-from').value.trim();
      const to = box.querySelector('#rdf-to').value.trim();
      const code = Number(box.querySelector('#rdf-code').value) || 301;
      if (!from.startsWith('/')) { setSaveState(t('redirectFromBad'), 'err'); return; }
      if (!to) { setSaveState(t('redirectToRequired'), 'err'); return; }
      try {
        setSaveState(t('saving'), '');
        if (r._orig && r._orig !== from) await api('/api/admin/redirects', { method: 'DELETE', body: JSON.stringify({ from: r._orig }) });
        await api('/api/admin/redirects', { method: 'PUT', body: JSON.stringify({ from, to, code }) });
        setSaveState(t('saved'), 'ok');
        pager.reset();
        await pager.load();
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }
  box.innerHTML = `<div class="empty">${esc(t('loading'))}</div>`;
  pager.load();
}

// ---------------- D1 留言（HouseScenery 联系表单落库）----------------
async function renderMessages(box) {
  const KEY = 'msg';
  let status = 'all';
  let query = '';
  let timer = null;
  let caret = null;
  const filters = [['all', 'statusAll'], ['new', 'statusNew'], ['read', 'statusRead'], ['spam', 'statusSpam']];
  const fetchPage = async (pg) => {
    const d = await api(`/api/admin/messages?status=${encodeURIComponent(status)}&` + pageParamsFor(KEY, pg, query.trim()));
    return pageRows('messages', d);
  };
  const pager = remoteListPager(KEY, box, fetchPage, draw);
  function draw(rows, info) {
    box.innerHTML = `
      <div class="toolbar">
        ${filters.map(([key, label]) => `<button class="chip ${status === key ? 'active' : ''}" data-msg-status="${key}">${t(label)}</button>`).join('')}
        <input class="search" id="msg-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini" id="msg-refresh">${t('refresh')}</button><span class="count">${info.count}</span>
      </div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('who')}</th><th>${t('email')}</th><th>${t('message')}</th><th>${t('date')}</th><th>${t('status')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${rows.length ? rows.map((r) => `
        <tr>
          <td class="nowrap">${esc(r.name || '-')}</td><td>${esc(r.email)}</td>
          <td>${esc(String(r.content || '').slice(0, 400))}</td>
          <td class="nowrap">${esc(String(r.created || '').slice(0, 16).replace('T', ' '))}</td>
          <td>${esc(r.status)}</td>
          <td class="nowrap">
            ${r.status === 'read'
              ? `<button class="btn-mini" data-msg-act="new" data-id="${esc(r.id)}">${t('markUnread')}</button>`
              : `<button class="btn-mini" data-msg-act="read" data-id="${esc(r.id)}">${t('markRead')}</button>`}
            ${r.status !== 'spam' ? `<button class="btn-mini" data-msg-act="spam" data-id="${esc(r.id)}">${t('spam')}</button>` : ''}
            <button class="btn-mini danger" data-msg-act="delete" data-id="${esc(r.id)}">${t('delete')}</button>
          </td></tr>`).join('') : `<tr><td colspan="6" class="empty">${t('noMessages')}</td></tr>`}</tbody></table></div>
      ${pagerHtml(KEY, info, query ? t('filteredNote', { count: info.count }) : '')}`;
    box.querySelectorAll('[data-msg-status]').forEach((b) => b.addEventListener('click', () => {
      status = b.dataset.msgStatus;
      pager.reset();
      pager.load();
    }));
    box.querySelectorAll('[data-msg-act]').forEach((b) => b.addEventListener('click', async () => {
      const action = b.dataset.msgAct;
      if (action === 'delete' && !confirm(t('msgDeleteConfirm'))) return;
      try {
        await api('/api/admin/messages', { method: 'POST', body: JSON.stringify({ id: b.dataset.id, action }) });
        setSaveState(t('saved'), 'ok');
        pager.reset();
        await pager.load();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    box.querySelector('#msg-refresh').addEventListener('click', () => { pager.reset(); pager.load(); });
    const search = box.querySelector('#msg-search');
    search.addEventListener('input', () => {
      query = search.value;
      caret = search.selectionStart;
      pager.reset();
      clearTimeout(timer);
      timer = setTimeout(() => pager.load(), 200);
    });
    bindPager(box, KEY, () => pager.load());
    if (caret !== null) {
      const s2 = box.querySelector('#msg-search');
      if (s2) { s2.focus(); s2.setSelectionRange(caret, caret); }
      caret = null;
    }
  }
  box.innerHTML = `<div class="empty">${esc(t('loading'))}</div>`;
  pager.load();
}

/** D1 点赞 / 点击：只读统计，直接读 D1，不经 Worker */
async function renderD1Stats(box, kind) {
  const KEY = kind;
  // data[field] 是接口返回的数组名；行里的数值字段 likes 用 likes、clicks 用 hits
  const field = kind === 'likes' ? 'likes' : 'clicks';
  const valueKey = kind === 'likes' ? 'likes' : 'hits';
  const isLikes = kind === 'likes';
  let query = '';
  let timer = null;
  let caret = null;
  const fetchPage = async (pg) => {
    const d = await api(`/api/admin/${kind}?` + pageParamsFor(KEY, pg, query.trim()));
    return pageRows(field, d, fetchPage, pg);
  };
  const pager = remoteListPager(KEY, box, fetchPage, draw);
  function draw(rows, info) {
    box.innerHTML = `
      <div class="toolbar"><input class="search" id="${kind}-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini" id="${kind}-refresh">${t('refresh')}</button>
        <span class="count">${info.count}</span></div>
      <div class="hint">${t('statsReadOnlyHint')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('linkSlug')}</th><th>${isLikes ? t('count') : t('hits')}</th>
        ${isLikes ? '' : `<th>${t('last')}</th>`}
      </tr></thead><tbody>${rows.length ? rows.map((r) => `<tr>
        <td>${esc(r.slug)}</td><td>${Number(r[valueKey]) || 0}</td>
        ${isLikes ? '' : `<td class="nowrap">${esc(String(r.updated || '').slice(0, 16).replace('T', ' '))}</td>`}
      </tr>`).join('') : `<tr><td colspan="${isLikes ? 2 : 3}" class="empty">${t('noStats')}</td></tr>`}</tbody></table></div>
      ${pagerHtml(KEY, info, query ? t('filteredNote', { count: info.count }) : '')}`;
    box.querySelector(`#${kind}-refresh`).addEventListener('click', () => { pager.reset(); pager.load(); });
    const search = box.querySelector(`#${kind}-search`);
    search.addEventListener('input', () => {
      query = search.value;
      caret = search.selectionStart;
      pager.reset();
      clearTimeout(timer);
      timer = setTimeout(() => pager.load(), 200);
    });
    bindPager(box, KEY, () => pager.load());
    if (caret !== null) {
      const s2 = box.querySelector(`#${kind}-search`);
      if (s2) { s2.focus(); s2.setSelectionRange(caret, caret); }
      caret = null;
    }
  }
  box.innerHTML = `<div class="empty">${esc(t('loading'))}</div>`;
  pager.load();
}

// ---------------- 404 记录 ----------------

async function renderNotFounds(box) {
  const KEY = 'nf';
  let query = '';
  let timer = null;
  let caret = null;
  const fetchPage = async (pg) => {
    const d = await api('/api/admin/notfounds?' + pageParamsFor(KEY, pg, query.trim()));
    return pageRows('notfounds', d);
  };
  const pager = remoteListPager(KEY, box, fetchPage, draw);
  function draw(rows, info) {
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="nf-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini" id="nf-clear">${t('clearOld')}</button>
        <button class="btn-mini" id="nf-refresh">${t('refresh')}</button><span class="count">${info.count}</span></div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('path')}</th><th>${t('count')}</th><th>${t('last')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${rows.map((r) => `
        <tr data-path="${esc(r.path)}"><td><a href="${esc(r.path)}" target="_blank" rel="noopener">${esc(r.path)}</a></td>
          <td>${r.count}</td><td class="nowrap">${esc(String(r.last || '').slice(0, 16).replace('T', ' '))}</td>
          <td class="nowrap"><button class="btn-mini" data-rd="${esc(r.path)}">${t('toRedirect')}</button>
          <button class="btn-mini danger" data-del="${esc(r.path)}">${t('delete')}</button></td></tr>`).join('')}</tbody></table></div>
      ${pagerHtml(KEY, info, query ? t('filteredNote', { count: info.count }) : '')}`;
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      try {
        await api('/api/admin/notfounds', { method: 'POST', body: JSON.stringify({ path: b.dataset.del }) });
        setSaveState(t('saved'), 'ok');
        pager.reset();
        await pager.load();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    box.querySelectorAll('[data-rd]').forEach((b) => b.addEventListener('click', async () => {
      const from = b.dataset.rd;
      const to = prompt(t('redirectPrompt', { path: from }));
      if (!to) return;
      try {
        await api('/api/admin/redirects', { method: 'PUT', body: JSON.stringify({ from, to, code: 301 }) });
        await api('/api/admin/notfounds', { method: 'POST', body: JSON.stringify({ path: from }) });
        setSaveState(t('saved'), 'ok');
        pager.reset();
        await pager.load();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    box.querySelector('#nf-refresh').addEventListener('click', () => { pager.reset(); pager.load(); });
    box.querySelector('#nf-clear').addEventListener('click', async () => {
      // 清「180 天以前的记录」是全量动作，别拿当前页的条数当预期值，直接确认后让服务端报删除数
      if (!confirm(t('clearOldConfirm'))) return;
      try {
        const res = await api('/api/admin/notfounds', { method: 'POST', body: JSON.stringify({ action: 'clear-old', days: 180 }) });
        if (res.removed) { setSaveState(t('saved') + ' · -' + res.removed, 'ok'); pager.reset(); await pager.load(); }
        else setSaveState(t('noOldRecords'), 'ok');
      } catch (e) { setSaveState(e.message, 'err'); }
    });
    const search = box.querySelector('#nf-search');
    search.addEventListener('input', () => {
      query = search.value;
      caret = search.selectionStart;
      pager.reset();
      clearTimeout(timer);
      timer = setTimeout(() => pager.load(), 200);
    });
    bindPager(box, KEY, () => pager.load());
    if (caret !== null) {
      const s2 = box.querySelector('#nf-search');
      if (s2) { s2.focus(); s2.setSelectionRange(caret, caret); }
      caret = null;
    }
  }
  box.innerHTML = `<div class="empty">${esc(t('loading'))}</div>`;
  pager.load();
}

/** 代码统计：统计脚本 / 头部代码 / 底部脚本，按 Tab 编辑 data/code.json；「统计清理」是通用栏，清单没写也补上 */
function renderCodes(box, item, data) {
  const saved = { ...(data.values || {}) };
  let values = { ...saved };
  const base = (item.tabs || []).length ? item.tabs : [
    { key: 'statsCode', name: '统计脚本', nameEn: 'Tracking scripts' },
    { key: 'headCode', name: '头部代码', nameEn: 'Head code' },
    { key: 'bodyCode', name: '底部脚本', nameEn: 'Body scripts' },
  ];
  const defs = base.some((x) => x.key === 'visitsAdmin')
    ? base
    : [...base, { key: 'visitsAdmin', name: '统计清理', nameEn: 'Stats cleanup' }];
  let tab = defs[0].key;
  let isDirty = false;
  const hintFor = (key) => ({
    statsCode: t('codeStatsHint'), headCode: t('codeHeadHint'), bodyCode: t('codeBodyHint'),
  }[key] || '');
  const labelFor = (def) => pick(def, 'nameEn', 'name') || def.key;

  function draw() {
    const def = defs.find((x) => x.key === tab) || defs[0];
    const isVisits = def.key === 'visitsAdmin';
    box.innerHTML = `
      <div class="toolbar">${defs.map((x) => `<button class="chip ${x.key === tab ? 'active' : ''}" data-code-tab="${esc(x.key)}">${esc(labelFor(x))}</button>`).join('')}</div>
      ${isVisits
        ? `<div class="card codes-visits codes-card"><h3>${esc(t('visits'))}</h3>
            <div class="toolbar" style="margin:0 0 8px"><button class="btn" id="visits-clear">${esc(t('visitClear'))}</button></div>
            <div class="field-hint">${esc(t('visitClearHint'))}</div>
            <div id="codes-ips" style="margin-top:18px"></div>
          </div>`
        : `<div class="card codes-card"><div class="art-field">
            <label>${esc(labelFor(def))}</label>
            <textarea data-code="${esc(tab)}" rows="16" spellcheck="false">${esc(values[tab] || '')}</textarea>
            <div class="field-hint">${esc(hintFor(tab))}</div>
          </div></div>
          <div class="toolbar" style="margin-top:14px"><button class="btn primary" id="codes-save">${t('save')}</button></div>`}`;
    box.querySelectorAll('[data-code-tab]').forEach((b) => b.addEventListener('click', () => {
      if (isDirty && !confirm(t('discardLeave'))) return;
      if (isDirty) values = { ...saved };
      isDirty = false; tab = b.dataset.codeTab; draw();
    }));
    if (isVisits) {
      box.querySelector('#visits-clear')?.addEventListener('click', () => clearVisitStats(draw));
      renderAdminIps(box.querySelector('#codes-ips'));
      return;
    }
    box.querySelector('[data-code]').addEventListener('input', (e) => {
      values[e.target.dataset.code] = e.target.value;
      isDirty = true; setSaveState(t('unsaved'), 'warn');
    });
    document.getElementById('codes-save').addEventListener('click', async () => {
      try {
        setSaveState(t('saving'), '');
        const r = await api('/api/admin/codes', { method: 'PUT', body: JSON.stringify({ values }) });
        Object.assign(saved, r.values || values);
        values = { ...saved }; isDirty = false; setSaveState(t('codeSaved'), 'ok');
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }
  draw();
}

// ---------------- 版本更新提示 ----------------

function renderVersionBadge() {
  const v = String(session?.version || '');
  elSidebarVersion.innerHTML = `Intence v${esc(v)}${updateInfo?.available ? `<span class="version-dot" title="${esc(t('updateAvailable'))}"></span>` : ''}`;
}

function renderUpdateBanner(el) {
  if (!el) return;
  if (!updateInfo?.available) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = `<div class="update-banner">
    <span class="update-banner-dot"></span>
    <span>${esc(t('updateAvailable'))} · <strong>v${esc(updateInfo.latest)}</strong></span>
    <button class="btn-mini primary" id="ov-update-open">${esc(t('updateView'))}</button>
  </div>`;
  el.querySelector('#ov-update-open').addEventListener('click', openUpdateModal);
}

async function checkUpdates(force = false) {
  if (session?.user?.role !== 'admin') return;
  try {
    updateInfo = await api('/api/admin/update/check' + (force ? '?force=1' : ''));
  } catch (e) {
    updateInfo = { available: false, error: e.message, current: session.version, latest: '', body: '', url: '', publishedAt: '' };
  }
  renderVersionBadge();
  renderUpdateBanner(document.getElementById('ov-update'));
  return updateInfo;
}

/** 命令里只允许安全字符，避免把 Release tag 直接拼进 shell */
function upgradeCommand(u) {
  const tag = String(u?.tag || '').replace(/[^0-9A-Za-z._-]/g, '');
  return `bash /var/www/qingsongb2c/Intence/shared/self-update.sh --yes ${tag}`.trim();
}

function openUpdateModal() {
  if (session?.user?.role !== 'admin') return;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal update-modal">
    <div class="modal-head"><strong>${esc(t('updateCheck'))}</strong><button class="btn-mini" data-uclose>✕</button></div>
    <div class="update-body" data-ubody><div class="empty">${esc(t('loading'))}</div></div>
    <div class="modal-foot">
      <button class="btn-mini" data-urecheck>${esc(t('updateForce'))}</button>
      <button class="btn-mini primary" data-uopen hidden>${esc(t('updateOpenRelease'))}</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  const body = overlay.querySelector('[data-ubody]');
  let settings = { autoUpdate: false };
  let channel = { installed: false, running: false, status: null, request: null, log: '' };
  let upgrading = false;
  let pollTimer = null;
  let pollId = '';
  let pollStart = 0;

  function stopPoll() { if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; } }
  function close() { stopPoll(); overlay.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  document.addEventListener('keydown', onKey);
  overlay.querySelector('[data-uclose]').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  /** 轮询期间的进度视图：排队 / 执行中 / 服务重启中 / 成功 / 失败 */
  function showPhase(kind, text, st) {
    const fromTo = st && (st.from || st.to) ? t('updateFromTo', { from: st.from || '?', to: st.to || '?' }) : '';
    const log = st?.log ? `<pre class="update-log">${esc(st.log)}</pre>` : '';
    const spin = kind === 'success' || kind === 'failed' || kind === 'timeout' ? '' : '<span class="update-spin"></span>';
    const title = kind === 'success'
      ? t('updateApplyDone', { version: st?.to || updateInfo?.latest || '' })
      : kind === 'failed' ? t('updateApplyFailed', { error: '' }).replace(/[：:]\s*$/, '') : text;
    let extra = '';
    if (kind === 'success') {
      extra = `<button class="btn-mini primary" data-ureload>${esc(t('updateRefresh'))}</button>`;
    } else if (kind === 'failed') {
      extra = `<div class="hint error">${esc(text)}</div>
        ${st?.from ? `<div class="field-hint">${esc(t('updateRolledBack', { version: st.from }))}</div>` : ''}`;
    } else {
      extra = `<div class="hint">${esc(text)}</div>`;
    }
    body.innerHTML = `<div class="update-section update-progress">
      ${fromTo ? `<div class="update-meta"><div><span class="update-k">${esc(t('updateCurrent'))}</span><code>${esc(fromTo)}</code></div></div>` : ''}
      <div class="update-progress-head">${spin}<strong>${esc(title)}</strong></div>
      ${extra}${log}
    </div>`;
    body.querySelector('[data-ureload]')?.addEventListener('click', () => location.reload());
  }

  async function pollUpgrade() {
    pollTimer = null;
    const elapsed = Date.now() - pollStart;
    let st = null;
    try { st = await api('/api/admin/update/status'); } catch { st = null; }
    if (st) {
      channel = st;
      const s = st.status || null;
      if (s && s.state === 'success' && (!pollId || s.id === pollId)) return showPhase('success', '', s);
      if (s && s.state === 'failed' && (!pollId || s.id === pollId)) {
        return showPhase('failed', s.error || 'unknown', s);
      }
      if (s && s.state === 'running') showPhase('running', t('updateApplying'), s);
      // 排队阶段不要回放上一轮的日志，否则看起来像这次已经失败了
      else showPhase('queued', t('updateWaiting'), null);
    } else {
      // 服务正在切版本：接口短暂不可用属预期，继续等
      showPhase('restarting', t('updateRestarting'));
    }
    if (elapsed > 8 * 60 * 1000) return showPhase('timeout', t('updateFail'));
    pollTimer = setTimeout(pollUpgrade, 2500);
  }

  function draw() {
    if (upgrading) return;
    const u = updateInfo || {};
    const status = u.error
      ? `<div class="hint error">${esc(t('updateFail'))}：${esc(u.error)}</div>`
      : u.available
        ? `<div class="hint ok">${esc(t('updateAvailable'))} · v${esc(u.latest)}</div>`
        : `<div class="hint">${esc(t('updateUpToDate'))}</div>`;
    const canApply = Boolean(u.available && channel.installed);
    body.innerHTML = `
      <div class="update-meta">
        <div><span class="update-k">${esc(t('updateCurrent'))}</span><code>v${esc(session?.version || '')}</code></div>
        <div><span class="update-k">${esc(t('updateLatest'))}</span><code>${u.latest ? 'v' + esc(u.latest) : '—'}</code></div>
        ${u.publishedAt ? `<div><span class="update-k">${esc(t('updatePublished'))}</span><span>${esc(String(u.publishedAt).slice(0, 10))}</span></div>` : ''}
      </div>
      ${status}
      ${u.available ? `<div class="update-section">
        <h3>${esc(t('updateUpgradeTitle'))}</h3>
        ${canApply ? `<div class="update-apply"><button class="btn primary" data-uapply>${esc(t('updateApply'))}</button>
          <div class="field-hint">${esc(t('updateApplyHint'))}</div></div>` : ''}
        <div class="field-hint">${esc(canApply ? t('updateCmdHint') : t('updateChannelMissing'))}</div>
        <div class="slug-row"><input data-ucmd readonly value="${esc(upgradeCommand(u))}" /><button class="btn-mini" data-ucopy>${esc(t('copyUrl'))}</button></div>
      </div>` : ''}
      <div class="update-section">
        <h3>${esc(t('updateEntry'))}</h3>
        <div class="slug-row"><input data-uentry readonly value="${esc(session?.basePath ? session.basePath + '/' : '/')}" /><button class="btn-mini" data-uentrycopy>${esc(t('copyUrl'))}</button></div>
        <div class="field-hint">${esc(t('updateEntryHint'))}</div>
      </div>
      ${u.error ? '' : `<div class="update-section"><h3>${esc(t('updateNotes'))}</h3>${u.body ? renderMarkdown(u.body) : '<div class="field-hint">—</div>'}</div>`}
      <div class="update-section update-auto">
        <div class="art-checks"><label><input type="checkbox" data-auto ${settings.autoUpdate ? 'checked' : ''} /> ${esc(t('updateAuto'))}</label></div>
        <div class="field-hint">${esc(t('updateAutoHint'))}</div>
      </div>`;
    const openBtn = overlay.querySelector('[data-uopen]');
    openBtn.hidden = !u.url;
    openBtn.onclick = () => { if (u.url) window.open(u.url, '_blank', 'noopener'); };
    overlay.querySelector('[data-ucopy]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      try {
        await navigator.clipboard.writeText(overlay.querySelector('[data-ucmd]').value);
        btn.textContent = t('copyDone');
        setTimeout(() => { btn.textContent = t('copyUrl'); }, 1200);
      } catch { /* 剪贴板不可用时保持原样 */ }
    });
    overlay.querySelector('[data-uentrycopy]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      try {
        await navigator.clipboard.writeText(overlay.querySelector('[data-uentry]').value);
        btn.textContent = t('copyDone');
        setTimeout(() => { btn.textContent = t('copyUrl'); }, 1200);
      } catch { /* 剪贴板不可用时保持原样 */ }
    });
    overlay.querySelector('[data-auto]').addEventListener('change', async (e) => {
      try {
        settings = await api('/api/admin/update/settings', { method: 'PUT', body: JSON.stringify({ autoUpdate: e.target.checked }) });
        setSaveState(t('updateAutoSaved'), 'ok');
      } catch (err) {
        e.target.checked = !e.target.checked;
        setSaveState(err.message, 'err');
      }
    });
    const applyBtn = overlay.querySelector('[data-uapply]');
    if (applyBtn) applyBtn.addEventListener('click', async () => {
      const target = String(u.latest || '').trim();
      if (!target) return;
      if (!confirm(t('updateApplyConfirm', { version: target }))) return;
      upgrading = true;
      applyBtn.disabled = true;
      pollStart = Date.now();
      pollId = '';
      showPhase('queued', t('updateWaiting'));
      try {
        const r = await api('/api/admin/update/apply', { method: 'POST', body: JSON.stringify({ target }) });
        if (r?.error) throw new Error(r.error);
        pollId = r.id || '';
        stopPoll();
        pollTimer = setTimeout(pollUpgrade, 1200);
      } catch (e) {
        upgrading = false;
        draw();
        showPhase('failed', e.message);
      }
    });
  }

  draw();
  Promise.all([
    api('/api/admin/update/settings').catch(() => ({ autoUpdate: false })),
    api('/api/admin/update/status').catch(() => null),
  ]).then(([s, st]) => {
    if (s) settings = s;
    if (st) channel = st;
    // 打开时若上一次升级还在跑（页面刷新过），直接进进度视图继续轮询
    const stt = channel.status || null;
    if (channel.running || (channel.queued && stt && stt.state === 'running')) {
      upgrading = true;
      pollStart = Date.parse(stt?.startedAt || '') || Date.now();
      pollId = channel.request?.id || stt?.id || '';
      showPhase(stt?.state === 'running' ? 'running' : 'queued', t('updateWaiting'), stt);
      pollTimer = setTimeout(pollUpgrade, 1200);
    } else {
      draw();
    }
  });

  const recheck = overlay.querySelector('[data-urecheck]');
  recheck.addEventListener('click', async () => {
    if (upgrading) return;
    recheck.disabled = true;
    body.innerHTML = `<div class="empty">${esc(t('updateChecking'))}</div>`;
    await checkUpdates(true);
    draw();
    recheck.disabled = false;
  });
}

// ---------------- 启动 ----------------

/** 切后台语言：只重画界面文案，不动任何数据；写盘由「系统 → 后台设置」保存时完成 */
function setLang(next) {
  setLangValue(next === 'en' ? 'en' : 'zh');
  localStorage.setItem('intence-lang', lang);
  applyStaticI18n();
  renderProjectMenu();
  renderNav();
  refreshPendingCount();
  if (activeSlug) showItem(manifest.items.find((x) => x.slug === activeSlug));
}
document.getElementById('login-form').addEventListener('submit', doLogin);
document.getElementById('login-token-toggle').addEventListener('click', () => {
  toggleLoginMode(loginMode === 'token' ? 'password' : 'token');
});
document.getElementById('login-invite-toggle').addEventListener('click', () => {
  toggleLoginMode(loginMode === 'register' ? 'password' : 'register');
});
document.getElementById('login-mfa-back').addEventListener('click', () => {
  mfaToken = '';
  toggleLoginMode('password');
});
document.getElementById('overview-btn').addEventListener('click', () => { if (!dirty) renderOverview(); });
// 「当前项目」整块都可点回概览；里面的「概览」按钮自己已有处理，别重复触发
document.getElementById('project-card').addEventListener('click', (ev) => {
  if (ev.target.closest('#overview-btn')) return;
  if (dirty && !confirm(t('discardLeave'))) return;
  renderOverview();
});
elLogout.addEventListener('click', doLogout);
document.getElementById('security-btn').addEventListener('click', openSecurity);
elSidebarToggle.addEventListener('click', () => { localStorage.setItem(SIDEBAR_KEY, '1'); applySidebarState(); });
elSidebarReopen.addEventListener('click', () => { localStorage.removeItem(SIDEBAR_KEY); applySidebarState(); });
elSidebarVersion.addEventListener('click', openUpdateModal);

/** 侧栏菜单滚动条：平时透明，滚动或悬停时淡入浅色细条（样式见 #nav 的 scrollbar 规则） */
(function initNavScrollbar() {
  const nav = document.getElementById('nav');
  if (!nav) return;
  let timer = 0;
  nav.addEventListener('scroll', () => {
    nav.classList.add('is-scrolling');
    clearTimeout(timer);
    timer = setTimeout(() => nav.classList.remove('is-scrolling'), 900);
  }, { passive: true });
})();
elViewSite.addEventListener('click', () => {
  const url = viewSiteUrl();
  if (!url) return;
  window.open(url, '_blank', 'noopener');
});
elProjectCurrent.addEventListener('click', () => toggleProjectMenu(elProjectMenu.hidden));
elProjectMenuClose.addEventListener('click', closeProjectMenu);
elProjectImport.addEventListener('click', openProjectImport);
elProjectList.addEventListener('click', (e) => {
  const del = e.target.closest('[data-del]');
  if (del) { e.stopPropagation(); removeProject(del.dataset.del); return; }
  const item = e.target.closest('.project-item');
  if (item) switchProject(item.dataset.pid);
});
// 点外面 / Esc 收起下拉
document.addEventListener('click', (e) => {
  if (elProjectMenu.hidden) return;
  if (e.target.closest('#project-switch')) return;
  closeProjectMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !elProjectMenu.hidden) closeProjectMenu();
});
window.addEventListener('hashchange', () => {
  const slug = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (slug && slug !== activeSlug && manifest.items.some((x) => x.slug === slug && x.enabled)) navigate(slug);
});

/**
 * 首屏数据拿不到时的兜底界面。
 * 以前这里只往侧栏塞一行小字，主区还是白的 —— 看起来像「后台坏了」，
 * 实际只是接口没响应。现在给标题 + 原因 + 重试按钮，一眼能判断是网络问题。
 */
function showBootError(message) {
  const text = (message && message !== 'unauthorized') ? message : t('bootFailedHint');
  elNav.innerHTML = `<div class="hint error">${esc(text)}</div>`;
  elPanel.classList.remove('is-overview');
  elPanel.innerHTML = `
    <div class="panel-head"><h1>${esc(t('bootFailedTitle'))}</h1></div>
    <div class="hint error">${esc(text)}</div>
    <div class="boot-actions"><button class="btn primary" id="boot-reload" type="button">${esc(t('reloadPage'))}</button></div>`;
  const btn = document.getElementById('boot-reload');
  if (btn) btn.addEventListener('click', () => location.reload());
}

/** 首屏能拿到的项目信息：注入过的直接用，避免文章面板再等一次 /api/project */
function projectInfoFor() {
  if (projectCache) return Promise.resolve(projectCache);
  return api('/api/project').then((x) => (projectCache = x)).catch(() => null);
}

async function bootData() {
  // 单项目部署（线上）时服务端已把清单与项目信息注进 HTML：直接画，不再往返三次。
  // 多项目本机切换时注入的是默认项目，project.id 对不上就走下面正常流程。
  if (bootState?.manifest && bootState?.project && bootState.project.id === currentProject) {
    document.documentElement.dataset.boot = 'inline';
    manifest = bootState.manifest;
    currentProjectInfo = projectCache = bootState.project;
    applyBrand(currentProjectInfo?.brand || null);
    renderProjectMenu();
    applyStaticI18n();
    renderNav();
    refreshPendingCount();
    const slug = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (slug && manifest.items.some((x) => x.slug === slug && x.enabled)) navigate(slug);
    else renderOverview();
    return;
  }
  // 概览与 manifest/project 并行取数；带 hash 直达其他面板时不预取，避免浪费一次请求
  const overviewP = location.hash ? null : api('/api/admin/overview').catch(() => null);
  try {
    [manifest, currentProjectInfo] = await Promise.all([
      api('/api/manifest'),
      api('/api/project'),
    ]);
    projectCache = currentProjectInfo;
    applyBrand(currentProjectInfo?.brand || null);
    renderProjectMenu();
    applyStaticI18n();
    renderNav();
    refreshPendingCount();
    const slug = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (slug && manifest.items.some((x) => x.slug === slug && x.enabled)) navigate(slug);
    else renderOverview(await overviewP);
  } catch (e) {
    // 401 已由 api() 拉起登录框，这里再画错误页会把登录界面盖掉
    if (e.message !== 'unauthorized') showBootError(e.message);
  }
}

(async function main() {
  try {
    // 首屏直出命中时省掉 /api/session 这一次往返
    session = bootState?.session || await api('/api/session');
    authMode = session.authMode || (session.authRequired ? 'password' : 'none');
    // 有用户表默认用户名密码；首次安装走一次性密钥向导（不再需要 ADMIN_TOKEN）
    loginMode = session.setupRequired ? 'setup' : 'password';
    if (!currentProject || !session.projects.some((p) => p.id === currentProject)) {
      currentProject = session.defaultProject || session.projects[0]?.id || '';
    }
    applyStaticI18n();
    elLogout.hidden = !session.authRequired;
    // 账号安全只在启用登录时有意义；本机免登录模式不显示（没有账号可绑）
    document.getElementById('security-btn').hidden = !session.authRequired;
    // 本机没启用登录时匿名会话已是 admin；线上首次安装必须建完管理员才能用
    if (session.authRequired && session.setupRequired) {
      applyLoginChrome();
      showLogin();
      return;
    }
    if (session.authRequired && !session.authenticated) { applyLoginChrome(); showLogin(); return; }
    bootData();
    checkUpdates();
  } catch (e) {
    if (e.message !== 'unauthorized') showBootError(e.message);
  }
})();
