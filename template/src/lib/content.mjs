import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

// Astro 构建时 cwd 就是站点根；这里不能用 import.meta.url，
// Vite 打包后它会指向虚拟模块，读不到真实 md 文件。
const ARTICLES_DIR = path.resolve(process.cwd(), 'src/content/articles');
const DATA_DIR = path.resolve(process.cwd(), 'src/data');

marked.setOptions({ gfm: true, breaks: false });

/** 只解析后台会写出的简单 frontmatter；未知键原样保留。 */
function parseValue(raw) {
  const value = String(raw).trim();
  if (/^\[(.*)\]$/.test(value)) {
    const inner = value.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(',').map((x) => stripQuotes(x.trim())).filter(Boolean);
  }
  if (/^(true|false)$/i.test(value)) return /^true$/i.test(value);
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  return stripQuotes(value);
}

function stripQuotes(value) {
  if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
    return value.slice(1, -1);
  }
  return value;
}

export function parseMarkdown(raw) {
  const text = String(raw || '').replace(/^\uFEFF/, '');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { attrs: {}, body: text };
  const attrs = {};
  for (const line of match[1].split(/\r?\n/)) {
    const eq = line.indexOf(':');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    if (key) attrs[key] = parseValue(line.slice(eq + 1));
  }
  return { attrs, body: match[2] };
}

function normalizeArticle(file, attrs, body) {
  const slug = String(attrs.slug || path.basename(file, '.md'));
  const pubDate = attrs.pubDate ? String(attrs.pubDate) : '';
  return {
    ...attrs,
    slug,
    pubDate,
    updatedDate: attrs.updatedDate ? String(attrs.updatedDate) : '',
    html: marked.parse(body || ''),
  };
}

function isPublished(article, includeDrafts) {
  if (!includeDrafts && article.draft === true) return false;
  if (!article.pubDate) return true;
  const time = Date.parse(article.pubDate);
  return !Number.isFinite(time) || time <= Date.now();
}

export function loadArticles({ includeDrafts = false } = {}) {
  let files = [];
  try {
    files = fs.readdirSync(ARTICLES_DIR).filter((name) => name.endsWith('.md'));
  } catch {
    return [];
  }
  return files
    .map((file) => {
      const { attrs, body } = parseMarkdown(fs.readFileSync(path.join(ARTICLES_DIR, file), 'utf8'));
      return normalizeArticle(file, attrs, body);
    })
    .filter((article) => isPublished(article, includeDrafts))
    .sort((a, b) => Date.parse(b.pubDate || '') - Date.parse(a.pubDate || '') || a.slug.localeCompare(b.slug));
}

export function loadArticle(slug, options) {
  return loadArticles(options).find((article) => article.slug === slug) || null;
}

export function loadPages() {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'pages.json'), 'utf8'));
    if (!Array.isArray(raw)) return [];
    return raw.map((row) => {
      const { attrs, body } = parseMarkdown(row.md);
      return {
        ...row,
        ...attrs,
        slug: String(row.slug || attrs.slug || ''),
        html: marked.parse(body || ''),
      };
    });
  } catch {
    return [];
  }
}

/** 给前端脚本内嵌 JSON 用，避免 </script> 提前闭合。 */
export function jsonForScript(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
