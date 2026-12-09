/**
 * admin-ui.mjs —— 后台自身的界面配置（按项目一套，存 <dataDir>/admin-ui.json）。
 *
 * 为什么不放别处：
 * - projects.local.json 的 brand 块在主机 shared/ 下，归 root，后台进程写不进去；
 * - site.json 是前台数据，后台的外观不能反过来污染前台。
 * 所以单独一个文件，跟着项目数据目录走，随项目备份/迁移。
 *
 * 目前只有登录页一项：模式（center / split）、登录页 logo、split 右侧图。
 */

import fs from 'node:fs';
import path from 'node:path';
import { writeTextAtomic } from './tsdata.mjs';

export const LOGIN_MODES = ['center', 'split'];
export const DEFAULT_LOGIN = { mode: 'center', logo: '', image: '' };

/**
 * Intence 自带标记：一个圆角方块 + 内嵌方框描边。
 * 直接以 HTML 片段写进页面（登录卡片 / 顶栏），不加载任何外部图片。
 * 颜色走后台的 --accent / --on-accent，换品牌色时跟着变。
 */
const MARK_PATHS = '<rect class="bm-bg" width="32" height="32" rx="9" fill="#2f6fed"/>'
  + '<rect x="9.75" y="9.75" width="12.5" height="12.5" rx="3.5" fill="none" stroke="#fff" stroke-width="2.6" opacity=".92"/>';
export function logoSvg(className = '', attrs = '') {
  return `<svg class="${className}" viewBox="0 0 32 32" aria-hidden="true" focusable="false"${attrs}>${MARK_PATHS}</svg>`;
}
/** 标签页图标：同一份标记转成 data URI（浏览器只认 URL，不发请求） */
export const DEFAULT_ICON_HREF = 'data:image/svg+xml,'
  + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' + MARK_PATHS + '</svg>');

/** 图片地址：允许 http(s) / 站内绝对路径 / data:image，拒绝伪协议与超长字符串 */
const IMAGE_OK = /^(https?:\/\/|\/|data:image\/)/i;
export function cleanImage(v) {
  const s = String(v ?? '').trim();
  if (!s || s.length > 2000) return '';
  return IMAGE_OK.test(s) ? s : '';
}
export function cleanMode(v) {
  const s = String(v ?? '').trim();
  return LOGIN_MODES.includes(s) ? s : DEFAULT_LOGIN.mode;
}

export function normalizeAdminUi(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const login = src.login && typeof src.login === 'object' ? src.login : {};
  return {
    login: {
      mode: cleanMode(login.mode),
      logo: cleanImage(login.logo),
      image: cleanImage(login.image),
    },
  };
}

/** 没有文件 / 文件坏了都返回默认值：登录页不能因为配置读不出来就打不开 */
export function createAdminUi({ dataDir }) {
  const dir = path.isAbsolute(String(dataDir || 'data')) ? String(dataDir) : path.resolve(process.cwd(), dataDir || 'data');
  const file = path.join(dir, 'admin-ui.json');
  function read() {
    try { return normalizeAdminUi(JSON.parse(fs.readFileSync(file, 'utf8'))); }
    catch { return normalizeAdminUi(null); }
  }
  function write(values) {
    const next = normalizeAdminUi({ login: { ...read().login, ...(values || {}) } });
    writeTextAtomic(file, JSON.stringify(next, null, 2) + '\n');
    return next;
  }
  return { file, read, write };
}
