/**
 * Windows 桌面端「应用内更新」链路 E2E（本地 HTTP 更新源 + 占位安装包）
 *   场景 A：更新清单里的 SHA-256 与实际下载内容不一致 -> 必须拦截并提示校验失败，临时文件被清理
 *   场景 B：SHA-256 一致 -> 下载、校验、落盘、尝试启动安装程序（占位 exe 无法执行，应给出“无法启动安装程序”）
 *
 * 用法：node scripts/e2e_update_win.cjs
 */
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { _electron: electron } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const shots = path.join(root, '.tmp', 'shots');
fs.mkdirSync(shots, { recursive: true });

const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok: Boolean(ok), extra: String(extra || '') });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmpUpdateDir = path.join(os.tmpdir(), 'xuehui-update');
const targetExe = path.join(tmpUpdateDir, 'XueHui-Setup-1.1.0.exe');
const partExe = `${targetExe}.part`;

// 占位“安装包”：512 KB 可校验内容，不是有效的可执行文件，因此不会被真正安装
const dummy = Buffer.alloc(512 * 1024);
for (let i = 0; i < dummy.length; i += 1) dummy[i] = (i * 31 + 7) & 0xff;
const dummyName = 'XueHui-Setup-1.1.0.exe';
const dummySha = crypto.createHash('sha256').update(dummy).digest('hex');

let manifest = null;
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/updates/latest.json')) {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(manifest));
    return;
  }
  if (req.url.startsWith(`/download/${dummyName}`)) {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': String(dummy.length) });
    res.end(dummy);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('not found');
});

function buildManifest(port, sha) {
  const url = `http://127.0.0.1:${port}/download/${dummyName}`;
  const notes = '测试更新：验证 Windows 应用内更新链路。';
  return {
    version: '1.1.0',
    notes,
    releaseDate: '2026-12-28T08:00:00.000Z',
    url,
    sha256: sha,
    size: dummy.length,
    platforms: {
      windows: { version: '1.1.0', url, sha256: sha, size: dummy.length, notes, releaseDate: '2026-12-28T08:00:00.000Z' },
      web: { version: '1.1.0' },
    },
  };
}

async function openSettings(port) {
  const env = { ...process.env, XUEHUI_UPDATE_URL: `http://127.0.0.1:${port}/updates/latest.json`, XUEHUI_DISABLE_GPU: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_OPTIONS;
  const app = await electron.launch({ args: [root, '--no-sandbox'], env });
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.waitForSelector('.onboarding, .app-shell', { timeout: 20000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.onboarding', { timeout: 15000 });
  await page.click('.onboarding-submit');
  await page.waitForSelector('.app-shell', { timeout: 10000 });
  await page.locator('.sidebar-nav .nav-item', { hasText: '设置' }).click();
  await page.waitForSelector('.update-card', { timeout: 10000 });
  return { app, page, errors };
}

function cleanupTemp() {
  for (const f of [targetExe, partExe]) {
    try {
      fs.rmSync(f, { force: true });
    } catch {
      // ignore
    }
  }
}

(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  console.log(`本地更新源：http://127.0.0.1:${port}/updates/latest.json`);
  cleanupTemp();

  // ------------------------------------------------------------ 场景 A：校验失败
  manifest = buildManifest(port, 'f'.repeat(64));
  {
    const { app, page } = await openSettings(port);
    await page.click('[data-testid="check-update"]');
    await page.waitForSelector('.update-available', { timeout: 10000 });
    const availText = (await page.locator('.update-available').innerText()).replace(/\s+/g, ' ');
    check('读取本地更新源并发现 v1.1.0', availText.includes('v1.1.0') && availText.includes('测试更新'), availText.slice(0, 50));

    await page.click('[data-testid="install-update"]');
    await page.waitForSelector('.update-progress-box.is-error', { timeout: 20000 });
    const errText = (await page.locator('.update-progress-box').innerText()).replace(/\s+/g, ' ');
    check('SHA-256 不一致时拦截更新', errText.includes('安装包校验失败（SHA-256 不一致），已取消更新'), errText);
    await page.waitForTimeout(300);
    check('校验失败后临时文件已清理', !fs.existsSync(partExe) && !fs.existsSync(targetExe), `part=${fs.existsSync(partExe)} target=${fs.existsSync(targetExe)}`);
    try {
      await page.screenshot({ path: path.join(shots, 'win-update-mismatch.png'), fullPage: false, timeout: 8000, animations: 'disabled' });
    } catch {
      // 忽略截图失败
    }
    await app.close().catch(() => undefined);
  }

  // ------------------------------------------------------------ 场景 B：校验通过并尝试启动安装程序
  manifest = buildManifest(port, dummySha);
  {
    const { app, page } = await openSettings(port);
    const statusLog = [];
    page.on('console', (msg) => {
      const text = msg.text();
      if (text.startsWith('[update-status]')) statusLog.push(text.replace('[update-status]', '').trim());
    });
    await page.click('[data-testid="check-update"]');
    await page.waitForSelector('.update-available', { timeout: 10000 });
    // 应用会在启动安装程序约 900ms 后退出，提前把进度区文案变化通过 console 传回测试进程
    await page.evaluate(() => {
      const record = () => {
        const el = document.querySelector('.update-progress-box');
        const t = el ? el.innerText.replace(/\s+/g, ' ').trim() : '';
        if (t && window.__lastStatus !== t) {
          window.__lastStatus = t;
          console.log('[update-status] ' + t);
        }
      };
      new MutationObserver(record).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      record();
    });
    await page.click('[data-testid="install-update"]');

    let installed = false;
    for (let i = 0; i < 60; i += 1) {
      if (fs.existsSync(targetExe)) {
        installed = true;
        break;
      }
      await sleep(150);
    }
    check('校验通过后安装包落盘到临时目录', installed, targetExe);
    if (installed) {
      const sha = crypto.createHash('sha256').update(fs.readFileSync(targetExe)).digest('hex');
      check('落盘文件内容与清单 SHA-256 一致', sha === dummySha, sha.slice(0, 16));
    }
    // 等待应用自行退出（说明已进入启动安装程序阶段）
    await sleep(2500);
    const joined = statusLog.join(' || ');
    check('进入安装阶段并给出明确状态', /无法启动安装程序|校验通过|正在等待系统安装/.test(joined), joined || '未捕获到状态变化');
    await app.close().catch(() => undefined);
  }

  cleanupTemp();
  server.close();

  const passed = results.filter((r) => r.ok).length;
  fs.writeFileSync(
    path.join(root, '.tmp', 'e2e-update-win-result.json'),
    JSON.stringify({ total: results.length, passed, failed: results.length - passed, results, at: new Date().toISOString() }, null, 2),
    'utf8',
  );
  console.log(`\n${passed}/${results.length} checks passed`);
  process.exit(passed === results.length ? 0 : 1);
})().catch((err) => {
  console.error(err);
  server.close();
  process.exit(1);
});
