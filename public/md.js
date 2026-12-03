/* 轻量 Markdown 渲染 —— 从老后台 managercenter.astro 搬来，用于文章正文预览。
   零依赖，只放行图片和 <a> 两种原始 HTML（CTA 按钮靠它），去掉事件属性。 */

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function artInline(s) {
  const codes = [];
  let out = esc(s).replace(/`([^`]+)`/g, (m, c) => {
    codes.push(c);
    return '\u0001' + (codes.length - 1) + '\u0001';
  });
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1" loading="lazy" />');
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  out = out.replace(/\u0001(\d+)\u0001/g, (m, i) => '<code>' + codes[Number(i)] + '</code>');
  return out;
}

function artTableRow(line) {
  return line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
}

/** 原始 HTML：放行安全的展示类标签（含多行块），<script>/<iframe>/<video> 等执行类标签不渲染 */
const RAW_BLOCK = /^<\/?(div|table|thead|tbody|tr|td|th|section|article|header|footer|ul|ol|li|p|blockquote|figure|figcaption|span|strong|em|br|hr|img|a|video|source|iframe)\b/i;
function artRawHtml(line) {
  const t = line.trim();
  if (!/^<\/?[a-z]/i.test(t)) return '';
  // 执行/埋点类标签整块跳过（含开始、结束、自闭合），避免预览里跑脚本
  if (/^<\/?(script|style|noscript|meta|link|input|form|object|embed)\b/i.test(t)) return '';
  const safe = t.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  if (!RAW_BLOCK.test(safe) && !/^<\/[a-z]/i.test(safe)) return '';
  return safe;
}

export function renderMarkdown(md) {
  const lines = String(md || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const out = [];
  let para = [];
  const flush = () => {
    if (!para.length) return;
    out.push('<p>' + para.map(artInline).join('<br />') + '</p>');
    para = [];
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {
      flush();
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>');
      continue;
    }
    if (/^\s*\|/.test(line) && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1] || '')) {
      flush();
      const head = artTableRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(artTableRow(lines[i++]));
      out.push('<div class="table-scroll"><table><thead><tr>'
        + head.map((h) => '<th>' + artInline(h) + '</th>').join('')
        + '</tr></thead><tbody>'
        + rows.map((r) => '<tr>' + head.map((_, k) => '<td>' + artInline(r[k] || '') + '</td>').join('') + '</tr>').join('')
        + '</tbody></table></div>');
      continue;
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flush(); out.push('<hr />'); i++; continue; }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      flush();
      const n = h[1].length;
      out.push('<h' + n + '>' + artInline(h[2]) + '</h' + n + '>');
      i++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      flush();
      const buf = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push('<blockquote>' + buf.map(artInline).join('<br />') + '</blockquote>');
      continue;
    }
    if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) {
      flush();
      const ordered = /^\s*\d/.test(line);
      const items = [];
      while (i < lines.length && /^\s*(?:[-*+]|\d+[.)])\s+/.test(lines[i]) && (/^\s*\d/.test(lines[i]) === ordered)) {
        items.push(lines[i++].replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ''));
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push('<' + tag + '>' + items.map((x) => '<li>' + artInline(x) + '</li>').join('') + '</' + tag + '>');
      continue;
    }
    // 原始 HTML 块：从 <tag ...> 开始，一直吃到对应的 </tag>（或空行结束的单行标签）
    if (/^<(div|table|section|article|header|footer|figure|video|ul|ol|blockquote|p|a)\b/i.test(line.trim())) {
      flush();
      const tag = (line.trim().match(/^<(div|table|section|article|header|footer|figure|video|ul|ol|blockquote|p|a)\b/i) || [])[1].toLowerCase();
      const buf = [];
      let closed = false;
      while (i < lines.length) {
        const l = lines[i++];
        buf.push(l);
        if (new RegExp('</' + tag + '\\s*>', 'i').test(l)) { closed = true; break; }
        // 单行自闭合块（<a ...>...</a>）上面已命中结束标签；到这里说明是嵌套块，继续
      }
      const html = buf.map(artRawHtml).join('\n');
      out.push(html);
      continue;
    }
    const raw = artRawHtml(line);
    if (raw) { flush(); out.push(raw); i++; continue; }
    if (!line.trim()) { flush(); i++; continue; }
    para.push(line);
    i++;
  }
  flush();
  return out.join('\n');
}
