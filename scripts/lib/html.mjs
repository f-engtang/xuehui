/** 轻量 HTML/XHTML 解析与文本工具（无第三方依赖），供开放课程抓取脚本复用。 */
const VOID = new Set(['br', 'hr', 'img', 'meta', 'link', 'input', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);
const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', times: '×', divide: '÷', minus: '−', plusmn: '±', deg: '°',
  copy: '©', reg: '®', trade: '™', middot: '·', bull: '•', laquo: '«', raquo: '»', rarr: '→', larr: '←',
  harr: '↔', le: '≤', ge: '≥', ne: '≠', asymp: '≈', infin: '∞', sum: '∑', radic: '√', part: '∂', alpha: 'α',
  beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ',
  omega: 'ω', Omega: 'Ω', frac12: '½', frac14: '¼', frac34: '¾', sup2: '²', sup3: '³', shy: '',
};

export function decodeEntities(input) {
  if (!input || input.indexOf('&') === -1) return input;
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (m, code) => {
    if (code[0] === '#') {
      const cp = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      try {
        return String.fromCodePoint(cp);
      } catch {
        return m;
      }
    }
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, code) ? NAMED_ENTITIES[code] : m;
  });
}

export function parseAttrs(raw) {
  const attrs = {};
  const re = /([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = re.exec(raw))) attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  return attrs;
}

export function parseHtml(html) {
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const pushText = (t) => { if (t) top().children.push({ text: decodeEntities(t) }); };
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<\/\s*([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  let last = 0;
  let m;
  while ((m = re.exec(html))) {
    pushText(html.slice(last, m.index));
    last = re.lastIndex;
    if (m[1]) {
      const tag = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tag === tag) { stack.length = i; break; }
      }
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const node = { tag, attrs: parseAttrs(m[3] || ''), children: [] };
      top().children.push(node);
      if (!VOID.has(tag) && !m[4]) {
        stack.push(node);
        if (tag === 'script' || tag === 'style') {
          const rest = html.slice(re.lastIndex);
          const close = new RegExp(`</\\s*${tag}\\s*>`, 'i').exec(rest);
          if (close) { re.lastIndex += close.index + close[0].length; last = re.lastIndex; stack.pop(); }
        }
      }
    }
  }
  pushText(html.slice(last));
  return root;
}

export function findAll(node, pred, out = []) {
  for (const ch of node.children || []) {
    if (ch.text !== undefined) continue;
    if (pred(ch)) out.push(ch);
    findAll(ch, pred, out);
  }
  return out;
}

export function findFirst(node, pred) {
  return findAll(node, pred)[0] || null;
}

export function hasClass(node, cls) {
  return Boolean(node && node.attrs && (node.attrs.class || '').split(/\s+/).includes(cls));
}

export function clean(input) {
  return String(input || '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

export function oneLine(input) {
  return clean(input).replace(/\s*\n\s*/g, ' ');
}

export function truncate(s, max) {
  const t = String(s || '').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

export function textOf(node) {
  let out = '';
  for (const ch of node.children || []) {
    if (ch.text !== undefined) { out += ch.text; continue; }
    const tag = ch.tag;
    if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'svg') continue;
    if (tag === 'br') { out += ' '; continue; }
    if (tag === 'img') {
      const alt = (ch.attrs.alt || '').trim();
      if (alt && !/^\.+$/.test(alt)) out += ` ${alt} `;
      continue;
    }
    out += textOf(ch);
    if (/^(p|li|div|td|th|tr|h[1-6]|dd|dt|figcaption)$/.test(tag)) out += ' ';
  }
  return out;
}

export function stripTags(html) {
  return clean(textOf(parseHtml(String(html || ''))));
}
