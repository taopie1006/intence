/**
 * upload.mjs —— 图片上传的唯一实现。
 *
 * 文章编辑器的「粘贴 / 选图 / 封面上传」和媒体库的「上传」共用这个函数，
 * 不允许再写第二套落盘逻辑。图片在前端已压缩成 data URL，这里只做校验与写盘。
 *
 * 两种落盘方式：
 * 1) 默认（老项目）：写项目 uploadDir，文件名带时间戳后缀，URL 为相对路径；
 * 2) uploadCdn（主机图床模式）：直接写主机 OLS docRoot 下的目录，URL 为完整 CDN 地址。
 *    位图统一压成 WebP 且尽量沿用原文件名；svg / gif / ico 与 favicon / logo 原样保留、不改名。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const KEEP_EXT = new Set(['svg', 'gif', 'ico']);
const RASTER = new Set(['png', 'jpg', 'jpeg', 'webp', 'avif', 'bmp', 'tif', 'tiff']);

function parseImage(item, i) {
  const m = String(item?.data || '').match(/^data:image\/([a-z0-9+.-]+);base64,(.+)$/i);
  if (!m) throw new Error(`第 ${i + 1} 张：仅支持图片 data URL`);
  const bytes = Buffer.from(m[2], 'base64');
  if (!bytes.length || bytes.length > 4 * 1024 * 1024) throw new Error('图片不能超过 4 MB');
  const mime = m[1].toLowerCase();
  return { bytes, mimeExt: mime === 'svg+xml' ? 'svg' : mime === 'jpeg' ? 'jpg' : mime };
}

function cleanName(value, fallback = 'image') {
  return String(value || fallback)
    .replace(/^.*[\\/]/, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || fallback;
}

function extOf(value) {
  const m = String(value || '').match(/\.([a-z0-9]+)$/i);
  return m ? m[1].toLowerCase() : '';
}

/** 同名不同内容时才加 -2 / -3；同名同内容直接复用原 URL */
function uniquePath(dir, base, ext, bytes) {
  const digest = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  for (let n = 1; n <= 99; n++) {
    const name = `${base}${n === 1 ? '' : '-' + n}.${ext}`;
    const abs = path.join(dir, name);
    if (!fs.existsSync(abs)) return { abs, name, digest };
    if (crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex').slice(0, 12) === digest) {
      return { abs, name, digest, same: true };
    }
  }
  throw new Error('同名文件过多，请换个文件名');
}

function writeAtomic(abs, bytes) {
  fs.mkdirSync(path.dirname(abs), { recursive: true, mode: 0o755 });
  const tmp = `${abs}.intence-${process.pid}-${Date.now().toString(36)}`;
  try {
    fs.writeFileSync(tmp, bytes, { mode: 0o644 });
    fs.renameSync(tmp, abs);
    // 服务账号 umask 可能是 0027，显式放开读权限，保证 CDN 静态直出可读
    fs.chmodSync(abs, 0o644);
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* 已 rename */ }
  }
}

/** 主机图床模式：原名 WebP 化，特殊文件原样；返回与老模式一致的 { urls, url, files } */
async function writeCdnImages(cfg, images) {
  const root = path.resolve(String(cfg.root || ''));
  if (!cfg.root) throw new Error('uploadCdn.root 未配置');
  const prefix = String(cfg.prefix || '').replace(/\/+$/, '') + '/';
  const subdir = String(cfg.subdir || '').replace(/^\/+|\/+$/g, '');
  const dir = path.resolve(root, subdir);
  if (dir !== root && !dir.startsWith(root + path.sep)) throw new Error('非法上传目录');
  const maxWidth = Number(cfg.maxWidth) || 1600;
  const quality = Number(cfg.quality) || 80;

  let sharp = null;
  const needSharp = images.some((item) => {
    const ext = extOf(item?.name) || parseImage(item, 0).mimeExt;
    return !KEEP_EXT.has(ext) && !/favicon|logo/i.test(String(item?.name || ''));
  });
  if (needSharp) {
    try { sharp = (await import('sharp')).default; }
    catch { /* 主机没装 sharp 时退回原图，不阻断上传 */ }
  }

  const urls = [];
  const files = [];
  for (let i = 0; i < images.length; i++) {
    const item = images[i] || {};
    const { bytes, mimeExt } = parseImage(item, i);
    const rawName = String(item.name || 'image').replace(/^.*[\\/]/, '');
    const base = cleanName(rawName);
    const origExt = extOf(rawName) || mimeExt;
    const keep = KEEP_EXT.has(origExt) || /favicon|logo/i.test(base) || origExt === 'webp' || !RASTER.has(origExt);
    let ext = origExt;
    let out = bytes;
    if (!keep) {
      let converted = false;
      if (sharp) {
        try {
          out = await sharp(bytes).rotate().resize({ width: maxWidth, withoutEnlargement: true, fit: 'inside' })
            .webp({ quality }).toBuffer();
          converted = true;
        } catch { /* 解码失败就原样写，避免丢图 */ }
      }
      ext = converted ? 'webp' : mimeExt;
    }
    const target = uniquePath(dir, base, ext, out);
    if (!target.same) writeAtomic(target.abs, out);
    files.push(target.abs);
    const rel = path.relative(root, target.abs).split(path.sep).join('/');
    urls.push(`${prefix}${rel}`);
  }
  return { urls, url: urls[0], files };
}

/**
 * @param {object} cfg { uploadDir, uploadPrefix?, uploadCdn? }
 * @param {Array<{name?:string, data:string}>} images data:image/...;base64,...
 * @param {Date} [now] 便于测试注入时间
 * @returns {Promise<{urls:string[], url:string, files:string[]}>}
 */
export async function writeImages({ uploadDir, uploadPrefix = '/wp-content/uploads/', uploadCdn = null }, images, now = new Date()) {
  const list = Array.isArray(images) ? images : [];
  if (!list.length) throw new Error('没有待上传的图片');
  if (list.length > 60) throw new Error('一次最多 60 张图片');
  if (uploadCdn) return writeCdnImages(uploadCdn, list);
  if (!uploadDir) throw new Error('该项目未配置 uploadDir，不能上传图片');

  const ym = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
  const baseDir = path.resolve(uploadDir, ym);
  fs.mkdirSync(baseDir, { recursive: true, mode: 0o755 });
  const stamp = now.getTime().toString(36);
  const urls = [];
  const files = [];

  for (let i = 0; i < list.length; i++) {
    const item = list[i] || {};
    const m = String(item.data || '').match(/^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,(.+)$/i);
    if (!m) throw new Error(`第 ${i + 1} 张：仅支持 png/jpg/webp/gif/svg`);
    const bytes = Buffer.from(m[2], 'base64');
    if (!bytes.length || bytes.length > 4 * 1024 * 1024) throw new Error('图片不能超过 4 MB');
    const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase().replace('svg+xml', 'svg');
    const base = String(item.name || 'image')
      .replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '-').slice(0, 60) || 'image';
    const filename = `${base}-${stamp}-${i.toString(36)}.${ext}`;
    const abs = path.join(baseDir, filename);
    if (path.dirname(abs) !== baseDir) throw new Error('非法文件名');
    fs.writeFileSync(abs, bytes, { mode: 0o644 });
    // 服务账号 umask 可能是 0027，writeFileSync 的 mode 会被压成 640，OLS 的 nobody worker 读不到（403）
    fs.chmodSync(abs, 0o644);
    files.push(abs);
    urls.push(`${uploadPrefix}${ym}/${filename}`);
  }
  return { urls, url: urls[0], files };
}
