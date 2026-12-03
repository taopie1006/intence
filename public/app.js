/* Intence 前端：清单驱动的菜单 + 已接通数据类型的增删改 */
import { renderMarkdown } from './md.js';
window.renderMarkdown = renderMarkdown;

const GROUP_ORDER = ['当前项目', '内容', '外观', '系统'];
const GROUP_ORDER_EN = ['Current project', 'Content', 'Appearance', 'System'];

const I18N = {
  zh: {
    brand: 'Intence', project: '当前项目', currentProject: '青松跨境B2C',
    connected: '已接入数据', notConnected: '未接入数据',
    selectItem: '从左边选一项', selectHint: '已接通的数据类型可以在这里直接增删改，保存写回数据文件。',
    loading: '加载中…', save: '保存', saved: '已保存', saving: '保存中…',
    add: '新增', delete: '删除', edit: '编辑', cancel: '取消', confirm: '确认',
    target: '来源', fields: '字段', slugTip: '内部标识，用于定位与直达链接',
    // 文章
    newArticle: '新建文章', refresh: '刷新', filterTitleSlug: '筛选标题或 slug',
    saveLocal: '保存', publish: '发布', update: '更新', savedLocal: '已保存到本地（前台即时生效）',
    backList: '返回列表', source: '源码', preview: '预览',
    articleTitle: '标题', articleSlug: 'slug（即 URL）', slugHint: '按标题生成',
    description: '摘要（留空自动取正文前 120 字）', image: '封面图路径（可空）',
    body: '正文 Markdown（不含 frontmatter）', pubDate: '发布时间（UTC+8）', updatedDate: '更新时间（可空）',
    category: '主类目', categories: '附加类目', tags: '标签（逗号分隔）',
    selectCategory: '选择类目…', searchCategory: '输入关键字筛选类目…', noCategoryMatch: '无匹配类目',
    selectedCategories: '已选附加类目', removeCategory: '移除',
    keywords: '关键词（逗号分隔）', author: '作者', seoTitle: 'SEO 标题（可空）',
    sidebar: '显示侧栏', draftFlag: '存为草稿（不生成前台页面）',
    status: '状态', statePublished: '已发布', stateDraft: '草稿', stateLocal: '本地',
    hasDraft: '有草稿', noArticles: '没有文章', genSlug: '按标题生成',
    modeLocalHint: '本地模式：保存即写入项目 md 文件，前台 pnpm dev 即时生效，不走 GitHub。',
    modeGithubHint: '线上模式：保存草稿后点「发布」提交 GitHub，CI 构建后约 2–4 分钟生效。',
    // 评论
    statusAll: '全部', statusPending: '待审核', statusApproved: '已通过', statusSpam: '垃圾',
    approve: '通过', spam: '标垃圾', reply: '回复', replyPlaceholder: '以站长身份回复…',
    page: '页面', who: '访客', content: '内容', date: '时间', status: '状态', actions: '操作',
    noComments: '没有符合条件的评论',
    // 联盟
    linkSlug: '标识', title: '标题', note: '备注', url: '链接', clicks: '点击',
    search: '搜索', import: '导入', importHint: '粘贴 JSON 或 CSV，合并导入',
    addLink: '加一行', saveAll: '保存全部', unsaved: '有未保存的修改',
    // 跳转
    from: '来源路径', to: '目标', code: '状态码', hits: '命中',
    addRedirect: '新增跳转',
    // 404
    path: '路径', count: '次数', last: '最近', clearOld: '清理 180 天前',
    // 登录
    password: '密码', login: '登录', loginHint: '输入后台密码', loginError: '密码错误', logout: '退出',
  },
  en: {
    brand: 'Intence', project: 'Project', currentProject: 'Qingsong B2C',
    connected: 'Connected', notConnected: 'Not connected',
    selectItem: 'Pick an item', selectHint: 'Connected data types can be edited here and saved back to the data file.',
    loading: 'Loading…', save: 'Save', saved: 'Saved', saving: 'Saving…',
    add: 'Add', delete: 'Delete', edit: 'Edit', cancel: 'Cancel', confirm: 'Confirm',
    target: 'Source', fields: 'Fields', slugTip: 'Internal id, used for routing and direct links',
    newArticle: 'New article', refresh: 'Refresh', filterTitleSlug: 'Filter by title or slug',
    saveLocal: 'Save', publish: 'Publish', update: 'Update', savedLocal: 'Saved locally (live on front-end)',
    backList: 'Back to list', source: 'Source', preview: 'Preview',
    articleTitle: 'Title', articleSlug: 'Slug (URL)', slugHint: 'Generate from title',
    description: 'Summary (auto from body if empty)', image: 'Cover image path (optional)',
    body: 'Body Markdown (no frontmatter)', pubDate: 'Publish date (UTC+8)', updatedDate: 'Updated date (optional)',
    category: 'Main category', categories: 'Extra categories', tags: 'Tags (comma separated)',
    selectCategory: 'Select a category…', searchCategory: 'Type to filter categories…', noCategoryMatch: 'No match',
    selectedCategories: 'Selected extra categories', removeCategory: 'Remove',
    keywords: 'Keywords (comma separated)', author: 'Author', seoTitle: 'SEO title (optional)',
    sidebar: 'Show sidebar', draftFlag: 'Save as draft (no front-end page)',
    status: 'Status', statePublished: 'Published', stateDraft: 'Draft', stateLocal: 'Local',
    hasDraft: 'Has draft', noArticles: 'No articles', genSlug: 'Generate from title',
    modeLocalHint: 'Local mode: save writes the md file directly, front-end updates instantly.',
    modeGithubHint: 'Online mode: save draft then publish to GitHub, live in ~2-4 min.',
    statusAll: 'All', statusPending: 'Pending', statusApproved: 'Approved', statusSpam: 'Spam',
    approve: 'Approve', spam: 'Spam', reply: 'Reply', replyPlaceholder: 'Reply as site owner…',
    page: 'Page', who: 'Visitor', content: 'Content', date: 'Date', status: 'Status', actions: 'Actions',
    noComments: 'No comments match this filter',
    linkSlug: 'Slug', title: 'Title', note: 'Note', url: 'URL', clicks: 'Clicks',
    search: 'Search', import: 'Import', importHint: 'Paste JSON or CSV to merge',
    addLink: 'Add row', saveAll: 'Save all', unsaved: 'Unsaved changes',
    from: 'From path', to: 'To', code: 'Code', hits: 'Hits',
    addRedirect: 'Add redirect',
    path: 'Path', count: 'Count', last: 'Last', clearOld: 'Clear older than 180 days',
    password: 'Password', login: 'Log in', loginHint: 'Enter admin password', loginError: 'Wrong password', logout: 'Log out',
  },
};

let lang = localStorage.getItem('intence-lang') === 'en' ? 'en' : 'zh';
let manifest = { items: [] };
let session = { authRequired: false, authenticated: true, projects: [], defaultProject: '' };
let currentProject = localStorage.getItem('intence-project') || '';
let currentProjectInfo = null;
let activeSlug = null;
let dirty = false;

const elNav = document.getElementById('nav');
const elPanel = document.getElementById('panel');
const elWelcome = document.getElementById('welcome');
const elPill = document.getElementById('conn-pill');
const elLogout = document.getElementById('logout-btn');
const elOverlay = document.getElementById('login-overlay');
const elProjectSelect = document.getElementById('project-select');
const elProjectName = document.getElementById('project-name');
const elProjectPath = document.getElementById('project-path');

function t(key) { return I18N[lang][key] ?? key; }
function pick(obj, enKey, zhKey) { return lang === 'en' ? (obj[enKey] || obj[zhKey]) : obj[zhKey]; }
function kindLabel(kind) {
  const map = lang === 'en'
    ? { json: 'JSON', md: 'MD', 'json-list': 'List', 'json-tree': 'Tree' }
    : { json: 'JSON', md: 'MD', 'json-list': '列表', 'json-tree': '树' };
  return map[kind] || String(kind).toUpperCase();
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function applyStaticI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  elPill.textContent = t('connected');
  elLogout.textContent = t('logout');
  document.querySelectorAll('.lang-btn').forEach((b) => b.classList.toggle('active', b.dataset.lang === lang));
  document.getElementById('login-title').textContent = t('login');
  document.getElementById('login-hint').textContent = t('loginHint');
  document.getElementById('login-password').placeholder = t('password');
  document.getElementById('login-submit').textContent = t('login');
  if (currentProjectInfo) {
    elProjectName.textContent = lang === 'en' ? (currentProjectInfo.nameEn || currentProjectInfo.name) : currentProjectInfo.name;
    elProjectPath.textContent = currentProjectInfo.id + ' · ' + (currentProjectInfo.note || '');
  }
}

// ---------------- 项目切换 ----------------

function renderProjectSelect() {
  const projects = session.projects || [];
  if (!projects.length) return;
  if (!projects.some((p) => p.id === currentProject)) currentProject = session.defaultProject || projects[0].id;
  elProjectSelect.innerHTML = projects.map((p) =>
    `<option value="${esc(p.id)}" ${p.id === currentProject ? 'selected' : ''}>${esc(lang === 'en' ? (p.nameEn || p.name) : p.name)}</option>`
  ).join('');
}
async function switchProject(id) {
  if (dirty && !confirm(lang === 'en' ? 'Discard unsaved changes?' : '有未保存的修改，确定切换项目吗？')) {
    elProjectSelect.value = currentProject;
    return;
  }
  currentProject = id;
  localStorage.setItem('intence-project', id);
  dirty = false;
  activeSlug = null;
  await bootData();
}

// ---------------- 登录 ----------------

function showLogin(msg) {
  elOverlay.hidden = false;
  document.getElementById('login-error').textContent = msg || '';
}
async function doLogin(e) {
  e.preventDefault();
  const password = document.getElementById('login-password').value;
  const res = await fetch('/api/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  if (res.ok) {
    session.authenticated = true;
    elOverlay.hidden = true;
    bootData();
  } else {
    document.getElementById('login-error').textContent = t('loginError');
  }
}
async function doLogout() {
  await fetch('/api/logout', { method: 'POST' });
  session.authenticated = false;
  elPanel.hidden = true;
  elWelcome.hidden = false;
  elNav.innerHTML = '';
  showLogin();
}

// ---------------- 菜单 ----------------

function renderNav() {
  const items = manifest.items.filter((x) => x.enabled);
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
    return `<div class="group"><div class="group-title">${esc(name)}</div>${rows}</div>`;
  }).join('');
  elNav.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.slug));
  });
}

function navigate(slug) {
  if (dirty && !confirm(lang === 'en' ? 'Discard unsaved changes?' : '有未保存的修改，确定离开吗？')) return;
  activeSlug = slug;
  dirty = false;
  elNav.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.slug === slug));
  if (location.hash !== `#${slug}`) history.replaceState(null, '', `#${slug}`);
  const item = manifest.items.find((x) => x.slug === slug);
  showItem(item);
}

function showItem(item) {
  if (!item) return;
  elWelcome.hidden = true;
  elPanel.hidden = false;
  const name = lang === 'en' ? (item.nameEn || item.name) : item.name;
  elPanel.innerHTML = `
    <div class="panel-head">
      <h1>${esc(name)}</h1>
      <span class="slug" title="${t('slugTip')}">${esc(item.slug)}</span>
      <span class="kind">${kindLabel(item.kind)}</span>
      <span class="save-state" id="save-state"></span>
    </div>
    <div class="hint">${esc(t('selectHint'))}<span class="source">${t('target')}: <code>${esc(item.api || item.source || '—')}</code></span></div>
    <div id="editor"><div class="empty">${t('loading')}</div></div>`;
  loadEditor(item);
}

function setSaveState(text, tone) {
  const el = document.getElementById('save-state');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'save-state ' + (tone || '');
}

function withProject(url) {
  if (!currentProject || !url.startsWith('/api/')) return url;
  if (url === '/api/session' || url === '/api/login' || url === '/api/logout') return url;
  return url + (url.includes('?') ? '&' : '?') + 'project=' + encodeURIComponent(currentProject);
}
async function api(url, options = {}) {
  const res = await fetch(withProject(url), {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (res.status === 401) { showLogin(); throw new Error('unauthorized'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function loadEditor(item) {
  const box = document.getElementById('editor');
  try {
    switch (item.slug) {
      case 'content-articles': return renderArticles(box, await api('/api/admin/articles'));
      case 'content-comments': return renderComments(box, await api('/api/admin/comments'));
      case 'content-affiliate': return renderLinks(box, await api('/api/admin/links'));
      case 'system-redirects': return renderRedirects(box, await api('/api/admin/redirects'));
      case 'system-notfounds': return renderNotFounds(box, await api('/api/admin/notfounds'));
      default: box.innerHTML = `<div class="empty">${t('notConnected')}</div>`;
    }
  } catch (e) {
    if (e.message !== 'unauthorized') box.innerHTML = `<div class="hint error">${esc(e.message)}</div>`;
  }
}

// ---------------- 文章 ----------------

let ART_MODE = 'preview';
let ART_CURRENT = null;

function artNow() {
  const d = new Date(Date.now() + 8 * 3600000);
  return d.toISOString().slice(0, 19) + '+08:00';
}
function artParse(md) {
  const text = String(md || '').replace(/^\uFEFF/, '');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) throw new Error('缺少 frontmatter');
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
  const order = ['title', 'description', 'pubDate', 'updatedDate', 'category', 'categories', 'tags', 'keywords', 'seoTitle', 'image', 'author', 'sidebar', 'draft'];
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

async function renderArticles(box, data) {
  let articles = data.articles.slice();
  let query = '';
  const projectInfo = await api('/api/project');
  const mode = projectInfo.articles?.mode || 'github';
  const isLocal = mode === 'local';
  let taxonomy = { categories: [], tags: [] };
  try { taxonomy = await api('/api/taxonomy'); } catch { /* 没配类目也能用，退化成自由输入 */ }
  // 编辑态：主类目（单选）与附加类目（多选）共用这份数据
  let extraCats = [];

  function drawList() {
    const shown = query ? articles.filter((a) => (a.title + a.slug).toLowerCase().includes(query.toLowerCase())) : articles;
    box.innerHTML = `
      <div class="toolbar">
        <button class="btn-mini primary" id="art-new">+ ${t('newArticle')}</button>
        <button class="btn-mini" id="art-refresh">${t('refresh')}</button>
        <input class="search" id="art-search" placeholder="${t('filterTitleSlug')}" value="${esc(query)}" />
        <span class="count">${shown.length} / ${articles.length}</span>
      </div>
      <div class="hint">${t(isLocal ? 'modeLocalHint' : 'modeGithubHint')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('articleTitle')}</th><th>slug</th><th>${t('category')}</th><th>${t('pubDate')}</th><th>${t('status')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${shown.map((a) => `
        <tr data-slug="${esc(a.slug)}">
          <td>${esc(a.title)}</td>
          <td><code>${esc(a.slug)}</code></td>
          <td>${esc(a.category || '')}</td>
          <td class="nowrap">${esc(String(a.pubDate || '').slice(0, 10))}</td>
          <td>${a.source === 'repo' ? `<span class="badge">${t('statePublished')}</span>` : `<span class="status status-pending">${t('stateDraft')}</span>`}${a.hasDraft ? ' <span class="badge">' + t('hasDraft') + '</span>' : ''}</td>
          <td class="nowrap actions">
            <button class="btn-mini" data-act="edit">${t('edit')}</button>
            <button class="btn-mini danger" data-act="del">${t('delete')}</button>
          </td>
        </tr>`).join('')}</tbody></table></div>`;
    const search = document.getElementById('art-search');
    search.addEventListener('input', () => {
      query = search.value;
      const pos = search.selectionStart;
      drawList();
      const s2 = document.getElementById('art-search');
      s2.focus(); s2.setSelectionRange(pos, pos);
    });
    document.getElementById('art-new').addEventListener('click', () => openEditor(null));
    document.getElementById('art-refresh').addEventListener('click', async () => {
      articles = (await api('/api/admin/articles')).articles;
      drawList();
    });
    box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      const slug = b.closest('tr').dataset.slug;
      if (b.dataset.act === 'edit') openEditor(slug);
      else if (confirm(`${t('delete')} ${slug}?`)) {
        try {
          await api('/api/admin/articles', { method: 'DELETE', body: JSON.stringify({ slug }) });
          articles = articles.filter((a) => a.slug !== slug);
          setSaveState(t('saved'), 'ok');
          drawList();
        } catch (e) { setSaveState(e.message, 'err'); }
      }
    }));
  }

  async function openEditor(slug) {
    let md = '', source = 'none', draft = null;
    if (slug) {
      const r = await api('/api/admin/articles?slug=' + encodeURIComponent(slug));
      md = r.md; source = r.source; draft = r.draft;
    } else {
      md = artMakeMd({ title: '', description: '', pubDate: artNow(), category: '', categories: [], tags: [], keywords: [], author: '', sidebar: true, draft: false }, '');
    }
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
    box.innerHTML = `
      <div class="art-head">
        <button class="btn-mini" id="art-back">← ${t('backList')}</button>
        <span class="spacer"></span>
        ${isLocal ? '' : `<button class="btn-mini" id="art-publish">${ART_CURRENT.draft?.publishedAt ? t('update') : t('publish')}</button>`}
        <button class="btn-mini primary" id="art-save">${t('saveLocal')}</button>
      </div>
      <div class="art-grid">
        <div class="art-main">
          <div class="card art-fields">
            <div class="art-field"><label>${t('articleTitle')}</label><input id="a-title" value="${esc(d.title || '')}" /></div>
            <div class="art-field"><label>${t('articleSlug')}</label><div class="slug-row"><input id="a-slug" value="${esc(ART_CURRENT.slug)}" /><button class="btn-mini" id="a-gen">${t('slugHint')}</button></div></div>
            <div class="art-field"><label>${t('description')}</label><textarea id="a-desc" rows="3">${esc(d.description || '')}</textarea></div>
            <div class="art-field"><label>${t('image')}</label><input id="a-image" value="${esc(d.image || '')}" /></div>
          </div>
          <div class="card art-body-card">
            <div class="art-body-head">
              <div class="art-modes">
                <button class="chip ${ART_MODE === 'preview' ? 'active' : ''}" data-mode="preview">${t('preview')}</button>
                <button class="chip ${ART_MODE === 'source' ? 'active' : ''}" data-mode="source">${t('source')}</button>
              </div>
            </div>
            <textarea id="a-body" class="art-body-input" style="display:${ART_MODE === 'source' ? 'block' : 'none'}" spellcheck="false">${esc(ART_CURRENT.body)}</textarea>
            <div id="a-preview" class="art-preview" style="display:${ART_MODE === 'preview' ? 'block' : 'none'}"></div>
          </div>
        </div>
        <aside class="art-side">
          <div class="card art-fields">
            <div class="art-field"><label>${t('pubDate')}</label><input id="a-pubdate" value="${esc(d.pubDate || '')}" /></div>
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
            <div class="art-field"><label>${t('author')}</label><input id="a-author" value="${esc(d.author || '')}" /></div>
            <div class="art-field"><label>${t('seoTitle')}</label><input id="a-seotitle" value="${esc(d.seoTitle || '')}" /></div>
            <div class="art-checks">
              <label><input type="checkbox" id="a-sidebar" ${d.sidebar !== false ? 'checked' : ''} /> ${t('sidebar')}</label>
              <label><input type="checkbox" id="a-draft" ${d.draft === true ? 'checked' : ''} /> ${t('draftFlag')}</label>
            </div>
          </div>
        </aside>
      </div>`;

    document.getElementById('art-back').addEventListener('click', () => { if (dirty && !confirm(t('unsaved') + '?')) return; dirty = false; drawList(); });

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
    document.getElementById('art-save').addEventListener('click', doSave);
    const pub = document.getElementById('art-publish');
    if (pub) pub.addEventListener('click', doPublish);
    artRefreshPreview();

    function artRefreshPreview() {
      const el = document.getElementById('a-preview');
      if (!el || ART_MODE !== 'preview') return;
      const md = document.getElementById('a-body').value.trim();
      el.innerHTML = md ? (window.renderMarkdown ? window.renderMarkdown(md) : '<pre>' + esc(md) + '</pre>') : `<div class="empty small">${esc(t('body'))}</div>`;
    }
    function collectMd() {
      const split = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
      const data = {
        title: document.getElementById('a-title').value.trim(),
        description: document.getElementById('a-desc').value.trim(),
        pubDate: document.getElementById('a-pubdate').value.trim(),
        category: document.getElementById('a-category').value.trim(),
        categories: getExtraCats(),
        tags: getTags(),
        keywords: split(document.getElementById('a-keywords').value),
        author: document.getElementById('a-author').value.trim(),
        sidebar: document.getElementById('a-sidebar').checked,
        draft: document.getElementById('a-draft').checked,
      };
      const updated = document.getElementById('a-updated').value.trim();
      if (updated) data.updatedDate = updated;
      const img = document.getElementById('a-image').value.trim();
      if (img) data.image = img;
      const seo = document.getElementById('a-seotitle').value.trim();
      if (seo) data.seoTitle = seo;
      const body = document.getElementById('a-body').value;
      return artMakeMd(data, body);
    }
    async function doSave() {
      const slug = document.getElementById('a-slug').value.trim();
      if (!slug) { setSaveState('slug 不能为空', 'err'); return; }
      try {
        setSaveState(t('saving'), '');
        const r = await api('/api/admin/articles', { method: 'POST', body: JSON.stringify({ slug, md: collectMd(), sha: ART_CURRENT.draft?.publishedSha || '' }) });
        ART_CURRENT.slug = slug;
        setSaveState(isLocal ? t('savedLocal') : t('saved'), 'ok');
        const msg = isLocal ? t('savedLocal') : t('saved');
        articles = (await api('/api/admin/articles')).articles;
        dirty = false;
        // 保持编辑器打开，提示保存成功
        alert(msg);
      } catch (e) { setSaveState(e.message, 'err'); }
    }
    async function doPublish() {
      const slug = document.getElementById('a-slug').value.trim();
      if (!slug) { setSaveState('slug 不能为空', 'err'); return; }
      if (!confirm(`${t('publish')} ${slug}? CI 构建后约 2–4 分钟生效。`)) return;
      try {
        await api('/api/admin/articles', { method: 'POST', body: JSON.stringify({ slug, md: collectMd(), sha: ART_CURRENT.draft?.publishedSha || '' }) });
        const r = await api('/api/admin/articles/publish', { method: 'POST', body: JSON.stringify({ slug, overwrite: Boolean(ART_CURRENT.draft?.publishedAt) }) });
        setSaveState(t('saved') + ' · ' + (r.url || slug), 'ok');
        alert(r.unchanged ? '内容与仓库一致，无需提交' : `已提交：${r.url}，CI 构建后生效`);
        articles = (await api('/api/admin/articles')).articles;
        dirty = false;
      } catch (e) { setSaveState(e.message, 'err'); alert(e.message); }
    }
  }

  drawList();
}

// ---------------- 评论 ----------------

async function renderComments(box, data) {
  let status = 'all';
  const boxEl = box;
  async function refresh() {
    const d = await api('/api/admin/comments?status=' + status);
    draw(d.comments);
  }
  function draw(comments) {
    const filters = [['all', 'statusAll'], ['pending', 'statusPending'], ['approved', 'statusApproved'], ['spam', 'statusSpam']];
    if (!comments.length) {
      boxEl.innerHTML = `<div class="toolbar">${filters.map(([v, k]) => `<button class="chip ${status === v ? 'active' : ''}" data-status="${v}">${t(k)}</button>`).join('')}</div>
        <div class="card"><div class="empty small">${t('noComments')}</div></div>`;
    } else {
      boxEl.innerHTML = `<div class="toolbar">${filters.map(([v, k]) => `<button class="chip ${status === v ? 'active' : ''}" data-status="${v}">${t(k)}</button>`).join('')}<span class="count">${comments.length}</span></div>
        <div class="card"><table class="data-table"><thead><tr>
          <th>${t('page')}</th><th>${t('who')}</th><th>${t('content')}</th><th>${t('date')}</th><th>${t('status')}</th><th>${t('actions')}</th>
        </tr></thead><tbody>${comments.map((c) => `
          <tr data-key="${esc(c.key)}">
            <td><code>${esc(c.slug)}</code></td>
            <td>${esc(c.name)}${c.isAdmin ? ' <span class="badge">站长</span>' : ''}<div class="sub">${esc(c.email || '')}</div></td>
            <td><div class="comment-body">${esc(c.content)}</div>${c.reply_to ? '<div class="sub">↳ 回复</div>' : ''}</td>
            <td class="nowrap">${esc(String(c.created || '').slice(0, 16).replace('T', ' '))}</td>
            <td><span class="status status-${esc(c.status)}">${t('status' + c.status.charAt(0).toUpperCase() + c.status.slice(1))}</span></td>
            <td class="nowrap actions">
              ${c.status !== 'approved' ? `<button class="btn-mini" data-act="approve">${t('approve')}</button>` : ''}
              ${c.status !== 'spam' ? `<button class="btn-mini" data-act="spam">${t('spam')}</button>` : ''}
              <button class="btn-mini" data-act="reply">${t('reply')}</button>
              <button class="btn-mini danger" data-act="delete">${t('delete')}</button>
            </td>
          </tr>`).join('')}</tbody></table></div>`;
    }
    boxEl.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', () => { status = b.dataset.status; refresh(); }));
    boxEl.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => onCommentAction(b)));
  }
  async function onCommentAction(btn) {
    const tr = btn.closest('tr');
    const key = tr.dataset.key;
    const act = btn.dataset.act;
    if (act === 'delete' && !confirm(lang === 'en' ? 'Delete this comment?' : '确定删除这条评论？')) return;
    let body = { key, action: act };
    if (act === 'reply') {
      const content = prompt(t('replyPlaceholder'));
      if (!content) return;
      body.content = content;
    }
    try {
      await api('/api/admin/comments', { method: 'POST', body: JSON.stringify(body) });
      setSaveState(t('saved'), 'ok');
      await refresh();
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  draw(data.comments);
}

// ---------------- 联盟链接 ----------------

async function renderLinks(box, data) {
  let rows = Object.entries(data.links).map(([slug, v]) => ({ slug, title: v.title || '', note: v.note || '', url: v.url || '' }));
  const clicks = data.clicks || {};
  let query = '';

  function draw() {
    const shown = query ? rows.filter((r) => (r.slug + r.title + r.url).toLowerCase().includes(query.toLowerCase())) : rows;
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="link-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini" id="link-add">+ ${t('addLink')}</button>
        <button class="btn-mini" id="link-import">${t('import')}</button>
        <button class="btn primary" id="link-save" ${dirty ? '' : 'disabled'}>${t('saveAll')}</button>
        <span class="count">${shown.length} / ${rows.length}</span>
      </div>
      <div class="card"><table class="data-table editable"><thead><tr>
        <th>${t('linkSlug')}</th><th>${t('title')}</th><th>${t('note')}</th><th>${t('url')}</th><th>${t('clicks')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${shown.map((r, i) => `
        <tr data-idx="${rows.indexOf(r)}">
          <td><input data-f="slug" value="${esc(r.slug)}" /></td>
          <td><input data-f="title" value="${esc(r.title)}" /></td>
          <td><input data-f="note" value="${esc(r.note)}" /></td>
          <td><input data-f="url" value="${esc(r.url)}" class="wide" /></td>
          <td class="nowrap">${clicks[r.slug] || 0}</td>
          <td><button class="btn-mini danger" data-del="${rows.indexOf(r)}">${t('delete')}</button></td>
        </tr>`).join('')}</tbody></table></div>`;
    bind();
  }
  function bind() {
    const search = document.getElementById('link-search');
    search.addEventListener('input', () => { query = search.value; const pos = search.selectionStart; draw(); const s2 = document.getElementById('link-search'); s2.focus(); s2.setSelectionRange(pos, pos); });
    document.getElementById('link-add').addEventListener('click', () => { rows.push({ slug: '', title: '', note: '', url: '' }); markDirty(); draw(); });
    document.getElementById('link-import').addEventListener('click', () => {
      const text = prompt(t('importHint'));
      if (!text) return;
      api('/api/admin/links/import', { method: 'POST', body: JSON.stringify({ text, format: text.trim().startsWith('{') ? 'json' : 'csv' }) })
        .then(() => api('/api/admin/links')).then((d) => { rows = Object.entries(d.links).map(([slug, v]) => ({ slug, title: v.title || '', note: v.note || '', url: v.url || '' })); setSaveState(t('saved'), 'ok'); draw(); })
        .catch((e) => setSaveState(e.message, 'err'));
    });
    document.getElementById('link-save').addEventListener('click', save);
    box.querySelectorAll('input[data-f]').forEach((inp) => inp.addEventListener('input', () => {
      const idx = Number(inp.closest('tr').dataset.idx);
      rows[idx][inp.dataset.f] = inp.value;
      markDirty();
      document.getElementById('link-save').disabled = false;
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      rows.splice(Number(b.dataset.del), 1); markDirty(); draw();
    }));
  }
  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); }
  async function save() {
    const obj = {};
    for (const r of rows) {
      const slug = r.slug.trim();
      if (!slug) { setSaveState(lang === 'en' ? 'Empty slug' : '标识不能为空', 'err'); return; }
      obj[slug] = { title: r.title.trim(), note: r.note.trim(), url: r.url.trim() };
    }
    async function submit(force) {
      setSaveState(t('saving'), '');
      const res = await api('/api/admin/links', { method: 'PUT', body: JSON.stringify({ links: obj, force }) });
      dirty = false;
      setSaveState(t('saved') + ' · ' + res.count, 'ok');
      document.getElementById('link-save').disabled = true;
    }
    try {
      await submit(false);
    } catch (e) {
      if (/骤降/.test(e.message) && confirm(lang === 'en'
        ? `Amount dropped sharply (${e.message}). Delete that many anyway?`
        : `${e.message}。确定要继续删除吗？`)) {
        try { await submit(true); } catch (e2) { setSaveState(e2.message, 'err'); }
      } else { setSaveState(e.message, 'err'); }
    }
  }
  draw();
}

// ---------------- 跳转规则 ----------------

async function renderRedirects(box, data) {
  let rules = data.redirects.slice();
  function draw() {
    box.innerHTML = `
      <div class="toolbar"><button class="btn-mini" id="red-add">+ ${t('addRedirect')}</button><span class="count">${rules.length}</span></div>
      <div class="card"><table class="data-table editable"><thead><tr>
        <th>${t('from')}</th><th>${t('to')}</th><th>${t('code')}</th><th>${t('hits')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${rules.map((r, i) => `
        <tr data-idx="${i}">
          <td><input data-f="from" value="${esc(r.from)}" /></td>
          <td><input data-f="to" value="${esc(r.to)}" class="wide" /></td>
          <td><input data-f="code" type="number" value="${esc(r.code)}" class="tiny" /></td>
          <td class="nowrap">${r.hits}</td>
          <td><button class="btn-mini primary" data-save="${i}">${t('save')}</button> <button class="btn-mini danger" data-del="${i}">${t('delete')}</button></td>
        </tr>`).join('')}</tbody></table></div>`;
    box.querySelectorAll('input[data-f]').forEach((inp) => inp.addEventListener('input', () => {
      rules[Number(inp.closest('tr').dataset.idx)][inp.dataset.f] = inp.value;
    }));
    box.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', async () => {
      const r = rules[Number(b.dataset.save)];
      try {
        await api('/api/admin/redirects', { method: 'PUT', body: JSON.stringify(r) });
        setSaveState(t('saved'), 'ok');
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const r = rules[Number(b.dataset.del)];
      if (!confirm(`${t('delete')} ${r.from}?`)) return;
      try {
        await api('/api/admin/redirects', { method: 'DELETE', body: JSON.stringify({ from: r.from }) });
        rules.splice(Number(b.dataset.del), 1);
        setSaveState(t('saved'), 'ok');
        draw();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    document.getElementById('red-add').addEventListener('click', () => {
      rules.push({ from: '', to: '', code: 301, hits: 0 });
      draw();
      const rows = box.querySelectorAll('tbody tr');
      rows[rows.length - 1]?.scrollIntoView({ block: 'nearest' });
    });
  }
  draw();
}

// ---------------- 404 记录 ----------------

async function renderNotFounds(box, data) {
  let items = data.notfounds.slice();
  function draw() {
    box.innerHTML = `
      <div class="toolbar"><button class="btn-mini" id="nf-clear">${t('clearOld')}</button><span class="count">${items.length}</span></div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('path')}</th><th>${t('count')}</th><th>${t('last')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${items.map((r, i) => `
        <tr><td><code>${esc(r.path)}</code></td><td>${r.count}</td><td class="nowrap">${esc(String(r.last || '').slice(0, 16).replace('T', ' '))}</td>
        <td><button class="btn-mini danger" data-del="${i}">${t('delete')}</button></td></tr>`).join('')}</tbody></table></div>`;
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const r = items[Number(b.dataset.del)];
      try {
        await api('/api/admin/notfounds', { method: 'POST', body: JSON.stringify({ path: r.path }) });
        items.splice(Number(b.dataset.del), 1);
        setSaveState(t('saved'), 'ok');
        draw();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    document.getElementById('nf-clear').addEventListener('click', async () => {
      if (!confirm(lang === 'en' ? 'Clear old 404 records?' : '确定清理 180 天前的记录？')) return;
      try {
        const res = await api('/api/admin/notfounds', { method: 'POST', body: JSON.stringify({ action: 'clear-old' }) });
        setSaveState(t('saved') + ' · -' + res.removed, 'ok');
        items = await api('/api/admin/notfounds').then((d) => d.notfounds);
        draw();
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }
  draw();
}

// ---------------- 启动 ----------------

function setLang(next) {
  lang = next;
  localStorage.setItem('intence-lang', lang);
  applyStaticI18n();
  renderProjectSelect();
  renderNav();
  if (activeSlug) showItem(manifest.items.find((x) => x.slug === activeSlug));
}
document.querySelectorAll('.lang-btn').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
document.getElementById('login-form').addEventListener('submit', doLogin);
elLogout.addEventListener('click', doLogout);
elProjectSelect.addEventListener('change', (e) => switchProject(e.target.value));
window.addEventListener('hashchange', () => {
  const slug = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (slug && slug !== activeSlug && manifest.items.some((x) => x.slug === slug && x.enabled)) navigate(slug);
});

async function bootData() {
  try {
    [manifest, currentProjectInfo] = await Promise.all([
      api('/api/manifest'),
      api('/api/project'),
    ]);
    renderProjectSelect();
    applyStaticI18n();
    renderNav();
    const slug = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (slug && manifest.items.some((x) => x.slug === slug && x.enabled)) navigate(slug);
  } catch (e) {
    if (e.message !== 'unauthorized') elNav.innerHTML = `<div class="hint error">${esc(e.message)}</div>`;
  }
}

(async function main() {
  try {
    session = await api('/api/session');
    if (!currentProject || !session.projects.some((p) => p.id === currentProject)) {
      currentProject = session.defaultProject || session.projects[0]?.id || '';
    }
    applyStaticI18n();
    if (session.authRequired && !session.authenticated) { showLogin(); return; }
    bootData();
  } catch (e) {
    elNav.innerHTML = `<div class="hint error">${esc(e.message)}</div>`;
  }
})();
