/**
 * products.mjs —— 联盟产品数据层：读写项目的 products 目录。
 *
 * 支持两种真实数据格式：
 * - housescenery：src/data/products/*.json，每个文件是一个产品数组，按品牌/联盟计划分文件（22 文件、2500+ 条）
 * - qingsong：src/data/products.ts 里的 export const PRODUCTS: Product[] = [...]，单文件 2 条
 * 设计要点：
 * - 读：合并目录下所有 *.json（跳 dropped/ 与 dropped 文件）或读 TS 里的数组；每条记录带 _file 标明来源
 * - 写：按 _file 分组写回，保留每个文件原有的字段集合与顺序（不在编辑里的字段原样保留）；
 *   TS 文件只替换 const 数组字面量，类型定义/注释/其他导出不动
 * - 新增：_file 为空时写到主文件（目录模式默认 products.json，TS 模式就是该 TS 文件），slug 必填唯一
 * - 删除：从来源文件移除
 */

import fs from 'node:fs';
import path from 'node:path';
import { readLiteral, replaceLiteral, writeTextAtomic } from './tsdata.mjs';
import { parseRows, pick, splitList } from './import.mjs';

const DROP = /\.dropped\.json$/i;

/** 从项目配置解析 productsDir（绝对路径原样；相对路径按 dataDir 解析，与 taxonomy 一致） */
export function productsDirFor(project, baseDir) {
  const dir = project?.productsDir;
  if (!dir) return '';
  if (path.isAbsolute(dir)) return dir;
  const dataDir = path.isAbsolute(project.dataDir || 'data') ? project.dataDir : path.resolve(baseDir, project.dataDir || 'data');
  return path.resolve(dataDir, dir);
}

export function createProducts({ dir, file, varName = 'PRODUCTS', mainFile = 'products.json' }) {
  if (!dir && !file) return null;
  const jsonFileMode = Boolean(file) && file.toLowerCase().endsWith('.json');
  const tsMode = Boolean(file) && !jsonFileMode;
  const primary = file ? path.basename(file) : mainFile;

  // 后台首屏取完会在空闲时逐页预取，读一次就缓存；文件变动由签名失效。
  let readCache = null, readSig = null;
  function signature() {
    try {
      if (file) {
        const st = fs.statSync(file);
        return `${file}:${st.size}:${Math.round(st.mtimeMs)}`;
      }
      return files(true).map((f) => {
        const st = fs.statSync(path.join(dir, f));
        return `${f}:${st.size}:${Math.round(st.mtimeMs)}`;
      }).join('|');
    } catch { return null; }
  }

  function files(includeDropped = false) {
    if (file) return [path.basename(file)];
    if (!dir) return [];
    return fs.readdirSync(dir)
      .filter((f) => f.endsWith('.json') && (includeDropped || !DROP.test(f)))
      .sort();
  }

  function readFresh() {
    if (jsonFileMode) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const rows = Array.isArray(data) ? data : (data[varName] || []);
      if (!Array.isArray(rows)) throw new Error(`${path.basename(file)} 里的产品不是数组`);
      return { products: rows.map((p) => ({ ...p, _file: path.basename(file) })), dir: '', files: files(), file, varName };
    }
    if (tsMode) {
      const text = fs.readFileSync(file, 'utf8');
      const data = readLiteral(text, varName);
      if (!Array.isArray(data)) throw new Error(`${path.basename(file)} 里的 const ${varName} 不是数组`);
      return { products: data.map((p) => ({ ...p, _file: path.basename(file) })), dir: '', files: files(), file, varName };
    }
    const products = [];
    for (const f of files()) {
      const full = path.join(dir, f);
      let data;
      try { data = JSON.parse(fs.readFileSync(full, 'utf8')); }
      catch (e) { throw new Error(`读取产品文件失败 ${f}: ${e.message}`); }
      if (!Array.isArray(data)) continue;
      for (const p of data) products.push({ ...p, _file: f });
    }
    return { products, dir, files: files() };
  }

  function read() {
    const sig = signature();
    if (sig && readSig === sig && readCache) return { ...readCache, products: readCache.products.slice() };
    const val = readFresh();
    readCache = val; readSig = sig;
    return { ...val, products: val.products.slice() };
  }

  /** 全量写回：按 _file 分组，组内记录去掉 _file 后写回；保留各文件原有字段顺序 */
  function write(products) {
    if (!Array.isArray(products)) throw new Error('产品列表必须是数组');
    readCache = null; readSig = null;
    const groups = new Map();
    const seen = new Set();
    for (const p of products) {
      const slug = String(p?.slug || '').trim();
      if (!slug) throw new Error('产品 slug 必填');
      if (seen.has(slug)) throw new Error(`产品 slug 重复: ${slug}`);
      seen.add(slug);
      const file = String(p._file || primary);
      // 防目录穿越：文件名不能带路径分隔符
      if (/[\\/]/.test(file)) throw new Error(`非法产品文件名: ${file}`);
      if (tsMode && file !== primary) throw new Error(`TS 产品只能写回 ${primary}，收到 ${file}`);
      if (!groups.has(file)) groups.set(file, []);
      const clean = { ...p };
      delete clean._file;
      // 去掉前端可能附加的临时字段
      delete clean._new;
      groups.get(file).push(clean);
    }
    // 单 JSON 文件模式：保持 { PRODUCTS: [...] } 或纯数组两种既有格式
    if (jsonFileMode) {
      if (groups.size > 1 || (groups.size === 1 && !groups.has(primary))) {
        throw new Error(`产品只能写回 ${primary}`);
      }
      const rows = groups.get(primary) || [];
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const out = Array.isArray(data) ? rows : { ...data, [varName]: rows };
      fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n', 'utf8');
      return products.length;
    }
    // TS 模式：只替换 const 数组，保留类型定义、注释和其他导出
    if (tsMode) {
      const rows = groups.get(primary) || [];
      writeTextAtomic(file, replaceLiteral(fs.readFileSync(file, 'utf8'), varName, rows));
      return products.length;
    }
    // 先写已存在文件，再写新文件；原子替换避免半写
    for (const [file, rows] of groups) {
      const full = path.join(dir, file);
      const tmp = full + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(rows, null, 2) + '\n', 'utf8');
      fs.renameSync(tmp, full);
    }
    // 清空了的产品文件保留为空数组（不删文件）
    for (const f of files()) {
      if (groups.has(f)) continue;
      const full = path.join(dir, f);
      const tmp = full + '.tmp';
      fs.writeFileSync(tmp, '[]\n', 'utf8');
      fs.renameSync(tmp, full);
    }
    return products.length;
  }

  /**
   * 导入 CSV / JSON：按 slug 合并，已存在的只覆盖非空字段，其余字段原样保留。
   * 新行按品牌沿用现有品牌 JSON 文件，找不到品牌才落到主文件。
   * @param {string} text CSV（带表头）或 JSON 数组
   * @param {{snapshot?:Function}} opts 保存前给旧行打快照
   */
  function importText(text, { snapshot } = {}) {
    const incoming = parseRows(text);
    if (!incoming.length) throw new Error('没有可导入的产品');
    const existing = read().products;
    const bySlug = new Map(existing.map((p) => [String(p?.slug || ''), p]));
    const brandFile = new Map();
    for (const p of existing) {
      const brand = String(p?.brand || p?.campaign || '');
      if (brand && !brandFile.has(brand)) brandFile.set(brand, String(p?._file || primary));
    }
    const known = files();
    let added = 0, updated = 0;
    for (const row of incoming) {
      const slug = String(pick(row, ['slug', 'productSlug']) || '').trim();
      if (!slug) throw new Error(`导入行缺少 slug：${JSON.stringify(row).slice(0, 120)}`);
      const name = pick(row, ['name', 'title', 'productName']);
      const brand = pick(row, ['brand', 'platform', 'campaign']);
      const categories = pick(row, ['categories', 'category']);
      const givenFile = String(row?._file || '').trim();
      const target = known.includes(givenFile) ? givenFile : (brand && brandFile.get(String(brand))) || primary;
      const old = bySlug.get(slug);
      if (old) {
        const next = { ...old };
        if (name !== undefined) next.name = String(name);
        if (brand !== undefined) {
          if ('brand' in old) next.brand = String(brand);
          if ('platform' in old) next.platform = String(brand);
        }
        if (categories !== undefined) next.categories = splitList(categories);
        // 常用字段即使老产品里没有也要写入（CSV 新增列的情况）
        const common = ['price', 'affiliate_url', 'image_url', 'image', 'summary', 'description', 'campaign', 'impact_id', 'officialUrl'];
        for (const k of Object.keys(row)) {
          if (['slug', 'productSlug', 'name', 'title', 'productName', 'brand', 'platform', 'categories', 'category', '_file', '_new'].includes(k)) continue;
          if (String(row[k] ?? '').trim() === '') continue;
          if (!(k in old) && !common.includes(k)) continue;
          next[k] = row[k];
        }
        if (snapshot) snapshot('products', slug, JSON.stringify(old, null, 2));
        existing[existing.indexOf(old)] = next;
        bySlug.set(slug, next);
        updated++;
      } else {
        const product = { slug, name: name !== undefined ? String(name) : slug, brand: brand !== undefined ? String(brand) : '' };
        for (const k of Object.keys(row)) {
          if (['slug', 'productSlug', 'name', 'title', 'productName', 'brand', 'platform', 'categories', 'category', '_file', '_new'].includes(k)) continue;
          product[k] = row[k];
        }
        if (categories !== undefined) product.categories = splitList(categories);
        product._file = target;
        existing.push(product);
        bySlug.set(slug, product);
        added++;
      }
    }
    write(existing);
    return { imported: incoming.length, added, updated, total: existing.length };
  }

  function describe() {
    if (jsonFileMode) return { source: 'json', kind: 'products', file, varName, files: 1 };
    return tsMode
      ? { source: 'ts', kind: 'products', file, varName, files: 1 }
      : { source: 'file', kind: 'products', dir, files: files().length, mainFile };
  }

  return { read, write, importText, describe, dir, file };
}
