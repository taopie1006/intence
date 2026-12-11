/**
 * 站点专有后端能力剥离（供 intence init 组装 _intence/ 时调用）
 *
 * 背景：Intence 主仓 = 青松自己的后台 + 通用引擎。四类站点专有能力
 *   deals / tools / products / affiliate-links 的后端代码都在主仓源码里，
 *   但通用模板不该带它们（清单也不启用）。本模块只作用于「复制到 _intence/ 的副本」，
 *   主仓源码一个字节都不动，两站线上不受影响。
 *
 * 设计：规则表 + 命中校验。每条规则必须在目标文件里找到唯一锚点，
 *   找不到（比如主仓升级改了这段代码）就抛错，绝不静默产出坏代码。
 *   剥完由调用方跑 node --check 验证语法。
 *
 * 保留边界（对照 docs/SITE-SPECIFIC.md §3.1 / §5.1）：
 *   - store.mjs / d1store.mjs 的 links/clicks 方法保留 —— 它们是通用 store 层，
 *     clicks 是通用只读视图，且与 redirects/comments 共用数据层。
 *   - renderD1Stats 保留 —— 它同时服务 likes/clicks。
 *   - taxonomy 的 affiliate scope 保留在通用函数内部（模板不配置即走默认分支）。
 *   剥掉的只是四类「面板/路由/专用模块/渲染函数/i18n 文案/分发」，即 §5.5 验收目标。
 */

import fs from 'node:fs';
import path from 'node:path';

/** 在 src 里找到 balanced 块的 [start,end)（含声明行与配对大括号） */
function balancedRange(src, startIdx) {
  // 从声明起点向后找第一个 {（跳过注释/字符串由扫描器处理）
  let i = src.indexOf('{', startIdx);
  if (i < 0) throw new Error('balancedRange: 未找到起始 {');
  let depth = 0;
  let quote = null;
  let esc = false;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (quote) {
      if (esc) { esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return [startIdx, j + 1];
    }
  }
  throw new Error('balancedRange: 大括号未闭合');
}

/** 去掉行尾换行（让删块后不留空行堆叠） */
function trimTrailingNewline(src, end) {
  if (src[end] === '\r' && src[end + 1] === '\n') return end + 2;
  if (src[end] === '\n' || src[end] === '\r') return end + 1;
  return end;
}

function applyRule(src, rule, file) {
  const { type } = rule;
  if (type === 'cutFunction') {
    // 用函数签名的完整前缀定位（避免同名误伤）
    const needle = rule.signature;
    const at = src.indexOf(needle);
    if (at < 0) throw new Error(`${file}: 未找到函数 ${needle}`);
    if (src.indexOf(needle, at + 1) >= 0) throw new Error(`${file}: 函数签名不唯一 ${needle}`);
    let start = at;
    // 连同紧邻的前导注释（/** ... */ 或 // ...）一起删
    if (rule.leadingComment) {
      const lineStart = src.lastIndexOf('\n', at - 1) + 1;
      const prev = src.slice(0, lineStart).trimEnd();
      if (prev.endsWith('*/')) {
        const cs = prev.lastIndexOf('/**');
        if (cs >= 0) start = cs;
      } else if (prev.startsWith('//') || /\/\/.*$/.test(prev.split('\n').pop())) {
        const lastLine = prev.split('\n').pop();
        if (lastLine.trimStart().startsWith('//')) start = src.lastIndexOf('\n', lineStart - 1) + 1;
      }
    }
    const [bStart, bEnd] = balancedRange(src, at);
    const end = trimTrailingNewline(src, bEnd);
    return src.slice(0, Math.min(start, bStart)) + src.slice(end);
  }

  if (type === 'cutRange') {
    const s = src.indexOf(rule.start);
    if (s < 0) throw new Error(`${file}: 未找到起点 ${JSON.stringify(rule.start)}`);
    const e = src.indexOf(rule.end, s + rule.start.length);
    if (e < 0) throw new Error(`${file}: 未找到终点 ${JSON.stringify(rule.end)}`);
    const end = rule.keepEnd ? e : trimTrailingNewline(src, e);
    return src.slice(0, s) + src.slice(end);
  }

  if (type === 'cutLine') {
    const lines = src.split('\n');
    const hits = lines.filter((l) => l.includes(rule.marker));
    if (hits.length !== (rule.count ?? 1)) {
      throw new Error(`${file}: 行标记 ${JSON.stringify(rule.marker)} 命中 ${hits.length} 次，期望 ${rule.count ?? 1}`);
    }
    return lines.filter((l) => !l.includes(rule.marker)).join('\n');
  }

  if (type === 'replace') {
    const at = src.indexOf(rule.from);
    if (at < 0) throw new Error(`${file}: 未找到替换源 ${JSON.stringify(rule.from)}`);
    if (rule.once !== false && src.indexOf(rule.from, at + 1) >= 0) {
      throw new Error(`${file}: 替换源不唯一 ${JSON.stringify(rule.from)}`);
    }
    return src.replace(rule.from, rule.to);
  }

  throw new Error(`未知规则类型 ${type}`);
}

const SERVER_RULES = [
  // imports
  { type: 'cutLine', marker: "import { createDeals } from './lib/deals.mjs';" },
  { type: 'cutLine', marker: "import { createTools } from './lib/tools.mjs';" },
  { type: 'cutLine', marker: "import { createProducts, productsDirFor } from './lib/products.mjs';" },
  // 懒创建函数（连同 Map 声明与前导注释）
  { type: 'cutFunction', signature: 'function dealsFor(projectId) {', leadingComment: true },
  { type: 'cutFunction', signature: 'function toolsFor(projectId) {', leadingComment: true },
  { type: 'cutFunction', signature: 'function productsFor(projectId) {', leadingComment: true },
  // const dealStores/toolStores/productStores = new Map();
  { type: 'cutLine', marker: 'const dealStores = new Map();' },
  { type: 'cutLine', marker: 'const toolStores = new Map();' },
  { type: 'cutLine', marker: 'const productStores = new Map();' },
  // currentContent 的 deals/products 分支（用后续行区分回滚块里的同名 else if）
  { type: 'cutFunction', signature: "if (type === 'deals') {\n    const deals = dealsFor(projectId);" },
  { type: 'cutFunction', signature: "if (type === 'products') {\n    const products = productsFor(projectId);" },
  // 发布扫描
  { type: 'cutLine', marker: "push(dataFileFor(p.id, 'deals', 'dealsFile'), 'deals');" },
  { type: 'cutLine', marker: "push(dataFileFor(p.id, 'products', 'productsFile'), 'products');" },
  { type: 'cutRange', start: '  if (p.productsDir) {', end: '  push(dataFileFor(p.id, \'site\', \'siteFile\'), \'site\');', keepEnd: true },
  // contentFiles filter 白名单
  { type: 'replace', from: "['site', 'code', 'categories', 'tags', 'deals', 'tools', 'products', 'promos', 'pages', 'systemPages']", to: "['site', 'code', 'categories', 'tags', 'promos', 'pages', 'systemPages']" },
  // 修订快照回滚的 deals/products 分支
  { type: 'cutRange', start: "        } else if (type === 'deals') {", end: "        } else throw new Error('不支持的历史类型：' + type);", keepEnd: true },
  // 路由块（按注释头切到下一个注释头）
  { type: 'cutRange', start: '  // ---- 优惠活动：', end: '  // ---- 页面：' , keepEnd: true },
  { type: 'cutRange', start: '  // ---- 精选工具：', end: '  // ---- 作者名单', keepEnd: true },
  // affiliate-links 的 CRUD 路由（夹在通用 store 路由里，单块切）
  { type: 'cutLine', marker: "if (sub === 'links') return json(res, await store.getLinkTable());" },
  { type: 'cutRange', start: "if (sub === 'links/import') {", end: "if (sub === 'messages') {", keepEnd: true },
  { type: 'cutRange', start: "if (sub === 'links') {\n        const { links, force } = body;", end: "if (sub === 'redirects') {", keepEnd: true },
];

const APP_RULES = [
  // 菜单分发
  { type: 'cutLine', marker: "case 'content-deals':" },
  { type: 'cutLine', marker: "case 'content-affiliate':" },
  { type: 'cutLine', marker: "case 'content-tools':" },
  // likes/clicks 独立面板是做 HS/青松时的遗留（不在 demo 基线，也不在模板清单），
  // 分发一并剥掉；剥掉后 renderD1Stats 无调用点，下面连函数一起剥。
  { type: 'cutLine', marker: "case 'content-likes': return renderD1Stats" },
  { type: 'cutLine', marker: "case 'content-clicks': return renderD1Stats" },
  { type: 'cutLine', marker: "if (def.slug === 'clicks') return renderD1Stats" },
  // tab 分发（含注释行）
  { type: 'cutLine', marker: "const paged = def.slug === 'products'" },
  { type: 'cutLine', marker: "if (def.slug === 'deals') return renderDeals" },
  { type: 'cutLine', marker: '// 联盟类目/标签直接复用原「分类」的树形编辑器' },
  { type: 'cutLine', marker: "if (def.slug === 'affiliate') return renderLinks" },
  { type: 'cutLine', marker: "if (def.slug === 'products') return renderProducts" },
  { type: 'cutLine', marker: "if (def.slug === 'tools') return renderTools" },
  // 工具面板链接（页面面板里的提示，去掉整段三元）
  { type: 'replace', from: "${d.component === 'tools-directory' ? ` · <a class=\"row-link\" href=\"#content-tools\">${t('manageTools')}</a>` : ''}", to: '' },
  // 四个渲染函数：从各自的分节注释切到下一个分节注释（保留下一个）
  { type: 'cutRange', start: '// ---------------- 优惠活动（deals.csv） ----------------', end: '// ---------------- 工具目录（tools.ts） ----------------', keepEnd: true },
  { type: 'cutRange', start: '// ---------------- 工具目录（tools.ts） ----------------', end: '// ---------------- 页面（src/content/pages/*.md） ----------------', keepEnd: true },
  { type: 'cutRange', start: '// ---------------- 联盟产品：products/*.json / products.ts（列表 + 详情编辑） ----------------', end: '// ---------------- 联盟链接 ----------------', keepEnd: true },
  { type: 'cutRange', start: '// ---------------- 联盟链接 ----------------', end: '// ---------------- 跳转规则 ----------------', keepEnd: true },
  // D1 只读统计渲染：likes/clicks 分发剥掉后已无调用点，函数一并删除。
  // 它独占 statsReadOnlyHint / noStats / linkSlug / hits / last 等文案，删函数后 i18n 残余 key 无引用。
  { type: 'cutFunction', signature: 'async function renderD1Stats(box, kind) {', leadingComment: true },
];

const CONSTANTS_RULES = [
  { type: 'replace', from: "  'content-tools', 'content-affiliate', 'content-types', 'system-redirects', 'system-users',", to: "  'content-types', 'system-redirects', 'system-users'," },
];

// i18n 专有文案：按「key 前缀」整行删。通用词（title/note/url/linkCopy 等）不动。
const I18N_KEY_PREFIXES = [
  'dealId', 'dealCampaign', 'dealCoupon', 'dealStart', 'dealEnd', 'dealImage', 'dealDateHint',
  'dealImportHint', 'dealsReadOnlyHint', 'dealTime', 'dealDetail', 'dealNew', 'dealContentHint',
  'toolName', 'toolTagline', 'toolPrice', 'toolFree', 'toolCats', 'toolIcon', 'toolHref',
  'toolHrefType', 'toolAffiliate', 'toolCatsHint', 'toolSaved', 'toolAffiliateHint', 'toolLinks',
  'toolOfficial', 'toolAffiliateUrl', 'toolReviewUrl', 'toolActive', 'toolLinkHint', 'toolLinkEmpty',
  'toolLinkUrlBad', 'toolOfficialShort', 'toolAffiliateShort', 'toolReviewShort', 'toolReviewHint',
  'toolAffiliateUrlHint', 'toolAffiliatePh', 'toolActiveHint', 'toolSlugRequired', 'toolNameRequired',
  'productDetail', 'productMain', 'productContent', 'productMedia', 'productPlatform', 'productShort',
  'productDescription', 'productOfficialUrl', 'productKeepHint', 'productMore', 'productJsonBad',
  'productAllFields', 'productSlug', 'productName', 'productBrand', 'productCats', 'productPrice',
  'productAffUrl', 'productImage', 'productSummary', 'productCampaign', 'productFile', 'addProduct',
  'productHint', 'productSaved', 'emptyProductSlug', 'prodImportHint',
  'linkSlug', 'linkHint', 'linkUrlBad', 'linkSlugBad', 'linkSlugDup',
  'clicks', 'hits', 'emptyLinkSlug', 'emptyLinkUrl',
];

function stripI18n(src) {
  const lines = src.split('\n');
  const out = lines.filter((line) => {
    const trimmed = line.trimStart();
    // 只删以专有 key 开头的文案行；注释行与通用行保留
    for (const k of I18N_KEY_PREFIXES) {
      if (trimmed.startsWith(k + ':') || trimmed.startsWith(k + ':')) return false;
    }
    return true;
  });
  return out.join('\n');
}

/** 对组装好的 _intence/ 目录执行剥离 */
export function stripSiteSpecific(dest) {
  const removed = [];
  // 1) 删除三个纯专有 lib 模块
  for (const f of ['deals.mjs', 'tools.mjs', 'products.mjs']) {
    const p = path.join(dest, 'lib', f);
    if (fs.existsSync(p)) { fs.rmSync(p); removed.push(`lib/${f}`); }
  }

  // 2) 按规则处理共享文件（server.mjs 在 _intence/ 根，其余在 _intence/public/）
  const targets = [
    [path.join(dest, 'server.mjs'), SERVER_RULES, 'server.mjs'],
    [path.join(dest, 'public', 'app.js'), APP_RULES, 'public/app.js'],
    [path.join(dest, 'public', 'core', 'constants.js'), CONSTANTS_RULES, 'public/core/constants.js'],
  ];
  for (const [full, rules, label] of targets) {
    if (!fs.existsSync(full)) throw new Error(`找不到目标文件 ${label}`);
    let content = fs.readFileSync(full, 'utf8');
    for (const rule of rules) content = applyRule(content, rule, label);
    fs.writeFileSync(full, content);
    removed.push(label);
  }

  // 3) i18n（app.js 已拆出 i18n/index.js 时处理；老结构则在 app.js 内）
  const i18nPath = path.join(dest, 'public', 'i18n', 'index.js');
  if (fs.existsSync(i18nPath)) {
    fs.writeFileSync(i18nPath, stripI18n(fs.readFileSync(i18nPath, 'utf8')));
    removed.push('i18n/index.js');
  }

  return removed;
}

export default stripSiteSpecific;
