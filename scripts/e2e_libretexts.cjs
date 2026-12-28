const path = require('node:path');
const fs = require('node:fs');
const { _electron: electron } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok: Boolean(ok), extra });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
}

const lt = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'libretexts-catalog.json'), 'utf8'));
const course = lt.books[0];

(async () => {
  const env = { ...process.env, XUEHUI_UPDATE_URL: 'http://127.0.0.1:9/updates/latest.json', XUEHUI_DISABLE_GPU: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_OPTIONS;
  const app = await electron.launch({ args: [root, '--no-sandbox'], env });
  const page = await app.firstWindow();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

  await page.waitForSelector('.onboarding, .app-shell', { timeout: 25000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.onboarding');
  await page.locator('.onboarding-stage', { hasText: '大学' }).click();
  await page.locator('.onboarding-grade', { hasText: '大一' }).click();
  await page.click('.onboarding-submit');
  await page.waitForSelector('.home-page');

  await page.locator('.nav-item', { hasText: '课程中心' }).click();
  await page.waitForSelector('.courses-page');
  await page.fill('.filter-search input', 'LibreTexts');
  await page.waitForTimeout(400);
  const cards = await page.locator('.course-card').count();
  check('可检索到 Chemistry LibreTexts 教材', cards === lt.books.length, `${cards} / ${lt.books.length}`);
  const cardText = await page.locator('.course-card').first().innerText();
  check('课程卡片标注 LibreTexts 与许可', cardText.includes('LibreTexts'), cardText.replace(/\s+/g, ' ').slice(0, 90));

  await page.locator('.course-card', { hasText: course.source.title.split(' (')[0].slice(0, 16) }).first().click();
  await page.waitForSelector('.detail-page');
  const attribution = await page.locator('.panel-attribution').innerText();
  const licenseHref = await page.locator('.panel-attribution a[href*="creativecommons.org/licenses/"]').count();
  check('详情页展示 LibreTexts 署名、许可与原文链接', attribution.includes('Chemistry LibreTexts') && attribution.includes('Creative Commons') && licenseHref > 0, attribution.replace(/\s+/g, ' ').slice(0, 130));

  await page.locator('.detail-actions .btn-primary').click();
  await page.waitForSelector('.player-page .reading-stage', { timeout: 15000 });
  await page.waitForSelector('.reading-article .reading-p', { timeout: 15000 });
  const paras = await page.locator('.reading-article .reading-p').count();
  check('LibreTexts 课时在站内加载正文', paras >= 1, `${paras} 段`);
  const foot = await page.locator('.reading-foot-note').innerText();
  check('阅读页脚标注 LibreTexts 来源与逐页许可', foot.includes('Chemistry LibreTexts') && foot.includes('CC BY'), foot);
  const loaded = await page.evaluate((id) => Boolean(window.__XUEHUI_BOOKS__ && window.__XUEHUI_BOOKS__[id]), course.id);
  check('正文脚本按需加载成功', loaded, course.id);
  check('运行期间无 JS 报错', errors.length === 0, errors.slice(0, 2).join(' | '));

  await app.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
