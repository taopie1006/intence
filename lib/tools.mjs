/**
 * tools.mjs —— 工具目录数据层：直接读写项目的 src/data/tools.ts。
 *
 * tools.ts 是「固定样板 + 纯 JSON 数据」的组合：
 *   样板 = 头部注释 + Tool interface + 尾部导出与工具函数；
 *   数据 = categoryTree（分类树）、featuredSlugs、tools（工具目录 90 条）。
 * Intence 只改数据部分，样板由本文件按模板重新生成，保证 TS 语法永远正确。
 *
 * 注意：首页精选 Tab（featuredTabs）硬编码在 qingsong 的 index.astro 里，**不属于
 * 工具目录数据**，这里不读不写不生成（信息架构里也没有「首页精选」这一项）。
 */

import fs from 'node:fs';
import path from 'node:path';

/** 从 text 里 start 位置开始的 `{` 或 `[` 找到配对括号（跳过字符串字面量），返回切片 */
function bracketSlice(text, start) {
  const open = text[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inStr = null;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  throw new Error('括号不配对，tools.ts 可能被改坏了');
}

/** 定位 `const NAME ... =` 后面的数据字面量并 JSON.parse */
function extractJson(text, name) {
  const m = text.match(new RegExp(`const\\s+${name}\\s*:[^=]*=\\s*`));
  if (!m) return undefined;
  const at = text.indexOf(m[0]) + m[0].length;
  return JSON.parse(bracketSlice(text, at));
}

export function createTools({ toolsFile }) {
  const file = path.resolve(toolsFile);
  const jsonMode = file.toLowerCase().endsWith('.json');

  function read() {
    if (jsonMode) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const categoryTree = data.CATEGORY_TREE;
      const tools = data.TOOLS;
      const featuredSlugs = data.FEATURED_SLUGS || [];
      if (!Array.isArray(tools) || !tools.length) throw new Error('tools.json 里没解析到工具数据');
      if (!categoryTree || typeof categoryTree !== 'object' || Array.isArray(categoryTree)) throw new Error('tools.json 里没解析到分类树');
      return { categoryTree, featuredSlugs, tools };
    }
    const text = fs.readFileSync(file, 'utf8');
    const categoryTree = extractJson(text, 'categoryTree');
    const tools = extractJson(text, 'tools');
    const featuredSlugs = extractJson(text, 'featuredSlugs');
    if (!Array.isArray(tools) || !tools.length) throw new Error('tools.ts 里没解析到工具数据');
    if (!categoryTree || typeof categoryTree !== 'object') throw new Error('tools.ts 里没解析到分类树');
    return { categoryTree, featuredSlugs: featuredSlugs || [], tools };
  }

  const HEADER = `/**
 * tools.ts — 精选建站资源工具目录（数据 + 类型 + 访问函数）
 * 本文件由 Intence 后台自动生成，请勿手改；数据在后台「工具」里维护。
 * 来源：原站 tools.json；每条工具有官方 / 联盟 / 本站点评三条链接，
 * 后台选定「前台生效链接」后写入 href，前台卡片只跳这一条。图标在 public/tools/。
 */

export interface Tool {
  slug: string;
  name: string;
  tagline: string;
  startPrice: string;
  freeTier: string;
  categories: string[];
  icon: string;
  /** 卡片实际跳转链接：由三条链接里「前台生效链接」选中的那条写入 */
  href: string;
  /** 链接性质：review=站内点评页，affiliate=联盟链接，official=官网 */
  hrefType: "review" | "affiliate" | "official";
  /** 官方链接（备用） */
  officialUrl?: string;
  /** 联盟链接（备用；可填完整链接或 /goto/<slug>/ 短链） */
  affiliateUrl?: string;
  /** 本站点评页面（备用；站内路径） */
  reviewUrl?: string;
  /** 后台记录的前台生效类型，与 hrefType 一致 */
  linkType?: "review" | "affiliate" | "official";
  /** 联盟短链 slug（由 affiliateUrl 的 /goto/ 路径自动派生） */
  affiliateSlug?: string;
}
`;

  const FOOTER = `
export const CATEGORY_TREE = categoryTree;
export const FEATURED_SLUGS = featuredSlugs;
export const TOOLS = tools;

export const getTool = (slug: string) => tools.find((t) => t.slug === slug);

/**
 * 转化位（首页精选等）只在当前生效链接就是联盟链接时，才换成联盟短链；
 * 其余情况保持 href 不变，避免覆盖后台选定的「前台生效链接」。
 */
export const withAffiliateLink = (tool: Tool): Tool =>
  tool.hrefType === "affiliate" && tool.affiliateSlug
    ? { ...tool, href: \`/goto/\${tool.affiliateSlug}/\`, hrefType: "affiliate" }
    : tool;
`;

  /** 保存前的数据校验；err 时抛错 */
  function validate({ categoryTree, featuredSlugs, tools }) {
    if (typeof categoryTree !== 'object' || !categoryTree || Array.isArray(categoryTree)) throw new Error('分类树必须是对象');
    const slugs = new Set();
    for (const t of tools) {
      if (!t.slug || String(t.slug).trim() !== t.slug) throw new Error(`工具 slug 非法（须非空且首尾无空格）：${t.slug || '(空)'}`);
      if (slugs.has(t.slug)) throw new Error(`工具 slug 重复：${t.slug}`);
      slugs.add(t.slug);
      if (!t.name) throw new Error(`工具 ${t.slug} 缺少 name`);
      if (!Array.isArray(t.categories)) throw new Error(`工具 ${t.slug} 的 categories 必须是数组`);
      if (!['review', 'affiliate', 'official'].includes(t.hrefType)) throw new Error(`工具 ${t.slug} 的 hrefType 必须是 review/affiliate/official`);
    }
    if (!Array.isArray(featuredSlugs)) throw new Error('featuredSlugs 必须是数组');
    for (const s of featuredSlugs) {
      if (!slugs.has(s)) throw new Error(`featuredSlugs 引用了不存在的工具 slug：${s}`);
    }
  }

  function generate(data) {
    validate(data);
    return HEADER
      + `const categoryTree: Record<string, string[]> = ${JSON.stringify(data.categoryTree, null, 2)};\n\n`
      + `const featuredSlugs: string[] = ${JSON.stringify(data.featuredSlugs)};\n\n`
      + `const tools: Tool[] = ${JSON.stringify(data.tools, null, 2)};\n`
      + FOOTER;
  }

  /** 全量保存：校验 → 重新生成 tools.ts → 写回 */
  function write(data) {
    validate(data);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (jsonMode) {
      const out = {
        CATEGORY_TREE: data.categoryTree,
        FEATURED_SLUGS: data.featuredSlugs || [],
        TOOLS: data.tools,
      };
      fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n', 'utf8');
    } else {
      fs.writeFileSync(file, generate(data), 'utf8');
    }
    return { tools: data.tools.length };
  }

  return { read, write, generate, validate, file };
}
