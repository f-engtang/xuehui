#!/usr/bin/env node
/**
 * 拉取 MIT OpenCourseWare 公开课程页面，生成学汇的「开放课程」快照。
 *
 * 合规说明：
 * - MIT OCW 全部课程材料以 CC BY-NC-SA 4.0 发布（每门课程页脚均附许可链接）；
 * - 仅提取公开 HTML 页面的文字正文（课程大纲、讲义说明、阅读与作业清单），不下载视频、音频或图片；
 * - 保留英文原文，不改写；逐课保留 MIT OCW 署名、课程编号、学期、许可与原课程链接；
 * - 仅在构建阶段运行，产物随应用打包，运行时不访问境外站点。
 *
 * 用法：
 *   node scripts/fetch_mit_ocw.mjs
 *   node scripts/fetch_mit_ocw.mjs --only=6      # 只抓取指定系号
 *   node scripts/fetch_mit_ocw.mjs --quota=3     # 每系最多 3 门（调试）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, findAll, findFirst, clean, oneLine, truncate, textOf, stripTags } from './lib/html.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_CATALOG = path.join(ROOT, 'src', 'data', 'ocw-catalog.json');
const OUT_CONTENT_DIR = path.join(ROOT, 'public', 'courses');
const OCW = 'https://ocw.mit.edu';
const UA = 'XueHui-OpenCourseFetcher/1.0 (+https://github.com/f-engtang/xuehui)';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
    return m ? [m[1], m[2] ?? 'true'] : [a, 'true'];
  }),
);
const ONLY = args.only ? String(args.only).split(',').map((s) => s.trim()) : null;
const QUOTA = args.quota ? Number(args.quota) : 9999;
const MAX_PAGES = args['max-pages'] ? Number(args['max-pages']) : 4;

/** 系号 → 学段 / 年级 / 科目 / 中文分类名 */
const DEPTS = {
  '1': { subjectId: 'engineering', stageId: 'university', gradeId: 'u2', label: '土木工程', quota: 9 },
  '2': { subjectId: 'engineering', stageId: 'university', gradeId: 'u2', label: '机械工程', quota: 10 },
  '3': { subjectId: 'engineering', stageId: 'university', gradeId: 'u3', label: '材料科学', quota: 8 },
  '4': { subjectId: 'engineering', stageId: 'university', gradeId: 'u2', label: '建筑学', quota: 4 },
  '5': { subjectId: 'chemistry', stageId: 'university', gradeId: 'u2', label: '化学', quota: 14 },
  '6': { subjectId: 'programming', stageId: 'university', gradeId: 'u2', label: '电子工程与计算机', quota: 20 },
  '7': { subjectId: 'biology', stageId: 'university', gradeId: 'u2', label: '生物学', quota: 12 },
  '8': { subjectId: 'physics', stageId: 'university', gradeId: 'u2', label: '物理学', quota: 14 },
  '9': { subjectId: 'psychology', stageId: 'university', gradeId: 'u2', label: '脑与认知科学', quota: 10 },
  '10': { subjectId: 'engineering', stageId: 'university', gradeId: 'u3', label: '化学工程', quota: 10 },
  '11': { subjectId: 'sociology', stageId: 'university', gradeId: 'u3', label: '城市研究', quota: 6 },
  '12': { subjectId: 'science', stageId: 'university', gradeId: 'u2', label: '地球与行星科学', quota: 9 },
  '14': { subjectId: 'economics', stageId: 'university', gradeId: 'u2', label: '经济学', quota: 14 },
  '15': { subjectId: 'business', stageId: 'university', gradeId: 'u2', label: '管理学', quota: 14 },
  '16': { subjectId: 'engineering', stageId: 'university', gradeId: 'u3', label: '航空航天', quota: 6 },
  '17': { subjectId: 'politics', stageId: 'university', gradeId: 'u2', label: '政治学', quota: 8 },
  '18': { subjectId: 'math', stageId: 'university', gradeId: 'u2', label: '数学', quota: 20 },
  '20': { subjectId: 'biology', stageId: 'university', gradeId: 'u3', label: '生物工程', quota: 6 },
  '21': { subjectId: 'history', stageId: 'university', gradeId: 'u1', label: '人文与历史', quota: 8 },
  '22': { subjectId: 'engineering', stageId: 'university', gradeId: 'u3', label: '核科学与工程', quota: 4 },
  '24': { subjectId: 'philosophy', stageId: 'university', gradeId: 'u2', label: '语言与哲学', quota: 9999 },
  '25': { subjectId: 'history', stageId: 'university', gradeId: 'u2', label: '历史', quota: 9999 },
  '14.126': { subjectId: 'economics', stageId: 'university', gradeId: 'u3', label: '博弈论', quota: 9999 },
  '21a': { subjectId: 'sociology', stageId: 'university', gradeId: 'u2', label: '人类学', quota: 9999 },
  '21g': { subjectId: 'english', stageId: 'university', gradeId: 'u2', label: '世界文学', quota: 9999 },
  '21h': { subjectId: 'history', stageId: 'university', gradeId: 'u2', label: '历史与文化', quota: 9999 },
  '21l': { subjectId: 'english', stageId: 'university', gradeId: 'u2', label: '文学与写作', quota: 9999 },
  '21m': { subjectId: 'arts', stageId: 'university', gradeId: 'u2', label: '音乐与艺术', quota: 9999 },
  '21w': { subjectId: 'english', stageId: 'university', gradeId: 'u2', label: '写作与修辞', quota: 9999 },
  'cc': { subjectId: 'philosophy', stageId: 'university', gradeId: 'u2', label: '通识核心', quota: 9999 },
  'cms': { subjectId: 'media', stageId: 'university', gradeId: 'u2', label: '媒体研究', quota: 9999 },
  'ec': { subjectId: 'science', stageId: 'university', gradeId: 'u2', label: '教育与技术', quota: 9999 },
  'es': { subjectId: 'engineering', stageId: 'university', gradeId: 'u2', label: '工程科学', quota: 9999 },
  'esd': { subjectId: 'engineering', stageId: 'university', gradeId: 'u3', label: '工程系统', quota: 9999 },
  'hst': { subjectId: 'health', stageId: 'university', gradeId: 'u3', label: '健康科学与技术', quota: 9999 },
  'ids': { subjectId: 'engineering', stageId: 'university', gradeId: 'u3', label: '系统设计与优化', quota: 9999 },
  'introduction': { subjectId: 'data', stageId: 'university', gradeId: 'u2', label: '数据工具入门', quota: 9999 },
  'mas': { subjectId: 'office', stageId: 'skills', gradeId: 'sk2', label: '管理与领导力', quota: 9999 },
  'pe': { subjectId: 'sports', stageId: 'university', gradeId: 'u1', label: '体育与身心健康', quota: 9999 },
  'res': { subjectId: 'science', stageId: 'university', gradeId: 'u2', label: '研究与教学模块', quota: 9999 },
  'res.ll': { subjectId: 'engineering', stageId: 'university', gradeId: 'u1', label: '工程导论', quota: 9999 },
  'sp': { subjectId: 'politics', stageId: 'university', gradeId: 'u2', label: '政策研究', quota: 9999 },
  'sts': { subjectId: 'history', stageId: 'university', gradeId: 'u2', label: '科技与社会', quota: 9999 },
  'wgs': { subjectId: 'sociology', stageId: 'university', gradeId: 'u2', label: '性别研究', quota: 9999 },
};
// 全部系别放开配额（全量抓取）
for (const key of Object.keys(DEPTS)) DEPTS[key].quota = QUOTA;
const DEFAULT_META = {
  subjectId: 'science', stageId: 'university', gradeId: 'u2', label: '综合课程',
};

async function fetchText(url, retries = 2) {
  for (let i = 0; i <= retries; i += 1) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xml,text/xml,*/*' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      if (i === retries) throw err;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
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

function locs(xml) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}

/** 从 course-content-section 提取结构化正文块 */
function extractBlocks(node, out = []) {
  for (const ch of node.children || []) {
    if (ch.text !== undefined) continue;
    const tag = ch.tag;
    if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'svg' || tag === 'figure') continue;
    if (/^h[1-6]$/.test(tag)) {
      const t = oneLine(textOf(ch));
      if (t) out.push({ type: 'heading', text: truncate(t, 160) });
    } else if (tag === 'p') {
      const t = clean(textOf(ch));
      if (t && t.length > 1) out.push({ type: 'paragraph', text: truncate(t, 1600) });
    } else if (tag === 'ul' || tag === 'ol') {
      const items = (ch.children || []).filter((x) => x.tag === 'li').map((x) => oneLine(textOf(x))).filter((x) => x && x.length > 1);
      if (items.length) out.push({ type: 'list', items: items.map((i) => truncate(i, 400)) });
    } else if (tag === 'pre') {
      const t = clean(textOf(ch));
      if (t) out.push({ type: 'code', text: truncate(t, 1600) });
    } else if (tag === 'blockquote') {
      const t = clean(textOf(ch));
      if (t) out.push({ type: 'quote', text: truncate(t, 1200) });
    } else if (tag === 'table') {
      const rows = findAll(ch, (n) => n.tag === 'tr').map((r) =>
        (r.children || []).filter((x) => x.tag === 'td' || x.tag === 'th').map((x) => oneLine(textOf(x))).filter(Boolean).join(' | '),
      ).filter(Boolean);
      if (rows.length) out.push({ type: 'list', items: rows.slice(0, 40).map((r) => truncate(r, 400)) });
    } else if (tag === 'div' || tag === 'section' || tag === 'article' || tag === 'main' || tag === 'dl' || tag === 'header') {
      extractBlocks(ch, out);
    }
  }
  return out;
}

function parsePage(html, fallbackTitle) {
  const root = parseHtml(html);
  const main = findFirst(root, (n) => n.tag === 'main' && (n.attrs.id === 'course-content-section' || /course-content/.test(n.attrs.class || '')));
  if (!main) return null;
  const titleEl = findFirst(root, (n) => n.tag === 'h1');
  const title = (titleEl && oneLine(textOf(titleEl))) || fallbackTitle;
  const content = extractBlocks(main).filter((b) => b.type === 'heading' || b.text || (b.items && b.items.length));
  if (!content.length) return null;
  const words = content.reduce((n, b) => n + String(b.text || (b.items || []).join(' ')).split(/\s+/).length, 0);
  const summary = (content.find((b) => b.type === 'paragraph')?.text || content[0].text || title).slice(0, 150);
  return { title, content, summary, words };
}

const PAGE_PRIORITY = [
  /syllabus/i, /lecture-notes/i, /lecture/i, /notes/i, /readings/i,
  /assignments/i, /calendar/i, /exams/i, /problems/i, /overview/i, /activities/i,
];

function pageScore(url) {
  const slug = url.replace(/\/+$/, '').split('/').pop() || '';
  const idx = PAGE_PRIORITY.findIndex((re) => re.test(slug));
  return idx < 0 ? 99 : idx;
}

async function fetchCourse(sitemapUrl) {
  const slug = sitemapUrl.split('/courses/')[1].split('/')[0];
  const dept = slug.split('-')[0];
  const meta = DEPTS[dept] || DEFAULT_META;
  const home = `${OCW}/courses/${slug}/`;
  const [homeHtml, pageXml] = await Promise.all([fetchText(home), fetchText(sitemapUrl)]);
  const homeRoot = parseHtml(homeHtml);
  const titleEl = findFirst(homeRoot, (n) => n.tag === 'h1');
  const title = titleEl ? oneLine(textOf(titleEl)) : slug;
  const descMeta = findFirst(homeRoot, (n) => n.tag === 'meta' && (n.attrs.name || '').toLowerCase() === 'description');
  const desc = descMeta ? clean(descMeta.attrs.content) : '';
  const numEl = findFirst(homeRoot, (n) => (n.attrs.class || '').includes('course-number'));
  const courseNumber = numEl ? oneLine(textOf(numEl)) : dept;
  const licensed = /creativecommons\.org\/licenses\/by-nc-sa\/4\.0/i.test(homeHtml);
  if (!licensed) return null;

  const urls = locs(pageXml)
    .filter((u) => u.includes(`/courses/${slug}/pages/`) && u.endsWith('/'))
    .sort((a, b) => pageScore(a) - pageScore(b))
    .slice(0, MAX_PAGES);
  if (!urls.length) return null;

  const pages = await mapPool(urls, 5, async (url) => {
    try {
      const html = await fetchText(url);
      const parsed = parsePage(html, url.replace(/\/+$/, '').split('/').pop());
      if (!parsed || parsed.content.length < 2) return null;
      return { ...parsed, url };
    } catch {
      return null;
    }
  });
  const cleanPages = pages.filter(Boolean);
  if (!cleanPages.length) return null;

  const lessons = cleanPages.map((p, idx) => ({
    id: `page-${idx + 1}-${p.url.replace(/\/+$/, '').split('/').pop()}`,
    title: truncate(p.title, 140),
    summary: truncate(p.summary, 120),
    keyPoints: p.content.filter((b) => b.type === 'heading').slice(0, 3).map((b) => truncate(b.text, 100)),
    duration: Math.max(120, Math.min(3600, Math.round(p.words / 3.2 + 45))),
    mode: 'reading',
    sourceUrl: p.url,
    content: p.content,
  }));

  return {
    id: `ocw-${slug}`,
    contentFile: `courses/ocw-${meta.subjectId}.js`,
    title: `MIT OCW · ${title}`,
    subtitle: `MIT OpenCourseWare · ${courseNumber} · 英文原版 · CC BY-NC-SA 4.0`,
    stageId: meta.stageId,
    gradeId: meta.gradeId,
    subjectId: meta.subjectId,
    level: /graduate/i.test(courseNumber) ? '进阶' : '入门',
    featured: false,
    tags: ['MIT', '开放课程', meta.label, '英文原版'],
    intro: desc || `MIT OpenCourseWare 公开课《${title}》（${courseNumber}），保留课程原始页面文字内容。`,
    objectives: [
      `阅读 MIT OpenCourseWare《${title}》原始课程页面`,
      '结合课程大纲、讲义说明与阅读清单按自己的节奏学习',
      '用课程笔记整理术语与要点，学习进度保存在本机',
    ],
    source: {
      name: 'MIT OpenCourseWare',
      title: `${title} (${courseNumber})`,
      authors: ['Massachusetts Institute of Technology'],
      license: 'CC BY-NC-SA 4.0',
      licenseName: 'Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International',
      licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
      licenseText: 'MIT OpenCourseWare course materials are licensed under a Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License.',
      sourceUrl: home,
      retrievedAt: new Date().toISOString().slice(0, 10),
      note: '正文为 MIT OpenCourseWare 公开课程页面的英文原文，仅做结构化提取（标题、段落、列表、表格、代码块），未翻译或改写；不含视频与图片；界面与中文课程信息由学汇提供。MIT 与学汇无关联。',
    },
    lessons,
  };
}

async function main() {
  const sitemap = await fetchText(`${OCW}/sitemap.xml`);
  const all = locs(sitemap).filter((u) => u.includes('/courses/') && u.endsWith('sitemap.xml'));
  const byDept = new Map();
  for (const url of all) {
    const slug = url.split('/courses/')[1].split('/')[0];
    const dept = slug.split('-')[0];
    if (!byDept.has(dept)) byDept.set(dept, []);
    byDept.get(dept).push(url);
  }
  const picked = [];
  for (const [dept, urls] of byDept) {
    if (ONLY && !ONLY.some((d) => dept === d || dept.startsWith(`${d}.`))) continue;
    const sorted = urls.slice().sort((a, b) => {
      const ya = Number((a.match(/(20\d\d)/) || [])[1] || 0);
      const yb = Number((b.match(/(20\d\d)/) || [])[1] || 0);
      return yb - ya || a.localeCompare(b);
    });
    picked.push(...sorted.slice(0, QUOTA));
  }
  console.log(`选中 ${picked.length} 门 MIT OCW 课程（来自 ${byDept.size} 个系）`);

  const results = await mapPool(picked, 12, async (url) => {
    try {
      const c = await fetchCourse(url);
      if (c) console.log(`[ok] ${c.id} · ${c.lessons.length} 节`);
      return c;
    } catch (err) {
      console.log(`[skip] ${url.split('/courses/')[1].split('/')[0]} · ${err.message}`);
      return null;
    }
  });
  const courses = results.filter(Boolean);

  // 按科目合并内容文件，减少文件数量并保持按需加载
  fs.mkdirSync(OUT_CONTENT_DIR, { recursive: true });
  const groups = new Map();
  for (const c of courses) {
    if (!groups.has(c.contentFile)) groups.set(c.contentFile, []);
    groups.get(c.contentFile).push(c);
  }
  for (const [rel, list] of groups) {
    const chunks = list.map((c) => {
      const map = {};
      for (const l of c.lessons) map[l.id] = l.content;
      return `window.__XUEHUI_BOOKS__[${JSON.stringify(c.id)}]=${JSON.stringify(map)};`;
    });
    const js = `window.__XUEHUI_BOOKS__=window.__XUEHUI_BOOKS__||{};${chunks.join('\n')}\n`;
    fs.writeFileSync(path.join(ROOT, 'public', rel), js, 'utf8');
    console.log(`写入 public/${rel}：${list.length} 门，${(js.length / 1024).toFixed(0)} KB`);
  }

  const snapshot = {
    generatedAt: new Date().toISOString(),
    source: 'MIT OpenCourseWare (https://ocw.mit.edu)',
    note: '开放课程目录：正文按科目拆分到 public/courses/ocw-<subjectId>.js，运行时按需加载；逐课署名见 source 字段。',
    books: courses.map(({ lessons, ...rest }) => ({
      ...rest,
      lessons: lessons.map(({ content, ...meta }) => meta),
    })),
  };
  fs.mkdirSync(path.dirname(OUT_CATALOG), { recursive: true });
  fs.writeFileSync(OUT_CATALOG, `${JSON.stringify(snapshot)}\n`, 'utf8');
  const lessonCount = courses.reduce((n, c) => n + c.lessons.length, 0);
  console.log(`\n已写入 ${path.relative(ROOT, OUT_CATALOG)}：${courses.length} 门课程、${lessonCount} 节阅读课时`);
}

main().catch((err) => {
  console.error('拉取失败：', err.message);
  process.exit(1);
});
