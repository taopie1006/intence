/* Intence core/dom：后台静态 DOM 引用。物理搬运自 app.js，未改逻辑。
   模块脚本在 body 末尾加载，执行时 DOM 已就绪。 */
export const elNav = document.getElementById('nav');
export const elPanel = document.getElementById('panel');
export const elPill = document.getElementById('conn-pill');
/** 顶栏右侧的后台语言标签：只显示当前值，切换在「系统 → 后台设置」 */
export const elLangPill = document.getElementById('lang-pill');
export const elLogout = document.getElementById('logout-btn');
export const elOverlay = document.getElementById('login-overlay');
export const elProjectSwitch = document.getElementById('project-switch');
export const elProjectCurrent = document.getElementById('project-current');
export const elProjectCurrentName = document.getElementById('project-current-name');
export const elProjectMenu = document.getElementById('project-menu');
export const elProjectList = document.getElementById('project-list');
export const elProjectMenuClose = document.getElementById('project-menu-close');
export const elProjectImport = document.getElementById('project-import');
export const elProjectName = document.getElementById('project-name');
export const elProjectPath = document.getElementById('project-path');
export const elSidebarToggle = document.getElementById('sidebar-toggle');
export const elSidebarReopen = document.getElementById('sidebar-reopen');
export const elViewSite = document.getElementById('view-site');
export const elSidebarVersion = document.getElementById('sidebar-version');
export const elBrandFavicon = document.getElementById('brand-favicon');
export const elBrandMark = document.getElementById('brand-mark');
export const elBrandHome = document.getElementById('brand-home');
export const elBrandHomeName = document.getElementById('brand-home-name');
export const elTabFavicon = document.getElementById('tab-favicon');
