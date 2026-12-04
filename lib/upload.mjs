/**
 * upload.mjs —— 图片上传的唯一实现。
 *
 * 文章编辑器的「粘贴 / 选图 / 封面上传」和媒体库的「上传」共用这个函数，
 * 不允许再写第二套落盘逻辑。图片在前端已压缩成 data URL，这里只做校验与写盘。
 */

import fs from 'node:fs';
import path from 'node:path';

/**
 * @param {object} cfg { uploadDir: 绝对路径, uploadPrefix?: URL 前缀 }
 * @param {Array<{name?:string, data:string}>} images data:image/...;base64,...
 * @param {Date} [now] 便于测试注入时间
 * @returns {{urls:string[], url:string, files:string[]}}
 */
export function writeImages({ uploadDir, uploadPrefix = '/wp-content/uploads/' }, images, now = new Date()) {
  const list = Array.isArray(images) ? images : [];
  if (!list.length) throw new Error('没有待上传的图片');
  if (list.length > 60) throw new Error('一次最多 60 张图片');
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
    files.push(abs);
    urls.push(`${uploadPrefix}${ym}/${filename}`);
  }
  return { urls, url: urls[0], files };
}
