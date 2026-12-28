#!/usr/bin/env node
/**
 * 根据 src/data/open-catalog.json 生成 NOTICE.md 中的第三方开放内容署名表。
 * 新增或删除开放教材后，运行 `npm run notice:generate`，保证署名与许可清单始终与目录一致。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CATALOG = path.join(ROOT, 'src', 'data', 'open-catalog.json');
const OCW_CATALOG = path.join(ROOT, 'src', 'data', 'ocw-catalog.json');
const OUT = path.join(ROOT, 'NOTICE.md');

const snapshot = JSON.parse(fs.readFileSync(CATALOG, 'utf8'));
const books = snapshot.books || [];
const lessonCount = books.reduce((n, b) => n + b.lessons.length, 0);
const exerciseCount = books.reduce((n, b) => n + b.lessons.filter((l) => l.exercise).length, 0);

const esc = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const licenseCounts = new Map();
for (const b of books) {
  const s = b.source;
  const key = `${s.license} | ${s.licenseName} | ${s.licenseUrl}`;
  licenseCounts.set(key, (licenseCounts.get(key) || 0) + 1);
}

const rows = books.map((b) => {
  const s = b.source;
  const authors = (s.authors || []).join('、') || '见原书页面';
  const lic = `[${esc(s.licenseName || s.license)}](${s.licenseUrl})`;
  return `| ${esc(s.title)} | ${esc(authors)} | ${lic} | ${s.sourceUrl} | ${esc(s.archive)} |`;
});

const licenseLines = [...licenseCounts.entries()]
  .sort((a, b) => b[1] - a[1])
  .map(([key, count]) => {
    const [short, name, url] = key.split(' | ');
    return `- **${short}**（${name}，${url}）：${count} 本`;
  });

const LIBRETEXTS_CATALOG = path.join(ROOT, 'src', 'data', 'libretexts-catalog.json');
const ltSnapshot = fs.existsSync(LIBRETEXTS_CATALOG) ? JSON.parse(fs.readFileSync(LIBRETEXTS_CATALOG, 'utf8')) : null;
const ltBooks = ltSnapshot?.books || [];
const ltLessons = ltBooks.reduce((n, c) => n + c.lessons.length, 0);
const ltRows = ltBooks.map((c) => {
  const s = c.source;
  const authors = (s.authors || []).join('、') || 'Chemistry LibreTexts 贡献者';
  const lic = `[${esc(s.licenseName || s.license)}](${s.licenseUrl})`;
  return `| ${esc(s.title)} | ${esc(authors)} | ${lic} | ${s.sourceUrl} |`;
});
const ltSection = ltBooks.length ? `
## Chemistry LibreTexts 开放教材

以下 ${ltBooks.length} 本教材（共 ${ltLessons} 节阅读课时）来自 [Chemistry LibreTexts](https://chem.libretexts.org)，版权归 LibreTexts 及各原作者所有。学汇通过公开 MindTouch API **逐页核验 Creative Commons 许可标签**，仅收录明确 CC BY / CC BY-NC-SA 的页面，并按页面实际版本标注；不含 \`license:ck12\`、\`license:ccbysa\` 等其他许可的页面。
学汇仅提取公开页面的文字正文（标题、段落、列表、提示框、代码块），**未翻译或改写英文原文**，不含视频、音频与图片；界面、学习工具与中文课程信息由学汇提供。
学汇与 LibreTexts 无关联，也不代表其认可本应用。

| 教材（LibreTexts 原名） | 署名 | 许可 | 原书页面 |
| --- | --- | --- | --- |
${ltRows.join('\n')}

目录生成时间：${ltSnapshot.generatedAt}；生成脚本：\`scripts/fetch_libretexts.mjs\`（\`npm run courses:libretexts\`）。各节完整原文链接见 \`src/data/libretexts-catalog.json\`。
` : '';

const ocwSnapshot = fs.existsSync(OCW_CATALOG) ? JSON.parse(fs.readFileSync(OCW_CATALOG, 'utf8')) : null;
const ocwCourses = ocwSnapshot?.books || [];
const ocwLessons = ocwCourses.reduce((n, c) => n + c.lessons.length, 0);
const ocwRows = ocwCourses.map((c) => {
  const s = c.source;
  const authors = (s.authors || []).join('、') || 'Massachusetts Institute of Technology';
  const lic = `[${esc(s.licenseName || s.license)}](${s.licenseUrl})`;
  return `| ${esc(s.title)} | ${esc(authors)} | ${lic} | ${s.sourceUrl} |`;
});

const ocwSection = ocwCourses.length ? `
## MIT OpenCourseWare 开放课程

以下 ${ocwCourses.length} 门课程（共 ${ocwLessons} 节阅读课时）来自 [MIT OpenCourseWare](https://ocw.mit.edu)（麻省理工学院公开课项目），课程材料版权归 Massachusetts Institute of Technology 及其教师所有，按 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 发布。
学汇仅提取公开课程页面中的文字内容（标题、段落、列表、表格、代码块），**未翻译或改写英文原文**，不含视频、音频与图片；界面、学习工具与中文课程信息由学汇提供。
学汇与 MIT 无关联，也不代表其认可本应用；MIT 与 MIT OpenCourseWare 名称归各自权利人所有。

| 课程（MIT OCW 原名与编号） | 署名 | 许可 | 原课程页面 |
| --- | --- | --- | --- |
${ocwRows.join('\n')}

目录生成时间：${ocwSnapshot.generatedAt}；生成脚本：\`scripts/fetch_mit_ocw.mjs\`（\`npm run courses:ocw\`）。各课完整原文链接见 \`src/data/ocw-catalog.json\`。
` : '';

const md = `# NOTICE · 第三方内容与署名

学汇的代码以 MIT 许可开源；应用内的课程内容与开放教材整理内容按 \`CONTENT-LICENSE.md\`（CC BY-NC-SA 4.0）提供。
本文件列出随仓库分发的第三方开放内容的来源、作者与许可，供署名与核对。

## OpenStax 开放教材

以下 ${books.length} 本教材（共 ${lessonCount} 节阅读课时、${exerciseCount} 节随堂单选题）来自 [OpenStax](https://openstax.org)（莱斯大学发起的非营利开放教材项目），教材原文版权归 OpenStax 及其作者所有。
学汇仅对公开阅读页做结构化提取（段落、列表、提示框、随堂练习），**未改写英文原文**；界面、学习工具与中文课程信息由学汇提供。
学汇与 OpenStax 无关联，也不代表其认可本应用；OpenStax 名称归 OpenStax 所有。

| 教材（OpenStax 原名） | 作者 | 许可 | 原书页面 | 快照归档 |
| --- | --- | --- | --- | --- |
${rows.join('\n')}

快照生成时间：${snapshot.generatedAt}；生成脚本：\`scripts/fetch_open_courses.mjs\`（\`npm run courses:fetch\`），署名表生成脚本：\`scripts/generate_notice.mjs\`（\`npm run notice:generate\`）。
各教材的完整许可声明（OpenStax \`license_text\`）见 \`src/data/open-catalog.json\` 中每门课程的 \`source.licenseText\` 字段。

许可分布：
${licenseLines.join('\n')}
${ocwSection}
${ltSection}
## 学汇自制内容

学汇示例课程的文字、配音脚本、幻灯片、示例视频与图标由 FENGTANG 制作，采用 CC BY-NC-SA 4.0 许可。
按仓库约定，示例视频与海报（\`public/media/\`，约 22 MB）不提交进仓库，克隆后运行 \`npm run media\` 可重新生成；生成脚本 \`scripts/generate_media.py\` 以 MIT 许可提供。

## 运行时依赖

- React、React DOM、lucide-react、Vite、Electron、electron-builder、Playwright 等依赖遵循各自的开源许可（MIT / Apache-2.0 / ISC 等）。
`;

fs.writeFileSync(OUT, md, 'utf8');
console.log(`已写入 ${path.relative(ROOT, OUT)}：OpenStax ${books.length} 本 / ${lessonCount} 节 / ${exerciseCount} 练习；MIT OCW ${ocwCourses.length} 门 / ${ocwLessons} 节；LibreTexts ${ltBooks.length} 本 / ${ltLessons} 节`);
