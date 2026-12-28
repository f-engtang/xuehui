const { app, BrowserWindow, Menu, ipcMain, net, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { Readable } = require('node:stream');

const DEFAULT_FEED_URL = 'https://wbapp-vy9jisdqbxb8bh6nv4y8sl.app.workbuddy.cc/updates/latest.json?sharecode=CY6ELAJIZL';
const FEED_URL = process.env.XUEHUI_UPDATE_URL || DEFAULT_FEED_URL;

let mainWindow = null;
let installing = false;

// 无 GPU 的远程桌面 / 虚拟机环境可通过环境变量降级为软件渲染
if (process.env.XUEHUI_DISABLE_GPU === '1') {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu');
}

function compareVersions(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 920,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: '#f5f2ec',
    title: '学汇',
    icon: path.join(__dirname, 'icon.png'),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

async function fetchFeed() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await net.fetch(`${FEED_URL}${FEED_URL.includes('?') ? '&' : '?'}t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: res.status === 404 ? '更新源尚未发布（未找到 latest.json）' : `更新源返回 ${res.status}` };
    }
    return { ok: true, feed: await res.json() };
  } catch (err) {
    const msg = err && err.name === 'AbortError' ? '连接更新源超时' : '无法连接更新源，请检查网络';
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

ipcMain.on('app:version', (event) => {
  event.returnValue = app.getVersion();
});

ipcMain.handle('update:check', async () => {
  const currentVersion = app.getVersion();
  const result = await fetchFeed();
  if (!result.ok) {
    return { ok: false, currentVersion, hasUpdate: false, error: result.error };
  }
  const feed = result.feed || {};
  const p = (feed.platforms && feed.platforms.windows) || {};
  const info = {
    version: p.version || feed.version || '',
    notes: p.notes || feed.notes || '',
    releaseDate: p.releaseDate || feed.releaseDate || '',
    url: p.url || feed.url || '',
    sha256: (p.sha256 || feed.sha256 || '').toLowerCase(),
    size: p.size || feed.size || 0,
  };
  if (!info.version || !info.url || !/^[a-f0-9]{64}$/.test(info.sha256)) {
    return { ok: false, currentVersion, hasUpdate: false, error: '更新清单缺少 Windows 版本信息或校验值' };
  }
  return { ok: true, currentVersion, hasUpdate: compareVersions(info.version, currentVersion) > 0, info };
});

function sendUpdateEvent(sender, payload) {
  try {
    if (!sender.isDestroyed()) sender.send('update:event', payload);
  } catch {
    // window closed
  }
}

ipcMain.handle('update:install', async (event, info) => {
  if (installing) return { ok: false, error: '更新正在进行中' };
  const sender = event.sender;
  const url = String(info && info.url ? info.url : '');
  const sha256 = String(info && info.sha256 ? info.sha256 : '').toLowerCase();
  const version = String(info && info.version ? info.version : '');
  const allowedUrl = /^https:\/\//i.test(url) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(url);
  if (!allowedUrl || !/^[a-f0-9]{64}$/.test(sha256) || !/^[0-9A-Za-z.+-]{1,32}$/.test(version)) {
    return { ok: false, error: '更新信息不合法' };
  }
  if (process.platform !== 'win32') {
    return { ok: false, error: '当前安装包仅支持 Windows 自动更新' };
  }

  installing = true;
  const dir = path.join(app.getPath('temp'), 'xuehui-update');
  const target = path.join(dir, `XueHui-Setup-${version}.exe`);
  const part = `${target}.part`;
  try {
    await fsp.mkdir(dir, { recursive: true });
    await fsp.rm(part, { force: true });
    sendUpdateEvent(sender, { type: 'downloading', percent: 0, message: '正在连接更新源…' });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10 * 60 * 1000);
    let res;
    try {
      res = await net.fetch(url, { cache: 'no-store', signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok || !res.body) {
      throw new Error(`下载更新包失败（HTTP ${res.status}）`);
    }
    const total = Number(res.headers.get('content-length')) || Number(info.size) || 0;
    const hash = crypto.createHash('sha256');
    let received = 0;
    let lastSent = 0;
    const nodeStream = Readable.fromWeb(res.body);
    const out = fs.createWriteStream(part);
    await new Promise((resolve, reject) => {
      nodeStream.on('data', (chunk) => {
        hash.update(chunk);
        received += chunk.length;
        const now = Date.now();
        if (now - lastSent > 120) {
          lastSent = now;
          const percent = total > 0 ? Math.min(99, Math.round((received / total) * 100)) : 0;
          sendUpdateEvent(sender, { type: 'downloading', percent, message: `正在下载更新包 ${percent}%` });
        }
      });
      nodeStream.on('error', reject);
      out.on('error', reject);
      out.on('finish', resolve);
      nodeStream.pipe(out);
    });
    const digest = hash.digest('hex');
    sendUpdateEvent(sender, { type: 'verifying', percent: 100, message: '正在校验安装包完整性…' });
    if (digest !== sha256) {
      await fsp.rm(part, { force: true });
      throw new Error('安装包校验失败（SHA-256 不一致），已取消更新');
    }
    await fsp.rm(target, { force: true });
    await fsp.rename(part, target);

    sendUpdateEvent(sender, { type: 'installing', percent: 100, message: '安装包校验通过，正在启动安装程序…' });
    const child = spawn(target, ['/S', '--updated'], { detached: true, stdio: 'ignore' });
    child.on('error', (err) => {
      sendUpdateEvent(sender, { type: 'error', message: `无法启动安装程序：${err.message}` });
      installing = false;
    });
    child.unref();
    setTimeout(() => {
      app.quit();
    }, 900);
    return { ok: true };
  } catch (err) {
    installing = false;
    await fsp.rm(part, { force: true }).catch(() => undefined);
    const message = err && err.message ? err.message : '更新失败，请稍后重试';
    sendUpdateEvent(sender, { type: 'error', message });
    return { ok: false, error: message };
  }
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('com.xuehui.learning');
    Menu.setApplicationMenu(null);
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
