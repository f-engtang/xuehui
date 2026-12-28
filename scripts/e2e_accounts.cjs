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
  const snap = async (name) => {
    try {
      await page.screenshot({ path: path.join(shots, name), timeout: 8000, animations: 'disabled' });
    } catch {
      // ignore
    }
  };

  await page.waitForSelector('.onboarding, .app-shell', { timeout: 20000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.onboarding');
  await page.locator('.onboarding-stage', { hasText: '大学' }).click();
  await page.locator('.onboarding-grade', { hasText: '大一' }).click();
  await page.fill('.onboarding-nickname input', '访客小林');
  await page.click('.onboarding-submit');
  await page.waitForSelector('.home-page');
  await page.waitForTimeout(300);

  // 访客态先学一节开放教材并做笔记
  await page.locator('.nav-item', { hasText: '课程中心' }).click();
  await page.waitForSelector('.courses-page');
  await page.fill('.filter-search input', '编程导论');
  await page.waitForTimeout(350);
  await page.locator('.course-card').first().click();
  await page.waitForSelector('.detail-page');
  await page.locator('.detail-actions .btn-primary').click();
  await page.waitForSelector('.reading-article .reading-p');
  await page.fill('.notes-panel textarea', '访客笔记：计算机与程序');
  await page.locator('.player-tabs button', { hasText: '来源与要点' }).click();
  await page.locator('.player-tabs button', { hasText: '课程笔记' }).click();
  await page.locator('.btn', { hasText: '我已读完' }).click();
  await page.waitForSelector('.reading-done');
  const guestState = await page.evaluate(() => JSON.parse(localStorage.getItem('xuehui.state.v1')));
  const noteKey = Object.keys(guestState.notes)[0];
  check('访客态进度与笔记已落盘', Boolean(noteKey) && Object.values(guestState.progress).some((p) => p.completed), `${noteKey || ''}`);

  // 进入设置页注册账号 alice
  await page.locator('.nav-item', { hasText: '设置' }).click();
  await page.waitForSelector('#account-panel');
  await page.locator('.auth-tabs button', { hasText: '注册' }).click();
  await page.locator('.auth-form input').nth(0).fill('alice');
  await page.locator('.auth-form input').nth(1).fill('爱丽丝');
  await page.locator('.auth-form input').nth(2).fill('pass1234');
  await page.locator('.auth-form button[type="submit"]').click();
  await page.waitForSelector('.account-card');
  const aliceCard = await page.locator('.account-card').innerText();
  check('注册并登录本地账号', aliceCard.includes('爱丽丝') && aliceCard.includes('@alice'), aliceCard.replace(/\s+/g, ' '));
  const aliceState = await page.evaluate(() => JSON.parse(localStorage.getItem('xuehui.state.v1')));
  check('注册后继承访客学习数据', aliceState.notes[noteKey]?.includes('访客笔记') && Object.values(aliceState.progress).some((p) => p.completed));
  const syncText = await page.locator('.sync-status').innerText();
  check('同步适配器明确区分本机与云端', syncText.includes('本机存储') && syncText.includes('已启用') && syncText.includes('云端同步') && syncText.includes('待开通'), syncText.replace(/\s+/g, ' ').slice(0, 90));
  await snap('account-01-registered.png');

  // 退出登录 -> 访客态仍保留原数据
  await page.locator('.account-card button', { hasText: '退出登录' }).click();
  await page.waitForSelector('.auth-form');
  const afterLogout = await page.evaluate(() => JSON.parse(localStorage.getItem('xuehui.state.v1')));
  check('退出后回到访客态且数据不丢失', afterLogout.notes[noteKey]?.includes('访客笔记'), `${noteKey || ''}`);

  // 注册第二个账号 bob：数据应隔离
  await page.locator('.auth-tabs button', { hasText: '注册' }).click();
  await page.locator('.auth-form input').nth(0).fill('bob');
  await page.locator('.auth-form input').nth(1).fill('鲍勃');
  await page.locator('.auth-form input').nth(2).fill('pass5678');
  await page.locator('.auth-form button[type="submit"]').click();
  await page.waitForSelector('.account-card');
  const bobState = await page.evaluate(() => JSON.parse(localStorage.getItem('xuehui.state.v1')));
  check('新账号学习数据与其他账号隔离', Object.keys(bobState.notes).length === 0 && Object.keys(bobState.progress).length === 0, `notes=${Object.keys(bobState.notes).length} progress=${Object.keys(bobState.progress).length}`);

  // 退出后用错误密码登录应被拒绝
  await page.locator('.account-card button', { hasText: '退出登录' }).click();
  await page.waitForSelector('.auth-form');
  await page.locator('.auth-form input').nth(0).fill('alice');
  await page.locator('.auth-form input').nth(1).fill('wrongpass');
  await page.locator('.auth-form button[type="submit"]').click();
  await page.waitForSelector('.inline-msg.bad');
  const badMsg = await page.locator('.inline-msg.bad').innerText();
  check('密码错误给出明确提示', badMsg.includes('密码不正确'), badMsg);
  await snap('account-02-login-error.png');

  // 正确密码登录 alice，进度恢复
  await page.locator('.auth-form input').nth(1).fill('pass1234');
  await page.locator('.auth-form button[type="submit"]').click();
  await page.waitForSelector('.account-card');
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('xuehui.state.v1')));
  check('重新登录恢复 alice 的学习进度', restored.notes[noteKey]?.includes('访客笔记') && Object.values(restored.progress).some((p) => p.completed));

  // 刷新后会话保持
  await page.reload();
  await page.waitForSelector('.app-shell');
  await page.locator('.nav-item', { hasText: '设置' }).click();
  await page.waitForSelector('.account-card');
  check('刷新页面后登录会话保持', (await page.locator('.account-card').innerText()).includes('@alice'));
  await snap('account-03-session.png');

  check('运行期间无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));

  await app.close();
  const passed = results.filter((r) => r.ok).length;
  fs.writeFileSync(path.join(root, '.tmp', 'e2e-accounts-result.json'), JSON.stringify({ total: results.length, passed, failed: results.length - passed, results, at: new Date().toISOString() }, null, 2));
  console.log(`\n${passed}/${results.length} checks passed`);
  process.exit(passed === results.length ? 0 : 1);
})().catch((err) => {
  console.error('E2E 运行失败：', err);
  process.exit(1);
});
