const path = require('node:path');
const { _electron: electron } = require('playwright-core');

(async () => {
  const root = path.resolve(__dirname, '..');
  const env = { ...process.env, XUEHUI_UPDATE_URL: 'http://127.0.0.1:9/updates/latest.json', XUEHUI_DISABLE_GPU: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_OPTIONS;
  const app = await electron.launch({
    args: [root, '--no-sandbox'],
    env,
  });
  const page = await app.firstWindow();
  page.on('console', (msg) => console.log('[renderer]', msg.type(), msg.text()));
  page.on('pageerror', (err) => console.log('[pageerror]', err.message));
  await page.waitForSelector('.onboarding', { timeout: 20000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(root, '.tmp/shots/01-onboarding.png') });
  console.log('title:', await page.title());
  console.log('onboarding visible');
  await app.close();
})().catch((err) => {
  console.error('E2E failed:', err);
  process.exit(1);
});
