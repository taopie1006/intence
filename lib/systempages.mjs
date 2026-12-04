/**
 * systempages.mjs —— 系统页（模板页）的可变文案。
 *
 * 有些页面（首页、青松简介、常见问题）版式写死在 Astro 模板里，整页转 markdown 会丢版式。
 * 这里只把「会变的文案」抽到项目的 data/systemPages.json：后台按字段编辑，
 * 构建时 scripts/json2data.mjs 再把它生成为 src/data/systemPages.ts 供模板引用。
 *
 * 字段类型：
 *   text     单行
 *   textarea 多行（换行/空行的含义由模板决定）
 *   list     列表，子字段写在 fields 里（不支持再嵌套 list）
 *   select   下拉，options 固定；optionsFrom 表示选项来自当前文档里某个 list 的某项
 */

import fs from 'node:fs';
import { writeTextAtomic } from './tsdata.mjs';

/** 青松站：三张模板页的字段定义 */
const QINGSONG_SCHEMA = [
  {
    id: 'home',
    title: '首页',
    titleEn: 'Home',
    path: '/',
    file: 'src/pages/index.astro',
    fields: [
      { key: 'title', label: '浏览器标题', labelEn: 'Browser title', type: 'text' },
      { key: 'heroTitle', label: '首屏大标题', labelEn: 'Hero title', type: 'text' },
      { key: 'heroDesc', label: '首屏简介', labelEn: 'Hero intro', type: 'textarea', hint: '换行会渲染成两行（桌面端）', hintEn: 'Each line becomes a new line on desktop' },
      { key: 'primaryLabel', label: '主按钮文案', labelEn: 'Primary button label', type: 'text' },
      { key: 'primaryHref', label: '主按钮链接', labelEn: 'Primary button link', type: 'text' },
      { key: 'secondaryLabel', label: '次按钮文案', labelEn: 'Secondary button label', type: 'text' },
      { key: 'secondaryHref', label: '次按钮链接', labelEn: 'Secondary button link', type: 'text' },
      {
        key: 'builderCards',
        label: '建站方式卡片',
        labelEn: 'Builder cards',
        type: 'list',
        itemLabel: 'title',
        fields: [
          { key: 'icon', label: '图标地址', labelEn: 'Icon', type: 'text' },
          { key: 'title', label: '标题', labelEn: 'Title', type: 'text' },
          { key: 'desc', label: '描述', labelEn: 'Description', type: 'textarea' },
          { key: 'link1Label', label: '链接1文案', labelEn: 'Link 1 label', type: 'text' },
          { key: 'link1Href', label: '链接1地址', labelEn: 'Link 1 href', type: 'text' },
          { key: 'link2Label', label: '链接2文案', labelEn: 'Link 2 label', type: 'text' },
          { key: 'link2Href', label: '链接2地址', labelEn: 'Link 2 href', type: 'text' },
        ],
      },
    ],
  },
  {
    id: 'about',
    title: '青松简介',
    titleEn: 'About',
    path: '/about/',
    file: 'src/pages/about.astro',
    fields: [
      { key: 'title', label: '页面标题', labelEn: 'Title', type: 'text' },
      { key: 'description', label: '页面描述（SEO）', labelEn: 'Meta description', type: 'textarea' },
      { key: 'intro', label: '简介正文', labelEn: 'Intro text', type: 'textarea', rows: 12, hint: '空一行分段', hintEn: 'Blank line starts a new paragraph' },
      { key: 'qq', label: '联系 QQ', labelEn: 'Contact QQ', type: 'text' },
      { key: 'wechatDesc', label: '公众号卡片描述', labelEn: 'WeChat card text', type: 'textarea' },
      { key: 'zhihuDesc', label: '知乎卡片描述', labelEn: 'Zhihu card text', type: 'textarea' },
      { key: 'image', label: '顶部配图', labelEn: 'Header image', type: 'text', media: true, hint: '留空用默认图 /about/container-shipping.jpg', hintEn: 'Empty falls back to /about/container-shipping.jpg' },
      { key: 'imageAlt', label: '顶部配图 alt 文字', labelEn: 'Header image alt', type: 'text', hint: '给搜索引擎和读屏用的图片说明', hintEn: 'Alt text for search engines and screen readers' },
      { key: 'wechatQr', label: '公众号二维码图片', labelEn: 'WeChat QR image', type: 'text', media: true, hint: '留空用默认图 /qrcode-wechat.png', hintEn: 'Empty falls back to /qrcode-wechat.png' },
      { key: 'zhihuQr', label: '知乎二维码图片', labelEn: 'Zhihu QR image', type: 'text', media: true, hint: '留空用默认图 /about/zhihu-qrcode.jpg', hintEn: 'Empty falls back to /about/zhihu-qrcode.jpg' },
    ],
  },
  {
    id: 'faq',
    title: '常见问题和留言',
    titleEn: 'FAQ',
    path: '/faq-leave-message/',
    file: 'src/pages/faq-leave-message.astro',
    fields: [
      { key: 'title', label: '页面标题', labelEn: 'Title', type: 'text' },
      { key: 'description', label: '页面描述（SEO）', labelEn: 'Meta description', type: 'textarea' },
      { key: 'intro', label: '引言', labelEn: 'Intro', type: 'textarea' },
      {
        key: 'groups',
        label: '分组（正文 h2 与侧栏目录）',
        labelEn: 'Groups',
        type: 'list',
        itemLabel: 'title',
        fields: [
          { key: 'id', label: '锚点 id', labelEn: 'Anchor id', type: 'text', hint: '字母数字和短横线，如 faq-basic', hintEn: 'Letters, digits and dashes' },
          { key: 'title', label: '分组标题', labelEn: 'Group title', type: 'text' },
        ],
      },
      {
        key: 'items',
        label: '问答条目',
        labelEn: 'Q&A items',
        type: 'list',
        itemLabel: 'q',
        fields: [
          { key: 'group', label: '所属分组', labelEn: 'Group', type: 'select', optionsFrom: 'groups' },
          { key: 'q', label: '问题', labelEn: 'Question', type: 'textarea', rows: 2, span: 2 },
          { key: 'a', label: '答案', labelEn: 'Answer', type: 'textarea', rows: 3, span: 'full', unwrapP: true, hint: '可写 HTML，如 <a href="…">链接</a>', hintEn: 'HTML allowed' },
        ],
      },
      { key: 'leaveText', label: '留言区说明', labelEn: 'Leave-message note', type: 'textarea' },
    ],
  },
];

const SCHEMAS = { qingsong: QINGSONG_SCHEMA };

/** 项目用哪套字段：优先项目配置的 systemPages，其次内置（按 id 匹配） */
export function schemaForProject(project) {
  if (Array.isArray(project?.systemPages) && project.systemPages.length) return project.systemPages;
  return SCHEMAS[project?.id] || [];
}

export function createSystemPages({ file, schema = [] }) {
  const target = file ? String(file) : '';

  function readAll() {
    if (!target) return {};
    try {
      const data = JSON.parse(fs.readFileSync(target, 'utf8'));
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch { return {}; }
  }

  function writeAll(doc) {
    if (!target) throw new Error('该项目未配置 dataFiles.systemPages，不能编辑模板页');
    writeTextAtomic(target, JSON.stringify(doc, null, 2) + '\n');
  }

  /** 只保留 schema 里声明过的键，列表逐项清洗 */
  function cleanFields(fields, values) {
    const out = {};
    for (const f of fields) {
      const v = values?.[f.key];
      if (f.type === 'list') {
        const rows = Array.isArray(v) ? v : [];
        out[f.key] = rows.map((row) => {
          const item = {};
          for (const sub of f.fields || []) {
            const sv = row?.[sub.key];
            item[sub.key] = sub.type === 'number' ? Number(sv) || 0 : String(sv ?? '');
          }
          return item;
        });
      } else if (f.type === 'select') {
        out[f.key] = String(v ?? '');
      } else {
        out[f.key] = String(v ?? '');
      }
    }
    return out;
  }

  function pageOf(id) {
    return schema.find((s) => s.id === String(id || '')) || null;
  }

  function list() {
    const doc = readAll();
    return schema.map((s) => ({
      id: s.id,
      title: s.title,
      titleEn: s.titleEn || s.title,
      path: s.path || '/',
      file: s.file || '',
      fields: s.fields || [],
      exists: Boolean(doc[s.id]),
    }));
  }

  function read(id) {
    const page = pageOf(id);
    if (!page) throw new Error('未知的模板页：' + id);
    return { id: page.id, values: cleanFields(page.fields || [], readAll()[page.id] || {}) };
  }

  function save(id, values) {
    const page = pageOf(id);
    if (!page) throw new Error('未知的模板页：' + id);
    const next = cleanFields(page.fields || [], values || {});
    const doc = readAll();
    doc[page.id] = next;
    writeAll(doc);
    return { ok: true, id: page.id, values: next };
  }

  function describe() {
    return { file: target, total: list().length };
  }

  return { list, read, save, describe };
}
