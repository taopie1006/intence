/**
 * admin-ui.mjs —— 后台自身的界面配置（按项目一套，存 <dataDir>/admin-ui.json）。
 *
 * 为什么不放别处：
 * - projects.local.json 的 brand 块在主机 shared/ 下，归 root，后台进程写不进去；
 * - site.json 是前台数据，后台的外观不能反过来污染前台。
 * 所以单独一个文件，跟着项目数据目录走，随项目备份/迁移。
 *
 * 三块内容，对应「系统 → 后台设置」面板：
 * - lang  ：后台界面语言（zh / en），跟前台语言无关；留空 = 跟随浏览器默认
 * - login ：登录页模式（center / split）、登录页 logo、split 右侧图
 * - style ：后台自己的配色与字体（跟「外观 → 样式」同结构，留空 = 沿用前台样式）
 */

import fs from 'node:fs';
import path from 'node:path';
import { writeTextAtomic } from './tsdata.mjs';
import { normalizeTheme } from './appearance.mjs';

export const LOGIN_MODES = ['center', 'split'];
export const DEFAULT_LOGIN = { mode: 'center', logo: '', image: '' };
/** 后台界面语言；空字符串表示没设过，前端按浏览器/上次选择兜底 */
export const ADMIN_LANGS = ['zh', 'en'];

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
export function cleanLang(v) {
  const s = String(v ?? '').trim();
  return ADMIN_LANGS.includes(s) ? s : '';
}

/**
 * 后台样式与「外观 → 样式」同结构，直接复用那套清洗（8 个语义色 + 字体栈 + Google 字体）。
 * 注意要先把旧别名 color / font 剥掉：那套兼容回退是给前台历史数据用的，
 * 后台这边「清空主色 = 沿用前台」，留着别名会让清空后又自己长回来。
 */
export function normalizeAdminStyle(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return normalizeTheme({
    colors: src.colors,
    fontBody: src.fontBody,
    fontHeading: src.fontHeading,
    googleFont: src.googleFont,
  });
}

export function normalizeAdminUi(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const login = src.login && typeof src.login === 'object' ? src.login : {};
  return {
    lang: cleanLang(src.lang),
    login: {
      mode: cleanMode(login.mode),
      logo: cleanImage(login.logo),
      image: cleanImage(login.image),
    },
    style: normalizeAdminStyle(src.style),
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
  /**
   * 按块合并写入：{ lang?, login?, style? }。
   * 兼容旧调用——直接给 { mode, logo, image } 时当作 login 的补丁，
   * 这样老面板 / 老脚本写进来的形状不会把语言和样式抹掉。
   */
  function write(patch) {
    const cur = read();
    const p = patch && typeof patch === 'object' ? patch : {};
    const loginPatch = (p.login && typeof p.login === 'object')
      ? p.login
      : (['mode', 'logo', 'image'].some((k) => k in p) ? p : null);
    const stylePatch = p.style && typeof p.style === 'object' ? p.style : null;
    const next = normalizeAdminUi({
      lang: 'lang' in p ? p.lang : cur.lang,
      login: loginPatch ? { ...cur.login, ...loginPatch } : cur.login,
      style: stylePatch
        ? { ...cur.style, ...stylePatch, colors: { ...cur.style.colors, ...(stylePatch.colors || {}) } }
        : cur.style,
    });
    writeTextAtomic(file, JSON.stringify(next, null, 2) + '\n');
    return next;
  }
  return { file, read, write };
}
