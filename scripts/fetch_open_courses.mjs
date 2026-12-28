#!/usr/bin/env node
/**
 * 拉取 OpenStax 开放教材，生成学汇的「开放教材」课程快照。
 *
 * 合规说明：
 * - 只读取 OpenStax 公开的 CMS API 与公开阅读页归档（apps/archive），不绕过登录、不破解防盗链；
 * - 正文保持英文原文，不做改写，仅做结构化提取（段落 / 列表 / 术语 / 随堂练习）；
 * - 每本书保留书名、作者、许可名称与链接、原书链接，生成到快照的 source 字段里；
 * - 仅在构建阶段运行，产物是 src/data/open-courses.json，随应用打包，运行时不再访问 openstax.org。
 *
 * 用法：
 *   node scripts/fetch_open_courses.mjs                 # 拉取全部配置的书
 *   node scripts/fetch_open_courses.mjs --only=python   # 只拉取指定 key（逗号分隔）
 *   node scripts/fetch_open_courses.mjs --max-sections=3 # 调试用：每本书只取前 N 节
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_CATALOG = path.join(ROOT, 'src', 'data', 'open-catalog.json');
const OUT_CONTENT_DIR = path.join(ROOT, 'public', 'courses');
const API = 'https://openstax.org/apps/cms/api/v2/pages';
const ARCHIVE = 'https://openstax.org/apps/archive';
const UA = 'XueHui-OpenCourseFetcher/1.0 (+https://github.com/f-engtang/xuehui)';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
    return m ? [m[1], m[2] ?? 'true'] : [a, 'true'];
  }),
);
const ONLY = args.only ? String(args.only).split(',').map((s) => s.trim()).filter(Boolean) : null;
const MAX_SECTIONS = args['max-sections'] ? Number(args['max-sections']) : 0;

/**
 * 选书清单与学段 / 年级 / 科目映射。
 * 只选许可明确（CC BY 4.0 或 CC BY-NC-SA 4.0）、且已核对可用的 live 教材。
 */
const BOOKS = [
  {
    key: 'python',
    id: 775,
    subjectId: 'programming',
    stageId: 'university',
    gradeId: 'u1',
    level: '入门',
    titleZh: 'Python 编程导论',
    tags: ['Python', '编程入门', '英文原版', '开放教材'],
  },
  {
    key: 'datascience',
    id: 865,
    subjectId: 'data',
    stageId: 'university',
    gradeId: 'u1',
    level: '入门',
    titleZh: '数据科学原理',
    tags: ['数据科学', '数据分析', '英文原版', '开放教材'],
  },
  {
    key: 'calculus',
    id: 74,
    subjectId: 'math',
    stageId: 'university',
    gradeId: 'u1',
    level: '入门',
    titleZh: '微积分（第一卷）',
    tags: ['微积分', '高等数学', '英文原版', '开放教材'],
  },
  {
    key: 'statistics',
    id: 750,
    subjectId: 'math',
    stageId: 'university',
    gradeId: 'u1',
    level: '入门',
    titleZh: '统计学导论',
    tags: ['统计学', '概率', '英文原版', '开放教材'],
  },
  {
    key: 'physics',
    id: 415,
    subjectId: 'physics',
    stageId: 'senior',
    gradeId: 'h2',
    level: '入门',
    titleZh: '物理学',
    tags: ['高中物理', '力学', '英文原版', '开放教材'],
  },
  {
    key: 'chemistry',
    id: 298,
    subjectId: 'chemistry',
    stageId: 'university',
    gradeId: 'u1',
    level: '入门',
    titleZh: '化学（第 2 版）',
    tags: ['普通化学', '英文原版', '开放教材'],
  },
  {
    key: 'economics',
    id: 620,
    subjectId: 'economics',
    stageId: 'university',
    gradeId: 'u1',
    level: '入门',
    titleZh: '经济学原理（第 3 版）',
    tags: ['微观经济学', '宏观经济学', '英文原版', '开放教材'],
  },
  {
    key: 'prealgebra',
    id: 392,
    subjectId: 'math',
    stageId: 'junior',
    gradeId: 'j2',
    level: '入门',
    titleZh: '预备代数（第 2 版）',
    tags: ['代数基础', '初中数学', '英文原版', '开放教材'],
  },
];

/* ------------------------------------------------------------------ */
/* HTML 解析：轻量 DOM（无第三方依赖，只处理 OpenStax 的 XHTML 结构）      */
/* ------------------------------------------------------------------ */

const VOID = new Set(['br', 'hr', 'img', 'meta', 'link', 'input', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);
const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', times: '×', divide: '÷', minus: '−', plusmn: '±', deg: '°',
  copy: '©', reg: '®', trade: '™', middot: '·', bull: '•', laquo: '«', raquo: '»', rarr: '→', larr: '←',
  harr: '↔', le: '≤', ge: '≥', ne: '≠', asymp: '≈', infin: '∞', sum: '∑', radic: '√', part: '∂', alpha: 'α',
  beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ',
  omega: 'ω', Omega: 'Ω', frac12: '½', frac14: '¼', frac34: '¾', sup2: '²', sup3: '³', shy: '',
};

function decodeEntities(input) {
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

function parseAttrs(raw) {
  const attrs = {};
  const re = /([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = re.exec(raw))) {
    attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

function parseHtml(html) {
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const pushText = (t) => {
    if (t) top().children.push({ text: decodeEntities(t) });
  };
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<\/\s*([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  let last = 0;
  let m;
  while ((m = re.exec(html))) {
    pushText(html.slice(last, m.index));
    last = re.lastIndex;
    if (m[1]) {
      const tag = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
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
          if (close) {
            re.lastIndex += close.index + close[0].length;
            last = re.lastIndex;
            stack.pop();
          }
        }
      }
    }
  }
  pushText(html.slice(last));
  return root;
}

function findAll(node, pred, out = []) {
  for (const ch of node.children || []) {
    if (ch.text !== undefined) continue;
    if (pred(ch)) out.push(ch);
    findAll(ch, pred, out);
  }
  return out;
}

function hasClass(node, cls) {
  return Boolean(node && node.attrs && (node.attrs.class || '').split(/\s+/).includes(cls));
}

/** 把 MathML 线性化成一行可读文本（跳过 annotation-xml 里重复的语义副本） */
function mathText(node) {
  let out = '';
  for (const ch of node.children || []) {
    if (ch.text !== undefined) {
      out += ch.text;
      continue;
    }
    const tag = ch.tag;
    if (tag === 'annotation' || tag === 'annotation-xml') continue;
    if (ch.attrs && ch.attrs.alttext) {
      out += ch.attrs.alttext;
      continue;
    }
    const inner = mathText(ch);
    switch (tag) {
      case 'msup':
      case 'msub': {
        const parts = (ch.children || []).filter((x) => x.tag);
        if (parts.length >= 2) {
          const base = mathText(parts[0]);
          const rest = parts.slice(1).map(mathText).join('');
          out += tag === 'msup' ? `${base}^{${rest}}` : `${base}_{${rest}}`;
        } else out += inner;
        break;
      }
      case 'mfrac': {
        const parts = (ch.children || []).filter((x) => x.tag);
        if (parts.length >= 2) out += `(${mathText(parts[0])})/(${mathText(parts[1])})`;
        else out += inner;
        break;
      }
      case 'msqrt':
        out += `√(${inner})`;
        break;
      case 'mroot': {
        const parts = (ch.children || []).filter((x) => x.tag);
        out += parts.length >= 2 ? `root(${mathText(parts[1])})(${mathText(parts[0])})` : inner;
        break;
      }
      case 'mfenced':
        out += `${ch.attrs.open ?? '('}${inner}${ch.attrs.close ?? ')'}`;
        break;
      case 'mtable': {
        const rows = (ch.children || []).filter((x) => x.tag === 'mtr' || x.tag === 'mlabeledtr');
        out += rows.map((r) => (r.children || []).filter((x) => x.tag === 'mtd').map(mathText).join(' ')).join('; ');
        break;
      }
      case 'mspace':
        out += ' ';
        break;
      case 'mover':
      case 'munder':
      case 'munderover': {
        const parts = (ch.children || []).filter((x) => x.tag);
        out += parts.length ? mathText(parts[0]) + (parts.length > 1 ? ` ${parts.slice(1).map(mathText).join(' ')}` : '') : inner;
        break;
      }
      default:
        out += inner;
    }
  }
  return out;
}

function textOf(node, opts = {}) {
  let out = '';
  for (const ch of node.children || []) {
    if (ch.text !== undefined) {
      out += ch.text;
      continue;
    }
    const tag = ch.tag;
    if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'svg') continue;
    const type = ch.attrs['data-type'] || '';
    if (opts.skipExercises !== false && type === 'injected-exercise') continue;
    if (tag === 'math') {
      const alt = (ch.attrs.alttext || '').trim();
      out += ` ${alt || mathText(ch)} `;
      continue;
    }
    if (tag === 'br') {
      out += ' ';
      continue;
    }
    if (tag === 'img') {
      const alt = (ch.attrs.alt || '').trim();
      if (alt && !/^\.+$/.test(alt)) out += ` ${alt} `;
      continue;
    }
    if (type === 'newline') {
      out += '\n';
      continue;
    }
    out += textOf(ch, opts);
    if (/^(p|li|div|td|th|tr|h[1-6]|dd|dt|figcaption)$/.test(tag)) out += ' ';
  }
  return out;
}

function clean(input) {
  return String(input || '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function oneLine(input) {
  return clean(input).replace(/\s*\n\s*/g, ' ');
}

function cleanCode(input) {
  return String(input || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function truncate(s, max) {
  const t = String(s || '').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function stripTags(html) {
  const root = parseHtml(String(html || ''));
  return clean(textOf(root));
}

/* ------------------------------------------------------------------ */
/* 正文提取                                                             */
/* ------------------------------------------------------------------ */

function collectTitle(node) {
  const labels = findAll(node, (n) => hasClass(n, 'os-title-label') || hasClass(n, 'os-subtitle-label') || hasClass(n, 'os-title') || hasClass(n, 'os-subtitle'));
  const texts = [];
  for (const el of labels) {
    if (hasClass(el, 'os-title') && findAll(el, (n) => hasClass(n, 'os-title-label')).length) continue;
    if (hasClass(el, 'os-subtitle') && findAll(el, (n) => hasClass(n, 'os-subtitle-label')).length) continue;
    const t = clean(textOf(el));
    if (t && !texts.includes(t)) texts.push(t);
  }
  return texts.join(' · ');
}

function isTitleElement(node) {
  if (!node || !node.tag) return false;
  if (hasClass(node, 'os-title') || hasClass(node, 'os-subtitle') || hasClass(node, 'os-title-label') || hasClass(node, 'os-subtitle-label')) return true;
  if ((node.tag === 'h3' || node.tag === 'h4' || node.tag === 'h5') && node.attrs['data-type'] === 'title') return true;
  return false;
}

/** 把提示框 / 例题 / 静态练习的正文压平成条目列表 */
function collectFlatItems(node, items, depth = 0) {
  if (depth > 8) return;
  for (const ch of node.children || []) {
    if (ch.text !== undefined) continue;
    const tag = ch.tag;
    const type = ch.attrs['data-type'] || '';
    if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'svg') continue;
    if (isTitleElement(ch)) continue;
    if (type === 'injected-exercise') continue;
    if (type === 'media' || tag === 'figure') continue;
    if (tag === 'p') {
      const t = oneLine(textOf(ch));
      if (t) items.push(t);
      continue;
    }
    if (tag === 'li') {
      const t = oneLine(textOf(ch));
      if (t) items.push(t);
      continue;
    }
    if (tag === 'ul' || tag === 'ol') {
      for (const li of ch.children.filter((x) => x.tag === 'li')) {
        const t = oneLine(textOf(li));
        if (t) items.push(t);
      }
      continue;
    }
    if (tag === 'table') {
      for (const tr of findAll(ch, (n) => n.tag === 'tr')) {
        const cells = tr.children.filter((c) => c.tag === 'td' || c.tag === 'th').map((c) => clean(textOf(c))).filter(Boolean);
        if (cells.length) items.push(cells.join(' | '));
      }
      continue;
    }
    if (tag === 'pre' || type === 'code') {
      const t = cleanCode(textOf(ch));
      if (t) items.push(t);
      continue;
    }
    if (tag === 'blockquote') {
      const t = clean(textOf(ch));
      if (t) items.push(t);
      continue;
    }
    if (tag === 'dl') {
      for (const dt of findAll(ch, (n) => n.tag === 'dt')) {
        const t = clean(textOf(dt));
        if (t) items.push(t);
      }
      continue;
    }
    collectFlatItems(ch, items, depth + 1);
  }
}

function extractBlocks(node, out, ctx) {
  for (const ch of node.children || []) {
    if (ch.text !== undefined) continue;
    const tag = ch.tag;
    const type = ch.attrs['data-type'] || '';

    if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'svg' || tag === 'nav' || tag === 'button') continue;
    if (type === 'injected-exercise') {
      collectExercise(ch, ctx);
      continue;
    }
    if (type === 'document-title') continue;
    if (type === 'media') continue;

    if (tag === 'section' && hasClass(ch, 'learning-objectives')) continue;

    if (/^h[1-6]$/.test(tag)) {
      if (isTitleElement(ch) && findAll(ch, (n) => hasClass(n, 'os-title-label') || hasClass(n, 'os-subtitle-label')).length) continue;
      const t = oneLine(textOf(ch));
      if (t && t.length <= 160) out.push({ type: 'heading', text: t });
      continue;
    }
    if (tag === 'p') {
      const t = oneLine(textOf(ch));
      if (t) out.push({ type: 'paragraph', text: truncate(t, 1800) });
      continue;
    }
    if (tag === 'ul' || tag === 'ol') {
      if (type === 'question-answers') continue;
      const items = ch.children.filter((x) => x.tag === 'li').map((li) => oneLine(textOf(li))).filter(Boolean).map((t) => truncate(t, 600));
      if (items.length) out.push({ type: 'list', items: items.slice(0, 30) });
      continue;
    }
    if (tag === 'table') {
      const rows = [];
      for (const tr of findAll(ch, (n) => n.tag === 'tr')) {
        const cells = tr.children.filter((c) => c.tag === 'td' || c.tag === 'th').map((c) => clean(textOf(c))).filter(Boolean);
        if (cells.length) rows.push(truncate(cells.join(' | '), 400));
      }
      if (rows.length) out.push({ type: 'list', items: rows.slice(0, 30) });
      continue;
    }
    if (tag === 'pre' || type === 'code') {
      const t = cleanCode(textOf(ch));
      if (t) out.push({ type: 'code', text: truncate(t, 3000) });
      continue;
    }
    if (tag === 'blockquote') {
      const t = clean(textOf(ch));
      if (t) out.push({ type: 'quote', text: truncate(t, 1200) });
      continue;
    }
    if (tag === 'figure') {
      const caps = findAll(ch, (n) => n.tag === 'figcaption').map((c) => clean(textOf(c))).filter(Boolean);
      if (caps.length) out.push({ type: 'paragraph', text: `[Figure] ${truncate(caps.join(' '), 600)}` });
      continue;
    }
    if (tag === 'dl') {
      const items = [];
      for (const dt of findAll(ch, (n) => n.tag === 'dt')) {
        const term = clean(textOf(dt));
        if (term) items.push(truncate(term, 300));
      }
      if (items.length) out.push({ type: 'list', items });
      continue;
    }
    if (type === 'note' || type === 'example' || type === 'exercise') {
      const title = collectTitle(ch);
      const items = [];
      collectFlatItems(ch, items);
      if (title || items.length) {
        out.push({
          type: type === 'example' ? 'example' : 'note',
          ...(title ? { title: truncate(title, 140) } : {}),
          items: items.map((t) => truncate(t, 900)).slice(0, 20),
        });
      }
      continue;
    }
    if (tag === 'div' || tag === 'section' || tag === 'aside' || tag === 'article' || tag === 'details' || tag === 'main' || tag === 'span') {
      extractBlocks(ch, out, ctx);
      continue;
    }
    // 其他标签（a / em / strong 等）里偶尔包裹块级内容：继续深入
    if (findAll(ch, (n) => /^(p|ul|ol|table|pre|h[1-6]|div|section)$/.test(n.tag)).length) {
      extractBlocks(ch, out, ctx);
    }
  }
}

function collectExercise(node, ctx) {
  if (ctx.exercise) return;
  const questions = findAll(node, (n) => n.attrs['data-type'] === 'exercise-question');
  for (const q of questions) {
    const formats = q.attrs['data-formats'] || '';
    if (formats && !/multiple-choice/.test(formats)) continue;
    if (q.attrs['data-is-multipart'] === 'true' || q.attrs['data-is-multipart'] === 'True') continue;
    const stem = findAll(q, (n) => n.attrs['data-type'] === 'question-stem')[0];
    if (!stem) continue;
    const question = clean(textOf(stem));
    if (!question || question.length < 6) continue;
    const answerNodes = findAll(q, (n) => n.attrs['data-type'] === 'question-answer');
    if (answerNodes.length < 2 || answerNodes.length > 6) continue;
    const options = [];
    let correct = -1;
    let valid = true;
    for (const a of answerNodes) {
      const content = findAll(a, (n) => n.attrs['data-type'] === 'answer-content')[0] || a;
      const t = clean(textOf(content));
      if (!t) {
        valid = false;
        break;
      }
      options.push(truncate(t, 240));
      if (parseFloat(a.attrs['data-correctness'] || '0') >= 0.5) {
        if (correct !== -1) valid = false;
        correct = options.length - 1;
      }
    }
    if (!valid || correct < 0) continue;
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) continue;
    ctx.exercise = {
      question: truncate(question, 600),
      options,
      answer: correct,
      explanation: `正确答案：${String.fromCharCode(65 + correct)}. ${options[correct]}。原题未附解析，可回看本节正文核对依据。`,
    };
    return;
  }
}

function dedupeBlocks(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.type === 'paragraph' && !b.text) continue;
    if (b.type === 'list' && (!b.items || !b.items.length)) continue;
    if (b.type === 'code' && !b.text) continue;
    if ((b.type === 'note' || b.type === 'example') && (!b.items || !b.items.length)) continue;
    const prev = out[out.length - 1];
    if (prev && b.type === 'heading' && prev.type === 'heading' && prev.text === b.text) continue;
    if (prev && b.type === 'list' && prev.type === 'list' && JSON.stringify(prev.items) === JSON.stringify(b.items)) continue;
    if (prev && b.type === 'paragraph' && prev.type === 'paragraph' && prev.text === b.text) continue;
    out.push(b);
  }
  return out;
}

function parseSection(xhtml, fallbackTitle) {
  const root = parseHtml(xhtml);
  const page = findAll(root, (n) => n.attrs['data-type'] === 'page')[0];
  if (!page) return null;

  const titleEl = findAll(page, (n) => n.attrs['data-type'] === 'document-title')[0];
  const title = (titleEl && oneLine(textOf(titleEl))) || oneLine(fallbackTitle || '');

  const keyPoints = [];
  for (const sec of findAll(page, (n) => n.tag === 'section' && hasClass(n, 'learning-objectives'))) {
    for (const li of findAll(sec, (n) => n.tag === 'li')) {
      const t = oneLine(textOf(li));
      if (t && t.length > 2 && !/^by the end of this section/i.test(t)) keyPoints.push(truncate(t, 180));
    }
  }

  const ctx = { exercise: null };
  for (const ex of findAll(page, (n) => n.attrs['data-type'] === 'injected-exercise')) collectExercise(ex, ctx);
  const rawBlocks = [];
  extractBlocks(page, rawBlocks, ctx);
  const content = dedupeBlocks(rawBlocks).slice(0, 140);

  const plainParts = content.map((b) => {
    if (b.text) return b.text;
    if (b.title && b.items) return `${b.title} ${b.items.join(' ')}`;
    if (b.items) return b.items.join(' ');
    return '';
  });
  const words = plainParts.join(' ').split(/\s+/).filter(Boolean).length;

  let summary = '';
  const firstPara = content.find((b) => b.type === 'paragraph' && b.text && b.text.length > 30);
  if (firstPara) summary = truncate(firstPara.text, 150);
  else {
    const firstAny = content.find((b) => b.text || (b.items && b.items.length));
    if (firstAny) summary = truncate(firstAny.text || firstAny.items.join(' '), 150);
  }

  if (!keyPoints.length) {
    const loIdx = content.findIndex((b) => b.type === 'heading' && /^learning objectives$/i.test(b.text || ''));
    if (loIdx >= 0) {
      for (let i = loIdx + 1; i < content.length; i += 1) {
        if (content[i].type === 'heading') break;
        if (content[i].type === 'list') {
          for (const item of content[i].items || []) keyPoints.push(truncate(item, 180));
          if (keyPoints.length) break;
        }
      }
    }
  }
  if (!keyPoints.length) {
    for (const b of content) {
      if ((b.type === 'note' || b.type === 'example') && /learning objectives/i.test(b.title || '')) {
        for (const item of b.items || []) {
          if (!/^by the end of this section/i.test(item)) keyPoints.push(truncate(item, 180));
        }
        if (keyPoints.length) break;
      }
    }
  }
  if (!keyPoints.length) {
    for (const b of content) {
      if (b.type === 'heading' && b.text && !/^(learning objectives|introduction|(section )?key terms|chapter (review|summary)|section review)$/i.test(b.text)) {
        keyPoints.push(truncate(b.text, 120));
        if (keyPoints.length >= 5) break;
      }
    }
  }
  if (!keyPoints.length && summary) keyPoints.push(truncate(summary, 120));

  const duration = Math.max(120, Math.min(3600, Math.round(words / 3.2 + 45)));

  return {
    title: truncate(title, 140),
    summary: summary || truncate(title, 120),
    keyPoints: keyPoints.slice(0, 5),
    duration,
    words,
    content,
    exercise: ctx.exercise || undefined,
  };
}

/* ------------------------------------------------------------------ */
/* 抓取                                                                 */
/* ------------------------------------------------------------------ */

async function fetchText(url, attempt = 1) {
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': UA, accept: 'application/json,text/html,application/xhtml+xml,*/*' },
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (err) {
    if (attempt >= 4) throw new Error(`${url} -> ${err.message}`);
    await new Promise((r) => setTimeout(r, 400 * attempt));
    return fetchText(url, attempt + 1);
  }
}

async function fetchJson(url) {
  const text = await fetchText(url);
  return JSON.parse(text);
}

function licenseShort(url, name, version) {
  const u = String(url || '');
  if (/by-nc-sa/i.test(u)) return `CC BY-NC-SA ${version || '4.0'}`;
  if (/by-nc/i.test(u)) return `CC BY-NC ${version || '4.0'}`;
  if (/by-sa/i.test(u)) return `CC BY-SA ${version || '4.0'}`;
  if (/by/i.test(u)) return `CC BY ${version || '4.0'}`;
  return `${name || 'Creative Commons'} ${version || ''}`.trim();
}

function flattenTree(node, out = []) {
  out.push(node);
  for (const child of node.contents || []) flattenTree(child, out);
  return out;
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

async function fetchBook(book) {
  const t0 = Date.now();
  const detail = await fetchJson(`${API}/${book.id}/`);
  if (detail.book_state && detail.book_state !== 'live') throw new Error(`book ${book.id} is ${detail.book_state}`);
  const slug = detail.meta?.slug;
  const bookUuid = detail.book_uuid || detail.cnx_id;
  const rexLink = detail.webview_rex_link || `https://openstax.org/books/${slug}/pages/1-introduction`;
  const pageHtml = await fetchText(rexLink);
  const archiveVersion = (pageHtml.match(/"archiveVersion":"([0-9.]+)"/) || [])[1];
  const contentVersion = (pageHtml.match(/"contentVersion":"([0-9a-f]+)"/) || [])[1];
  if (!archiveVersion || !contentVersion) throw new Error(`${slug}: 无法解析 archiveVersion/contentVersion`);

  const contents = await fetchJson(`${ARCHIVE}/${archiveVersion}/contents/${bookUuid}@${contentVersion}.json`);
  const flat = flattenTree(contents.tree);
  let sections = flat.filter((n) => n.toc_type === 'book-content' && n.toc_target_type === 'numbered-section' && n.slug);
  if (MAX_SECTIONS > 0) sections = sections.slice(0, MAX_SECTIONS);
  if (!sections.length) throw new Error(`${slug}: 没有找到 numbered-section`);

  console.log(`[${book.key}] ${detail.title} · ${sections.length} 节 · archive ${archiveVersion}@${contentVersion}`);

  let done = 0;
  const lessons = await mapPool(sections, 6, async (node) => {
    const nodeUuid = String(node.id).split('@')[0];
    const url = `${ARCHIVE}/${archiveVersion}/contents/${bookUuid}@${contentVersion}:${nodeUuid}.xhtml`;
    const xhtml = await fetchText(url);
    const tocTitle = oneLine(stripTags(node.title));
    const parsed = parseSection(xhtml, tocTitle);
    done += 1;
    if (done % 25 === 0 || done === sections.length) console.log(`[${book.key}] ${done}/${sections.length}`);
    if (!parsed || parsed.content.length === 0) return null;
    const lesson = {
      id: node.slug,
      title: parsed.title || tocTitle,
      summary: parsed.summary,
      keyPoints: parsed.keyPoints,
      duration: parsed.duration,
      mode: 'reading',
      sourceUrl: `https://openstax.org/books/${slug}/pages/${node.slug}`,
      content: parsed.content,
    };
    if (parsed.exercise) lesson.exercise = parsed.exercise;
    return lesson;
  });

  const cleanLessons = lessons.filter(Boolean);
  const contentFile = `courses/open-${book.key}.js`;
  const contentMap = {};
  for (const l of cleanLessons) contentMap[l.id] = l.content;
  const licenseName = detail.license_name || '';
  const licenseVersion = detail.license_version || '';
  const licenseUrl = detail.license_url || '';
  const license = licenseShort(licenseUrl, licenseName, licenseVersion);
  const authors = (detail.authors || []).map((a) => a?.value?.name).filter(Boolean);
  const intro = truncate(stripTags(detail.description), 280);
  const chapters = flat.filter((n) => n.toc_type === 'chapter' && n.title).map((n) => stripTags(n.title)).filter(Boolean);

  const course = {
    id: `openstax-${slug}`,
    title: `${book.titleZh} · ${detail.title}`,
    subtitle: `OpenStax 开放教材 · 英文原版 · ${license}`,
    stageId: book.stageId,
    gradeId: book.gradeId,
    subjectId: book.subjectId,
    level: book.level,
    featured: false,
    tags: book.tags,
    intro: intro || `OpenStax 开放教材《${detail.title}》，英文原版，共 ${chapters.length} 章 ${cleanLessons.length} 节。`,
    objectives: [
      `按章节阅读 OpenStax《${detail.title}》英文原版教材`,
      '完成每节随堂练习，并用课程笔记整理术语与要点',
      '结合要点回顾与原文链接，按自己的节奏复习',
      '阅读进度、练习与笔记均保存在本机，离线也能继续',
    ],
    source: {
      name: 'OpenStax',
      title: detail.title,
      authors,
      license,
      licenseName: `${licenseName} ${licenseVersion}`.trim(),
      licenseUrl,
      licenseText: stripTags(detail.license_text || ''),
      sourceUrl: `https://openstax.org/details/books/${slug}`,
      retrievedAt: new Date().toISOString().slice(0, 10),
      archive: `${archiveVersion}@${contentVersion}`,
      note: '正文为 OpenStax 英文原版，仅做结构化提取（段落、列表、提示框、随堂练习），未改写原文；界面与学习工具由学汇提供。',
    },
    contentFile,
    lessons: cleanLessons.map((l) => ({
      id: l.id,
      title: l.title,
      summary: truncate(l.summary, 120),
      keyPoints: l.keyPoints.slice(0, 3).map((k) => truncate(k, 100)),
      duration: l.duration,
      mode: 'reading',
      sourceUrl: l.sourceUrl,
      ...(l.exercise ? { exercise: l.exercise } : {}),
    })),
  };
  fs.mkdirSync(OUT_CONTENT_DIR, { recursive: true });
  const contentJs = `window.__XUEHUI_BOOKS__=window.__XUEHUI_BOOKS__||{};window.__XUEHUI_BOOKS__[${JSON.stringify(course.id)}]=${JSON.stringify(contentMap)};
`;
  fs.writeFileSync(path.join(OUT_CONTENT_DIR, `open-${book.key}.js`), contentJs, 'utf8');
  const contentKb = (contentJs.length / 1024).toFixed(0);
  const catalogKb = (JSON.stringify(course).length / 1024).toFixed(0);
  console.log(`[${book.key}] 完成：${cleanLessons.length} 节，内容 ${contentKb} KB，目录 ${catalogKb} KB，用时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return course;
}

async function main() {
  const picked = BOOKS.filter((b) => !ONLY || ONLY.includes(b.key));
  if (!picked.length) throw new Error(`没有匹配的书：${ONLY?.join(',')}`);
  const books = [];
  for (const book of picked) {
    books.push(await fetchBook(book));
  }
  const snapshot = {
    generatedAt: new Date().toISOString(),
    source: 'OpenStax (https://openstax.org)',
    note: '开放教材目录：正文按书拆分为 public/courses/open-<key>.js，运行时按需加载；许可与署名见每门课程的 source 字段。',
    books,
  };
  const json = JSON.stringify(snapshot);
  fs.mkdirSync(path.dirname(OUT_CATALOG), { recursive: true });
  fs.writeFileSync(OUT_CATALOG, `${json}\n`, 'utf8');
  const lessonCount = books.reduce((n, b) => n + b.lessons.length, 0);
  const withExercise = books.reduce((n, b) => n + b.lessons.filter((l) => l.exercise).length, 0);
  console.log(`\n已写入 ${path.relative(ROOT, OUT_CATALOG)}（目录 ${(json.length / 1024).toFixed(0)} KB）与 ${path.relative(ROOT, OUT_CONTENT_DIR)}/open-*.js`);
  console.log(`书 ${books.length} 本 · 课时 ${lessonCount} 节 · 含练习 ${withExercise} 节`);
}

main().catch((err) => {
  console.error('拉取失败：', err.message);
  process.exit(1);
});
