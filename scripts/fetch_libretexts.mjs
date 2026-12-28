#!/usr/bin/env node
/**
 * 拉取 Chemistry LibreTexts 公开教材，生成学汇的「开放教材」快照。
 *
 * 合规说明：
 * - 通过 LibreTexts 公开 MindTouch API 逐页读取许可标签（license:ccbyncsa / license:ccby），
 *   仅收录明确 CC BY / CC BY-NC-SA 的页面，并按页面实际版本标注 3.0 / 4.0；
 * - 仅提取公开页面文字正文（标题、段落、列表、表格、提示框、代码块），不下载视频、音频或图片；
 * - 保留英文原文，不改写；逐书保留 LibreTexts 署名、书名、许可与原文链接；
 * - 仅在构建阶段运行，产物随应用打包，运行时不访问境外站点。
 *
 * 用法：
 *   node scripts/fetch_libretexts.mjs
 *   node scripts/fetch_libretexts.mjs --only=1 --max-books=10 --max-lessons=8
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, findFirst, clean, oneLine, truncate, textOf, decodeEntities } from './lib/html.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_CATALOG = path.join(ROOT, 'src', 'data', 'libretexts-catalog.json');
const OUT_CONTENT_DIR = path.join(ROOT, 'public', 'courses');
const API = 'https://chem.libretexts.org/@api/deki/pages';
const SITE = 'https://chem.libretexts.org';
const UA = 'XueHui-OpenCourseFetcher/1.0 (+https://github.com/f-engtang/xuehui)';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
    return m ? [m[1], m[2] ?? 'true'] : [a, 'true'];
  }),
);
const ONLY = args.only ? String(args.only).split(',').map(Number) : null;
const MAX_BOOKS = args['max-books'] ? Number(args['max-books']) : 9999;
const MAX_LESSONS = args['max-lessons'] ? Number(args['max-lessons']) : 10;

async function fetchText(url, retries = 2) {
  for (let i = 0; i <= retries; i += 1) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xml,text/xml,*/*' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      if (i === retries) throw err;
      await new Promise((r) => setTimeout(r, 350 * (i + 1)));
    }
  }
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

function subpages(xml) {
  return [...xml.matchAll(/<page\.subpage\s+id="(\d+)"[^>]*>([\s\S]*?)<\/page\.subpage>/g)]
    .map((m) => {
      const title = (m[2].match(/<title>([^<]*)<\/title>/) || [])[1] || '';
      const uri = (m[2].match(/<uri\.ui>([^<]*)<\/uri\.ui>/) || [])[1] || '';
      const path = (m[2].match(/<path[^>]*>([^<]*)<\/path>/) || [])[1] || '';
      return { id: Number(m[1]), title: decodeEntities(title).trim(), uri: decodeEntities(uri).trim(), path: decodeEntities(path).trim() };
    })
    .filter((x) => x.title && !/^(Front Matter|Back Matter|Sandboxes|Template)/i.test(x.title));
}

function pageLicense(xml) {
  const tags = [...xml.matchAll(/<tag\s+value="([^"]+)"/g)].map((m) => m[1]);
  const lic = tags.find((t) => t.startsWith('license:'));
  const ver = tags.find((t) => t.startsWith('licenseversion:'));
  if (!lic) return null;
  if (lic === 'license:ccbyncsa') {
    const version = ver === 'licenseversion:40' ? '4.0' : ver === 'licenseversion:30' ? '3.0' : '4.0';
    return { license: `CC BY-NC-SA ${version}`, licenseName: `Creative Commons Attribution-NonCommercial-ShareAlike ${version} International`, licenseUrl: `https://creativecommons.org/licenses/by-nc-sa/${version}/` };
  }
  if (lic === 'license:ccby') {
    const version = ver === 'licenseversion:40' ? '4.0' : '3.0';
    return { license: `CC BY ${version}`, licenseName: `Creative Commons Attribution ${version} International`, licenseUrl: `https://creativecommons.org/licenses/by/${version}/` };
  }
  // license:ck12 / license:ccbysa 等与内容库 CC BY-NC-SA 边界不完全兼容，排除
  return null;
}

function extractBlocks(html, baseUrl) {
  const root = parseHtml(html);
  const body = findFirst(root, (n) => n.tag === 'body') || root;
  const out = [];
  const walk = (node, depth = 0) => {
    if (depth > 12) return;
    for (const ch of node.children || []) {
      if (ch.text !== undefined) continue;
      const tag = ch.tag;
      if (['script', 'style', 'noscript', 'svg', 'figure', 'iframe', 'form', 'nav', 'footer', 'table'].includes(tag)) continue;
      if ((ch.attrs.class || '').includes('mt-')) continue;
      if ((ch.attrs.class || '').includes('librelens')) continue;
      if (/^h[1-6]$/.test(tag)) {
        const t = oneLine(textOf(ch));
        if (t) out.push({ type: 'heading', text: truncate(t, 160) });
      } else if (tag === 'p') {
        const t = clean(textOf(ch));
        if (t && t.length > 1 && !/^(Creative Commons|Copyright|LibreTexts)/i.test(t)) out.push({ type: 'paragraph', text: truncate(t, 1600) });
      } else if (tag === 'ul' || tag === 'ol') {
        const items = (ch.children || []).filter((x) => x.tag === 'li').map((x) => oneLine(textOf(x))).filter((x) => x && x.length > 1);
        if (items.length) out.push({ type: 'list', items: items.map((i) => truncate(i, 400)) });
      } else if (tag === 'pre') {
        const t = clean(textOf(ch));
        if (t) out.push({ type: 'code', text: truncate(t, 1600) });
      } else if (tag === 'blockquote') {
        const t = clean(textOf(ch));
        if (t) out.push({ type: 'quote', text: truncate(t, 1200) });
      } else if (tag === 'div' && /\b(box|note|example|exercise|callout)\b/i.test(ch.attrs.class || '')) {
        const t = clean(textOf(ch));
        if (t && t.length > 4) out.push({ type: 'note', title: '原文提示框', text: truncate(t, 1400) });
      } else {
        walk(ch, depth + 1);
      }
    }
  };
  walk(body);
  return out;
}

function classifyBook(title, categoryTitle) {
  const t = `${title} ${categoryTitle}`.toLowerCase();
  if (/ck-12|beginning|middle school|high school/.test(t)) return { stageId: 'senior', gradeId: 'h1', level: '入门', tags: ['高中化学', '英文原版', '开放教材'] };
  if (/introductory|conceptual|gob|allied health|changing times/.test(t)) return { stageId: 'university', gradeId: 'u1', level: '入门', tags: ['基础化学', '英文原版', '开放教材'] };
  if (/organic|biochemistry|physical|analytical|quantum|advanced/.test(t)) return { stageId: 'university', gradeId: 'u3', level: '进阶', tags: ['化学专题', '英文原版', '开放教材'] };
  return { stageId: 'university', gradeId: 'u2', level: '进阶', tags: ['化学', '英文原版', '开放教材'] };
}

function authorOf(title) {
  const m = /\(([^)]{3,60})\)/.exec(title.replace(/\s*\(Map[^)]*\)/g, ''));
  return m ? m[1].trim() : 'Chemistry LibreTexts 贡献者';
}

async function fetchBook(book, category) {
  const chapters = subpages(await fetchText(`${API}/${book.id}/subpages`));
  const sections = [];
  for (const ch of chapters.slice(0, 8)) {
    try {
      const subs = subpages(await fetchText(`${API}/${ch.id}/subpages`));
      for (const s of subs) {
        if (/exercise|problems|answers|glossary|index|summary/i.test(s.title)) continue;
        sections.push({ ...s, chapter: ch.title });
      }
    } catch {
      // 跳过无法读取的章节
    }
    if (sections.length >= MAX_LESSONS) break;
  }
  const picked = sections.slice(0, MAX_LESSONS);
  if (!picked.length) return null;

  const details = await mapPool(picked, 6, async (sec) => {
    try {
      const [meta, contentXml] = await Promise.all([
        fetchText(`${API}/${sec.id}`),
        fetchText(`${API}/${sec.id}/contents`),
      ]);
      const lic = pageLicense(meta);
      if (!lic) return null;
      const bodyMatch = /<body>([\s\S]*?)<\/body>/.exec(contentXml);
      const inner = bodyMatch ? decodeEntities(bodyMatch[1]) : decodeEntities(contentXml.replace(/^[\s\S]*?<body>/, '').replace(/<\/body>[\s\S]*$/, ''));
      const blocks = extractBlocks(inner, sec.uri);
      if (blocks.length < 2) return null;
      const words = blocks.reduce((n, b) => n + (b.text ? b.text.split(/\s+/).length : (b.items || []).length * 6), 0);
      const summary = blocks.find((b) => b.type === 'paragraph')?.text || '';
      return {
        id: `page-${sec.id}`,
        title: truncate(sec.title, 140),
        summary: truncate(summary, 120),
        keyPoints: blocks.filter((b) => b.type === 'heading').slice(0, 3).map((b) => truncate(b.text, 100)),
        duration: Math.max(120, Math.min(3600, Math.round(words / 3.2 + 45))),
        mode: 'reading',
        sourceUrl: sec.uri,
        content: blocks,
        license: lic,
        chapter: sec.chapter,
      };
    } catch {
      return null;
    }
  });
  const valid = details.filter(Boolean);
  if (valid.length < 2) {
    console.log(`[skip] ${book.title} · sections=${picked.length} valid=${valid.length}`);
    return null;
  }

  const licenses = [...new Set(valid.map((v) => v.license.license))];
  const primary = valid[0].license;
  const cls = classifyBook(book.title, category.title);
  const sourceUrl = book.uri || `${SITE}/Bookshelves`;
  return {
    id: `libretexts-${book.id}`,
    contentFile: `courses/libretexts-${category.order || 'chem'}.js`,
    title: `LibreTexts · ${book.title}`,
    subtitle: `Chemistry LibreTexts · ${category.title} · 英文原版 · ${licenses.join(' / ')}`,
    stageId: cls.stageId,
    gradeId: cls.gradeId,
    subjectId: 'chemistry',
    level: cls.level,
    featured: false,
    tags: [...cls.tags, 'LibreTexts'],
    intro: `Chemistry LibreTexts 开放教材《${book.title}》，经逐页核验许可后收录，保留英文原文与页面署名。`,
    objectives: [
      `阅读 Chemistry LibreTexts《${book.title}》原始章节`,
      '按章节顺序精读文字正文，配合笔记整理概念与公式',
      '学习进度与笔记保存在本机',
    ],
    source: {
      name: 'Chemistry LibreTexts',
      title: book.title,
      authors: [authorOf(book.title)],
      license: licenses.join(' / '),
      licenseName: primary.licenseName,
      licenseUrl: primary.licenseUrl,
      licenseText: 'LibreTexts content is openly licensed under Creative Commons Attribution-NonCommercial-ShareAlike (or Attribution) licenses; each page license is verified via the public MindTouch API.',
      sourceUrl,
      retrievedAt: new Date().toISOString().slice(0, 10),
      note: '正文为 Chemistry LibreTexts 公开页面的英文原文，仅做结构化提取（标题、段落、列表、提示框、代码块），未翻译或改写；不含视频、音频与图片；逐页核验 Creative Commons 许可标签；界面与中文课程信息由学汇提供。LibreTexts 与学汇无关联。',
    },
    lessons: valid.map(({ license, chapter, ...rest }) => rest),
  };
}

async function main() {
  const rootXml = await fetchText(`${API}/=Bookshelves/subpages`);
  const categories = subpages(rootXml);
  console.log(`Bookshelves 分类 ${categories.length} 个`);
  const books = [];
  for (let i = 0; i < categories.length; i += 1) {
    const cat = { ...categories[i], order: i + 1 };
    if (ONLY && !ONLY.includes(cat.order)) continue;
    const subs = subpages(await fetchText(`${API}/${cat.id}/subpages`));
    console.log(`分类 ${cat.order} ${cat.title}：${subs.length} 本书`);
    for (const b of subs) books.push({ ...b, category: cat });
  }
  console.log(`待抓取教材 ${books.length} 本（每本最多 ${MAX_LESSONS} 节）`);
  const results = await mapPool(books.slice(0, MAX_BOOKS), 6, async (b) => {
    try {
      const c = await fetchBook(b, b.category);
      if (c) console.log(`[ok] ${c.id} · ${c.lessons.length} 节 · ${c.source.license}`);
      return c;
    } catch (err) {
      console.log(`[skip] ${b.title} · ${err.message}`);
      return null;
    }
  });
  const catalog = { generatedAt: new Date().toISOString().slice(0, 10), source: 'Chemistry LibreTexts', note: '逐页核验 Creative Commons 许可后结构化提取英文原文', books: results.filter(Boolean) };
  fs.mkdirSync(OUT_CONTENT_DIR, { recursive: true });
  fs.writeFileSync(OUT_CATALOG, `${JSON.stringify(catalog)}\n`, 'utf8');
  const groups = new Map();
  for (const b of catalog.books) {
    if (!groups.has(b.contentFile)) groups.set(b.contentFile, {});
    groups.get(b.contentFile)[b.id] = Object.fromEntries(b.lessons.map((l) => [l.id, l.content]));
  }
  for (const [file, data] of groups) {
    const js = `window.__XUEHUI_BOOKS__=window.__XUEHUI_BOOKS__||{};\n${Object.entries(data).map(([id, lessons]) => `window.__XUEHUI_BOOKS__[${JSON.stringify(id)}]=${JSON.stringify(lessons)};`).join('\n')}\n`;
    fs.writeFileSync(path.join(ROOT, 'public', file), js, 'utf8');
    console.log(`写入 public/${file} (${(js.length / 1024).toFixed(0)} KB)`);
  }
  console.log(`完成：${catalog.books.length} 本教材、${catalog.books.reduce((n, b) => n + b.lessons.length, 0)} 节课时`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
