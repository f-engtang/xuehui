const path = require('node:path');
const fs = require('node:fs');
const { _electron: electron } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const shots = path.join(root, '.tmp', 'shots');
fs.mkdirSync(shots, { recursive: true });
const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok: Boolean(ok), extra });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
}

const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'open-catalog.json'), 'utf8'));
const pythonBook = catalog.books.find((b) => b.id === 'openstax-introduction-python-programming');
const firstLesson = pythonBook.lessons[0];
const COURSE_ID = pythonBook.id;
const KEY = `${COURSE_ID}:${firstLesson.id}`;

(async () => {
  const env = { ...process.env, XUEHUI_UPDATE_URL: 'http://127.0.0.1:9/updates/latest.json', XUEHUI_DISABLE_GPU: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_OPTIONS;
  const app = await electron.launch({ args: [root, '--no-sandbox'], env });
  const page = await app.firstWindow();
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

  const snap = async (name, fullPage = false) => {
    try {
      await page.screenshot({ path: path.join(shots, name), fullPage, timeout: 8000, animations: 'disabled' });
    } catch {
      console.log('WARN screenshot failed: ' + name);
    }
  };

  await page.waitForSelector('.onboarding, .app-shell', { timeout: 20000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.onboarding');
  await page.locator('.onboarding-stage', { hasText: '大学' }).click();
  await page.locator('.onboarding-grade', { hasText: '大一' }).click();
  await page.click('.onboarding-submit');
  await page.waitForSelector('.home-page');
  await page.waitForTimeout(400);

  // 课程中心搜索开放教材
  await page.locator('.nav-item', { hasText: '课程中心' }).click();
  await page.waitForSelector('.courses-page');
  await page.fill('.filter-search input', '编程导论');
  await page.waitForTimeout(400);
  const cardCount = await page.locator('.course-card').count();
  check('搜索「编程导论」命中开放教材课程', cardCount === 1, `${cardCount} 张`);
  const cardText = await page.locator('.course-card').first().innerText();
  check('课程卡片展示开放教材来源与许可', cardText.includes('OpenStax') && cardText.includes('CC BY-NC-SA'), cardText.replace(/\s+/g, ' ').slice(0, 80));
  await snap('open-01-course-list.png');

  await page.locator('.course-card').first().click();
  await page.waitForSelector('.detail-page');
  await page.waitForTimeout(300);
  const detailTitle = await page.locator('.detail-info h1').innerText();
  check('进入开放教材详情页', detailTitle.includes('Python 编程导论'), detailTitle);
  const attribution = await page.locator('.panel-attribution').innerText();
  check('详情页展示原书作者与 CC BY-NC-SA 4.0 署名', attribution.includes('Introduction to Python Programming') && attribution.includes('Udayan Das') && attribution.includes('NonCommercial-ShareAlike') && attribution.includes('4.0'), attribution.replace(/\s+/g, ' ').slice(0, 110));
  const links = await page.locator('.panel-attribution .source-links a').count();
  check('详情页提供许可协议与原书链接', links === 2, `${links} 个链接`);
  const lessonCountText = await page.locator('.detail-main .panel-head h2').innerText();
  check('详情页按教材精读描述课时', lessonCountText.includes('教材精读') && lessonCountText.includes(String(pythonBook.lessons.length)), lessonCountText);
  await snap('open-02-detail.png', true);

  // 开始学习 → 阅读模式
  await page.locator('.detail-actions .btn-primary').click();
  await page.waitForSelector('.player-page .reading-stage', { timeout: 10000 });
  await page.waitForSelector('.reading-article .reading-p', { timeout: 10000 });
  const paragraphs = await page.locator('.reading-article .reading-p').count();
  const headings = await page.locator('.reading-article .reading-h').count();
  check('阅读型课时在站内加载正文', paragraphs >= 4 && headings >= 1, `段落 ${paragraphs} · 标题 ${headings}`);
  const noVideo = await page.locator('.player-stage video').count();
  check('阅读型课时不渲染视频元素', noVideo === 0);
  const stageText = await page.locator('.reading-article').innerText();
  check('正文为 OpenStax 英文原文', stageText.includes('computer') && stageText.includes('program'), stageText.slice(0, 60).replace(/\s+/g, ' '));
  const footText = await page.locator('.reading-foot-note').innerText();
  check('阅读页脚标注来源与许可', footText.includes('OpenStax') && footText.includes('CC BY-NC-SA 4.0'), footText);
  const scriptLoaded = await page.evaluate(() => Boolean(window.__XUEHUI_BOOKS__ && window.__XUEHUI_BOOKS__[document.querySelector('.reading-stage') ? 'openstax-introduction-python-programming' : '']));
  check('教材正文脚本按需加载成功', scriptLoaded);
  await snap('open-03-reading.png');

  // 滚动到底自动完成
  await page.evaluate(() => {
    const el = document.querySelector('.reading-scroll');
    el.scrollTop = el.scrollHeight;
    el.dispatchEvent(new Event('scroll'));
  });
  await page.waitForSelector('.reading-done', { timeout: 4000 });
  const pctText = await page.locator('.reading-pct').innerText();
  check('读到末尾自动标记完成并显示 100%', pctText.includes('100%') && (await page.locator('.reading-done').innerText()).includes('本讲已完成'), pctText);
  const stored1 = await page.evaluate(() => JSON.parse(localStorage.getItem('xuehui.state.v1')));
  check('阅读完成写入本机学习进度', Boolean(stored1.progress[KEY]?.completed), JSON.stringify(stored1.progress[KEY] || null));
  await snap('open-04-reading-done.png');

  // 随堂练习（OpenStax 注入题）
  await page.locator('.player-tabs button', { hasText: '随堂练习' }).click();
  await page.waitForSelector('.exercise-options .exercise-option');
  const optCount = await page.locator('.exercise-options .exercise-option').count();
  check('开放教材课时展示 OpenStax 单选题', firstLesson.exercise && optCount === firstLesson.exercise.options.length, `${optCount} 个选项`);
  await page.locator('.exercise-options .exercise-option').nth(firstLesson.exercise.answer).click();
  await page.waitForSelector('.exercise-result.ok');
  const resultText = await page.locator('.exercise-result').innerText();
  check('答对后显示正确反馈与答案说明', resultText.includes('回答正确') && resultText.includes('正确答案'), resultText.replace(/\s+/g, ' ').slice(0, 70));
  const stored2 = await page.evaluate(() => JSON.parse(localStorage.getItem('xuehui.state.v1')));
  check('练习作答写入本机', stored2.exercise[KEY]?.correct === true, JSON.stringify(stored2.exercise[KEY] || null));
  await snap('open-05-exercise.png');

  // 笔记
  await page.locator('.player-tabs button', { hasText: '课程笔记' }).click();
  await page.fill('.notes-panel textarea', 'computer 是存储并处理信息的电子设备。');
  await page.waitForTimeout(200);
  const stored3 = await page.evaluate(() => JSON.parse(localStorage.getItem('xuehui.state.v1')));
  check('阅读笔记写入本机', (stored3.notes[KEY] || '').includes('computer'), stored3.notes[KEY] || '');

  // 来源与要点
  await page.locator('.player-tabs button', { hasText: '来源与要点' }).click();
  await page.waitForSelector('.source-card');
  const sourceText = await page.locator('.source-card').innerText();
  check('来源标签页展示完整署名与未改写声明', sourceText.includes('OpenStax') && sourceText.includes('Udayan Das') && sourceText.includes('未改写'), sourceText.replace(/\s+/g, ' ').slice(0, 90));
  await snap('open-06-source.png');

  // 下一讲
  const beforeTitle = await page.locator('.reading-head strong').innerText();
  await page.locator('.player-nav-btns .btn-primary').click();
  await page.waitForFunction((prev) => {
    const el = document.querySelector('.reading-head strong');
    return el && el.textContent && el.textContent !== prev;
  }, beforeTitle, { timeout: 8000 });
  await page.waitForSelector('.reading-article .reading-p', { timeout: 8000 });
  const afterTitle = await page.locator('.reading-head strong').innerText();
  check('切换到下一讲并加载新正文', afterTitle !== beforeTitle && afterTitle.includes('1.2'), `${beforeTitle} → ${afterTitle}`);

  // 返回详情：课时列表显示阅读进度
  await page.locator('.player-top .back-link').click();
  await page.waitForSelector('.detail-page');
  await page.waitForTimeout(300);
  const detailAfter = await page.locator('.lesson-list').innerText();
  check('课程详情回显已完成课时', detailAfter.includes('本讲') || (await page.locator('.lesson-index.is-done').count()) >= 1, `${await page.locator('.lesson-index.is-done').count()} 个已完成`);
  await snap('open-07-detail-progress.png', true);

  check('运行期间无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));

  await app.close();
  const passed = results.filter((r) => r.ok).length;
  const summary = { total: results.length, passed, failed: results.length - passed, results, at: new Date().toISOString() };
  fs.writeFileSync(path.join(root, '.tmp', 'e2e-open-courses-result.json'), JSON.stringify(summary, null, 2));
  console.log(`\n${passed}/${results.length} checks passed`);
  process.exit(passed === results.length ? 0 : 1);
})().catch((err) => {
  console.error('E2E 运行失败：', err);
  process.exit(1);
});
