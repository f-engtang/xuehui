/**
 * 安卓端 JS 桥接契约测试（Chromium + 注入 window.XueHuiAndroid 模拟原生层）
 * 目的：在没有安卓真机/模拟器的环境下，验证 dist 产物在移动端视口下的：
 *   1) 平台识别为 Android 安卓端、版本号读取
 *   2) checkUpdateAsync 异步回调 -> 发现新版本 / 已是最新 / 更新源不可达 三种状态
 *   3) downloadAndInstall -> __xuehuiNativeEvent 进度、校验、安装事件渲染
 *   4) 移动端响应式布局（底部导航、设置页更新卡片）
 *
 * 用法：node scripts/e2e_android_bridge.cjs
 */
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');
const SHOTS = path.join(ROOT, '.tmp', 'shots');
const RESULT_FILE = path.join(ROOT, '.tmp', 'e2e-android-bridge-result.json');

const BROWSER_CANDIDATES = [
  process.env.XUEHUI_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

const MOCK_BRIDGE = `(() => {
  const mode = location.search.includes('mock=error') ? 'error' : location.search.includes('mock=latest') ? 'latest' : 'available';
  window.__mockCalls = { check: 0, install: null };
  window.XueHuiAndroid = {
    getVersion: () => '1.0.0',
    checkUpdateAsync: (id) => {
      window.__mockCalls.check += 1;
      setTimeout(() => {
        let res;
        if (mode === 'error') {
          res = { ok: false, currentVersion: '1.0.0', hasUpdate: false, error: '无法连接更新源，请检查网络后重试' };
        } else if (mode === 'latest') {
          res = { ok: true, currentVersion: '1.0.0', hasUpdate: false, info: { version: '1.0.0', notes: '', releaseDate: '', url: '', sha256: '', size: 0 } };
        } else {
          res = {
            ok: true, currentVersion: '1.0.0', hasUpdate: true,
            info: {
              version: '1.1.0',
              notes: '新增 12 节课程与播放器画质切换。',
              releaseDate: '2026-12-28T10:00:00Z',
              url: 'https://example.com/XueHui-Android-1.1.0.apk',
              sha256: 'a'.repeat(64),
              size: 23000000,
            },
          };
        }
        window.__xuehuiUpdateResult && window.__xuehuiUpdateResult(id, JSON.stringify(res));
      }, 60);
    },
    downloadAndInstall: (url, sha256, version, size) => {
      window.__mockCalls.install = { url, sha256, version, size };
      const emit = (ev) => window.__xuehuiNativeEvent && window.__xuehuiNativeEvent(JSON.stringify(ev));
      let p = 0;
      const timer = setInterval(() => {
        p += 20;
        if (p < 100) { emit({ type: 'downloading', percent: p, message: '正在下载更新包 ' + p + '%' }); return; }
        clearInterval(timer);
        emit({ type: 'downloading', percent: 100, message: '正在下载更新包 100%' });
        setTimeout(() => {
          emit({ type: 'verifying', message: '正在校验安装包完整性…' });
          setTimeout(() => emit({ type: 'installing', message: '校验通过，已打开系统安装界面，请点击「安装」完成更新' }), 140);
        }, 140);
      }, 60);
    },
  };
})();`;

async function main() {
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push({ name, ok: Boolean(ok), detail: String(detail || '') });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  };

  if (!fs.existsSync(DIST_INDEX)) {
    console.error('未找到 dist/index.html，请先执行 npm run build:web');
    process.exit(1);
  }
  fs.mkdirSync(SHOTS, { recursive: true });

  const executablePath = BROWSER_CANDIDATES.find((p) => fs.existsSync(p));
  if (!executablePath) {
    console.error('未找到 Chrome/Edge 可执行文件，可通过环境变量 XUEHUI_BROWSER 指定');
    process.exit(1);
  }

  const browser = await chromium.launch({ executablePath, headless: true, args: ['--allow-file-access-from-files'] });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  });
  await context.addInitScript(MOCK_BRIDGE);

  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err && err.message ? err.message : err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') pageErrors.push(msg.text());
  });

  const base = pathToFileURL(DIST_INDEX).toString();
  const snap = async (name) => {
    try {
      await page.screenshot({ path: path.join(SHOTS, name), timeout: 8000, animations: 'disabled' });
    } catch {
      // 截图失败不影响断言
    }
  };

  // ---------------------------------------------------------------- 发现新版本流程
  await page.goto(`${base}?mock=available#/home`);
  await page.waitForSelector('.onboarding, .app-shell', { timeout: 15000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.onboarding', { timeout: 15000 });
  await snap('mobile-onboarding.png');
  await page.click('.onboarding-submit');
  await page.waitForSelector('.app-shell', { timeout: 10000 });
  await page.waitForTimeout(400);
  await snap('mobile-home.png');

  const bottomNavVisible = await page.locator('.mobile-nav').isVisible().catch(() => false);
  const sidebarVisible = await page.locator('.sidebar').isVisible().catch(() => false);
  check('移动端视口显示底部导航并隐藏侧栏', bottomNavVisible && !sidebarVisible, `mobile-nav=${bottomNavVisible} sidebar=${sidebarVisible}`);

  // 通过底部导航进入设置
  await page.locator('.mobile-nav-item', { hasText: '设置' }).click();
  await page.waitForSelector('.update-card', { timeout: 10000 });
  const platformText = (await page.locator('.update-platform').innerText()).replace(/\s+/g, ' ');
  check('识别为 Android 安卓端', platformText.includes('Android 安卓端'), platformText);
  const pkgVersion = require('../package.json').version;
  check(`显示当前版本 v${pkgVersion}`, (await page.locator('.update-version').innerText()).includes(`v${pkgVersion}`));
  await snap('mobile-settings.png');

  await page.click('[data-testid="check-update"]');
  await page.waitForSelector('.update-available', { timeout: 8000 });
  const availText = (await page.locator('.update-available').innerText()).replace(/\s+/g, ' ');
  check('异步桥接返回发现新版本 v1.1.0', availText.includes('v1.1.0') && availText.includes('新增 12 节课程'), availText.slice(0, 60));
  check('安卓端提示安装未知来源应用', availText.includes('安装未知来源应用'));
  check('展示更新包体积', (await page.locator('.update-size').innerText()).includes('MB'));

  await page.click('[data-testid="install-update"]');
  await page.waitForSelector('.update-progress-box .bar', { timeout: 5000 });
  await snap('mobile-updating.png');
  await page.waitForSelector('.update-installing', { timeout: 8000 });
  const progressText = (await page.locator('.update-progress-box').innerText()).replace(/\s+/g, ' ');
  check('下载→校验→拉起安装 事件链渲染', progressText.includes('安装界面'), progressText);
  const installArgs = await page.evaluate(() => window.__mockCalls.install);
  check(
    'downloadAndInstall 入参正确（url/sha256/version/size）',
    Boolean(installArgs) && installArgs.version === '1.1.0' && /^[a-f0-9]{64}$/.test(installArgs.sha256) && installArgs.size === 23000000 && installArgs.url.endsWith('.apk'),
    JSON.stringify(installArgs),
  );

  // ---------------------------------------------------------------- 已是最新版本
  await page.goto(`${base}?mock=latest#/settings`);
  await page.waitForSelector('.update-card', { timeout: 10000 });
  await page.click('[data-testid="check-update"]');
  await page.waitForSelector('.update-msg.ok', { timeout: 8000 });
  const latestText = (await page.locator('.update-msg.ok').innerText()).replace(/\s+/g, ' ');
  check('已是最新版本状态', latestText.includes('当前已是最新版本'), latestText.slice(0, 40));

  // ---------------------------------------------------------------- 更新源不可达
  await page.goto(`${base}?mock=error#/settings`);
  await page.waitForSelector('.update-card', { timeout: 10000 });
  await page.click('[data-testid="check-update"]');
  await page.waitForSelector('.update-msg.warn', { timeout: 8000 });
  const warnText = (await page.locator('.update-msg.warn').innerText()).replace(/\s+/g, ' ');
  check('更新源不可达时给出友好提示', warnText.includes('暂时无法检查更新') && warnText.includes('无法连接更新源'), warnText.slice(0, 50));
  await snap('mobile-update-error.png');

  // ---------------------------------------------------------------- 移动端课程页与播放器布局
  await page.goto(`${base}?mock=available#/courses`);
  await page.waitForSelector('.course-card', { timeout: 10000 });
  await page.waitForTimeout(300);
  await snap('mobile-courses.png');
  const courseCardCount = await page.locator('.course-card').count();
  check('移动端课程中心可渲染课程卡片', courseCardCount > 0, `${courseCardCount} 张`);

  await page.locator('.course-card').first().click();
  await page.waitForSelector('.detail-info h1', { timeout: 10000 });
  await page.waitForTimeout(300);
  await snap('mobile-detail.png');
  await page.locator('.detail-actions .btn-primary').click();
  await page.waitForSelector('.player-stage', { timeout: 10000 });
  await page.waitForTimeout(600);
  await snap('mobile-player.png');
  const hasVideo = await page.locator('.player-stage video').count();
  check('移动端播放器页面可打开', hasVideo > 0);

  // ---------------------------------------------------------------- 移动端开放教材阅读
  await page.goto(`${base}?mock=available#/courses`);
  await page.waitForSelector('.course-card', { timeout: 10000 });
  await page.fill('.filter-search input', '编程导论');
  await page.waitForTimeout(400);
  await page.locator('.course-card').first().click();
  await page.waitForSelector('.detail-info h1', { timeout: 10000 });
  await page.waitForTimeout(200);
  const mobileAttribution = await page.locator('.panel-attribution').innerText();
  check('移动端课程详情展示开放教材署名', mobileAttribution.includes('OpenStax') && mobileAttribution.includes('NonCommercial-ShareAlike'), mobileAttribution.replace(/\s+/g, ' ').slice(0, 60));
  await snap('mobile-open-detail.png');
  await page.locator('.detail-actions .btn-primary').click();
  await page.waitForSelector('.player-page .reading-article .reading-p', { timeout: 10000 });
  await page.waitForTimeout(300);
  const readingParas = await page.locator('.reading-article .reading-p').count();
  const readingFoot = await page.locator('.reading-foot-note').innerText();
  check('移动端开放教材阅读模式渲染正文与署名', readingParas >= 4 && readingFoot.includes('OpenStax'), `段落 ${readingParas}`);
  await snap('mobile-reading.png');
  const readingOverflow = await page.evaluate(() => {
    const el = document.querySelector('.reading-scroll');
    const rect = el.getBoundingClientRect();
    return { right: Math.round(rect.right), win: window.innerWidth, inner: el.scrollWidth - el.clientWidth };
  });
  check('移动端阅读页无横向溢出', readingOverflow.right <= readingOverflow.win + 1 && readingOverflow.inner <= 1, JSON.stringify(readingOverflow));

  // 横向溢出检查（移动端不应出现横向滚动）
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('移动端页面无横向溢出', overflow <= 2, `scrollWidth-innerWidth=${overflow}`);

  check('运行期间无未捕获脚本错误', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));

  await browser.close();

  const passed = results.filter((r) => r.ok).length;
  const summary = { total: results.length, passed, failed: results.length - passed, results, at: new Date().toISOString() };
  fs.writeFileSync(RESULT_FILE, JSON.stringify(summary, null, 2), 'utf8');
  console.log(`\n${passed}/${results.length} checks passed`);
  process.exit(passed === results.length ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
