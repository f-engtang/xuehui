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

  const snap = async (name, fullPage = true) => {
    try {
      await page.screenshot({ path: path.join(shots, name), fullPage, timeout: 8000, animations: 'disabled' });
    } catch (e) {
      console.log('WARN screenshot failed: ' + name);
    }
  };

  await page.waitForSelector('.onboarding, .app-shell', { timeout: 20000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.onboarding');
  await page.waitForTimeout(400);
  await snap('01-onboarding.png', false);

  // onboarding
  await page.locator('.onboarding-stage', { hasText: '初中' }).click();
  await page.locator('.onboarding-grade', { hasText: '初一' }).click();
  await page.fill('.onboarding-nickname input', '小林');
  await page.click('.onboarding-submit');
  await page.waitForSelector('.home-page');
  await page.waitForTimeout(500);
  await snap('02-home.png');
  check('引导完成进入首页', true);
  check('首页推荐课程卡片数量>=4', (await page.locator('.course-card').count()) >= 4, String(await page.locator('.course-card').count()));

  // course detail
  await page.locator('.course-card').first().click();
  await page.waitForSelector('.detail-page');
  await page.waitForTimeout(300);
  const courseTitle = await page.locator('.detail-info h1').innerText();
  check('进入课程详情', Boolean(courseTitle), courseTitle);
  await page.click('.detail-actions .btn-outline'); // favorite
  check('收藏按钮切换为已收藏', (await page.locator('.detail-actions .btn-outline').innerText()).includes('已收藏'));
  await snap('03-detail.png');

  // player
  await page.locator('.lesson-row').first().click();
  await page.waitForSelector('.player-page');
  await page.waitForFunction(() => {
    const v = document.querySelector('video');
    return v && v.readyState >= 1 && v.duration > 1;
  }, { timeout: 15000 });
  await page.waitForTimeout(500);
  await snap('04-player-idle.png');
  const meta = await page.evaluate(() => {
    const v = document.querySelector('video');
    return { duration: v.duration, videoWidth: v.videoWidth, videoHeight: v.videoHeight, src: v.currentSrc };
  });
  check('本地视频元数据加载', meta.videoWidth === 1280 && meta.duration > 5, JSON.stringify(meta));

  await page.click('.video-center-play');
  await page.waitForTimeout(2800);
  const playing = await page.evaluate(() => {
    const v = document.querySelector('video');
    return { currentTime: v.currentTime, paused: v.paused, rate: v.playbackRate };
  });
  check('点击后视频开始播放', playing.currentTime > 1 && !playing.paused, JSON.stringify(playing));

  // notes
  await page.locator('.player-tabs button', { hasText: '课程笔记' }).click();
  await page.fill('.notes-panel textarea', '凑十法：看大数、拆小数、凑成十、加剩数。');
  // exercise
  await page.locator('.player-tabs button', { hasText: '随堂练习' }).click();
  await page.locator('.exercise-option').nth(1).click();
  await page.waitForSelector('.exercise-result.ok');
  check('随堂练习答对并显示解析', true);
  await snap('05-player-exercise.png');

  // wait a bit more then pause to flush progress
  await page.waitForTimeout(3200);
  if (!(await page.locator('.video-center-play').isVisible().catch(() => false))) {
    // still playing
    await page.click('.ctrl-play');
  }
  await page.waitForTimeout(700);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('xuehui.state.v1') || '{}'));
  const progressKeys = Object.keys(stored.progress || {});
  const noteKeys = Object.keys(stored.notes || {});
  check('学习进度写入本地存储', progressKeys.length >= 1 && stored.progress[progressKeys[0]].seconds > 1, JSON.stringify(stored.progress[progressKeys[0]] || null));
  check('笔记写入本地存储', noteKeys.length >= 1, String(noteKeys.length));
  check('学习时长累计', Object.values(stored.activity || {}).some((v) => v > 1), JSON.stringify(stored.activity));
  check('收藏写入本地存储', (stored.favorites || []).length === 1);

  // courses filter
  await page.locator('.nav-item', { hasText: '课程中心' }).click();
  await page.waitForSelector('.courses-page');
  await page.locator('.filter-row .chip', { hasText: '高中' }).click();
  await page.locator('.filter-row .chip', { hasText: '高一' }).click();
  await page.locator('.filter-row .chip', { hasText: '数学' }).click();
  await page.waitForTimeout(300);
  const filteredCount = await page.locator('.course-card').count();
  const filteredTitle = filteredCount ? await page.locator('.course-card h3').first().innerText() : '';
  check('学段+年级+科目筛选结果正确', filteredCount >= 1 && filteredTitle.includes('函数的单调性'), `${filteredCount} / ${filteredTitle}`);
  await snap('06-courses-filter.png');

  // open filtered course and start -> player
  await page.locator('.course-card').first().click();
  await page.waitForSelector('.detail-page');
  await page.click('.detail-actions .btn-primary');
  await page.waitForSelector('.player-page');
  await page.waitForTimeout(800);
  const secondTitle = await page.locator('.player-info h1').innerText();
  check('从详情页进入播放器', secondTitle.includes('单调性') || secondTitle.length > 0, secondTitle);

  // home with continue learning
  await page.locator('.nav-item', { hasText: '首页' }).click();
  await page.waitForSelector('.home-page');
  await page.waitForTimeout(400);
  const continueCount = await page.locator('.continue-card').count();
  check('首页出现继续学习卡片', continueCount >= 1, String(continueCount));
  await snap('07-home-continue.png');

  // learning
  await page.locator('.nav-item', { hasText: '我的学习' }).click();
  await page.waitForSelector('.learning-page');
  await page.waitForTimeout(300);
  check('我的学习列出已开始课程', (await page.locator('.learning-card').count()) >= 1, String(await page.locator('.learning-card').count()));
  await snap('08-learning.png');

  // report
  await page.locator('.nav-item', { hasText: '学习报告' }).click();
  await page.waitForSelector('.report-page');
  await page.waitForTimeout(400);
  check('学习报告渲染周图表', (await page.locator('.week-col').count()) === 7);
  await snap('09-report.png');

  // favorites
  await page.locator('.nav-item', { hasText: '我的收藏' }).click();
  await page.waitForSelector('.favorites-page');
  check('收藏页显示已收藏课程', (await page.locator('.course-card').count()) === 1, String(await page.locator('.course-card').count()));
  await snap('10-favorites.png');

  // grade picker modal
  await page.click('.grade-pill');
  await page.waitForSelector('.grade-modal');
  await snap('11-grade-picker.png', false);
  await page.locator('.stage-option', { hasText: '成人技能' }).click();
  await page.locator('.grade-option', { hasText: '职场提升' }).click();
  await page.locator('.modal-actions .btn-primary').click();
  await page.waitForTimeout(300);
  const pillText = await page.locator('.grade-pill').innerText();
  check('弹窗切换学段年级生效', pillText.includes('成人技能') && pillText.includes('职场提升'), pillText.replace(/\s+/g, ' '));

  // settings + update check (offline feed)
  await page.locator('.nav-item', { hasText: '设置与更新' }).click();
  await page.waitForSelector('.settings-page');
  await page.waitForTimeout(300);
  await snap('12-settings.png');
  await page.click('[data-testid="check-update"]');
  await page.waitForSelector('.update-msg.warn', { timeout: 15000 });
  const warnText = await page.locator('.update-msg.warn').innerText();
  check('更新检查失败时给出明确提示', warnText.includes('无法检查更新') || warnText.includes('暂时无法'), warnText.replace(/\s+/g, ' ').slice(0, 80));
  await snap('13-settings-update-error.png');

  // export data via localStorage sanity (export button triggers download; just click and verify no crash)
  await page.locator('.data-actions .btn', { hasText: '导出备份' }).click();
  await page.waitForTimeout(500);
  check('导出备份按钮可点击无异常', true);

  const realErrors = errors.filter((e) => !e.includes('Electron Security Warning') && !e.includes('Autofill'));
  check('渲染进程无 JS 报错', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));

  await app.close();
  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(path.join(root, '.tmp', 'e2e-electron-result.json'), JSON.stringify(results, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exit(1);
})().catch((err) => {
  console.error('E2E failed:', err);
  process.exit(1);
});
