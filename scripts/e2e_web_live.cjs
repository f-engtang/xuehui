/**
 * 网页版线上部署冒烟测试（Chromium，桌面视口）
 * 验证线上站点：引导 -> 首页 -> 课程详情 -> 播放器真实解码播放 -> 设置页检查更新（读取同源 updates/latest.json）
 *
 * 用法：node scripts/e2e_web_live.cjs "https://<你的线上地址>/?sharecode=..."
 *      或设置环境变量 XUEHUI_LIVE_URL
 */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const shots = path.join(root, '.tmp', 'shots');
fs.mkdirSync(shots, { recursive: true });

const url = process.argv[2] || process.env.XUEHUI_LIVE_URL || '';
if (!url) {
  console.error('请提供线上地址：node scripts/e2e_web_live.cjs "https://.../?sharecode=..."');
  process.exit(1);
}

const BROWSER_CANDIDATES = [
  process.env.XUEHUI_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok: Boolean(ok), extra: String(extra || '') });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
}

(async () => {
  const executablePath = BROWSER_CANDIDATES.find((p) => fs.existsSync(p));
  if (!executablePath) throw new Error('未找到 Chrome/Edge，可通过 XUEHUI_BROWSER 指定');
  const browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  const snap = async (name, fullPage = false) => {
    try {
      await page.screenshot({ path: path.join(shots, name), fullPage, timeout: 8000, animations: 'disabled' });
    } catch {
      // 忽略截图失败
    }
  };

  const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  check('线上页面可访问', Boolean(res) && res.status() === 200, `HTTP ${res ? res.status() : 'n/a'}`);
  await page.waitForSelector('.onboarding, .app-shell', { timeout: 20000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.onboarding', { timeout: 20000 });
  await snap('web-live-onboarding.png');
  await page.click('.onboarding-submit');
  await page.waitForSelector('.home-page', { timeout: 15000 });
  await page.waitForTimeout(600);
  await snap('web-live-home.png');
  const cards = await page.locator('.course-card').count();
  check('首页加载课程卡片', cards >= 4, `${cards} 张`);

  // 课程详情 -> 播放器（验证线上视频可播放）
  await page.locator('.course-card').first().click();
  await page.waitForSelector('.detail-page', { timeout: 10000 });
  await page.locator('.lesson-row').first().click();
  await page.waitForSelector('.player-page', { timeout: 10000 });
  await page.waitForFunction(
    () => {
      const v = document.querySelector('video');
      return v && v.readyState >= 1 && v.duration > 1;
    },
    { timeout: 25000 },
  );
  const meta = await page.evaluate(() => {
    const v = document.querySelector('video');
    return { duration: Number(v.duration.toFixed(1)), w: v.videoWidth, h: v.videoHeight, src: v.currentSrc };
  });
  check('线上视频元数据加载（1280×720）', meta.w === 1280 && meta.h === 720 && meta.duration > 5, JSON.stringify(meta));
  await page.click('.video-center-play');
  await page.waitForTimeout(2500);
  const playing = await page.evaluate(() => {
    const v = document.querySelector('video');
    return { t: Number(v.currentTime.toFixed(1)), paused: v.paused };
  });
  check('线上视频可播放', playing.t > 0.8 && !playing.paused, JSON.stringify(playing));
  await snap('web-live-player.png');

  // 设置页检查更新
  await page.locator('.sidebar-nav .nav-item', { hasText: '设置' }).click();
  await page.waitForSelector('.update-card', { timeout: 10000 });
  const platformText = (await page.locator('.update-platform').innerText()).replace(/\s+/g, ' ');
  check('网页版识别为网页端', platformText.includes('网页版'), platformText);
  await page.click('[data-testid="check-update"]');
  await page.waitForSelector('.update-msg.ok, .update-msg.warn', { timeout: 15000 });
  const ok = await page.locator('.update-msg.ok').count();
  const msg = (await page.locator('.update-msg').first().innerText()).replace(/\s+/g, ' ');
  check('线上更新清单可读取（当前已是最新版本）', ok > 0 && msg.includes('当前已是最新版本'), msg.slice(0, 60));
  await snap('web-live-settings.png', true);

  check('运行期间无未捕获脚本错误', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  const passed = results.filter((r) => r.ok).length;
  fs.writeFileSync(
    path.join(root, '.tmp', 'e2e-web-live-result.json'),
    JSON.stringify({ url, total: results.length, passed, results, at: new Date().toISOString() }, null, 2),
    'utf8',
  );
  console.log(`\n${passed}/${results.length} checks passed`);
  process.exit(passed === results.length ? 0 : 1);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
