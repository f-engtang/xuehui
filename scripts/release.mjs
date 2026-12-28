#!/usr/bin/env node
/**
 * 学汇发布脚本
 *   1. 收集已构建的安装包（release/windows/*.exe、release/android/*.apk）
 *   2. 计算 SHA-256 与体积
 *   3. 生成 updates/latest.json 并同步到 dist/updates/latest.json（随网页端一起部署）
 *   4. 可选：--upload 调用 GitHub CLI 创建 / 更新 Release 并上传安装包
 *
 * 用法：
 *   node scripts/release.mjs
 *   node scripts/release.mjs --notes "本次更新内容"
 *   node scripts/release.mjs --base https://github.com/you/xuehui/releases/download/v1.0.0
 *   node scripts/release.mjs --upload
 *
 * 下载地址基址优先级：--base > 环境变量 XUEHUI_DOWNLOAD_BASE > release.config.json 的 downloadBase
 *   都没有时：配置了 repo（release.config.json 或 GITHUB_REPOSITORY）则用
 *   https://github.com/<repo>/releases/download/v<version>，否则使用占位地址并给出警告。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name);
const getOption = (name, fallback = '') => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(file);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function humanSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

async function main() {
  const pkg = readJson(path.join(ROOT, 'package.json'));
  if (!pkg) throw new Error('未找到 package.json');
  const config = readJson(path.join(ROOT, 'release.config.json')) || {};

  const version = getOption('--version', process.env.XUEHUI_VERSION || pkg.version).replace(/^v/i, '');
  const releaseDate = getOption('--release-date', process.env.XUEHUI_RELEASE_DATE || new Date().toISOString());
  const notes = getOption('--notes', process.env.XUEHUI_RELEASE_NOTES || config.notes || `学汇 v${version} 发布。`);

  const repo = String(config.repo || process.env.GITHUB_REPOSITORY || '').trim();
  let base = getOption('--base', process.env.XUEHUI_DOWNLOAD_BASE || config.downloadBase || '').trim();
  let placeholder = false;
  if (!base) {
    if (repo) {
      base = `https://github.com/${repo}/releases/download/v{version}`;
    } else {
      base = 'https://github.com/OWNER/REPO/releases/download/v{version}';
      placeholder = true;
    }
  }
  base = base.replace('{version}', version).replace(/\/+$/, '');

  const artifacts = [
    { platform: 'windows', label: 'Windows 安装包', rel: `release/windows/XueHui-Setup-${version}.exe` },
    { platform: 'android', label: 'Android 安装包', rel: `release/android/XueHui-Android-${version}.apk` },
  ].map((a) => ({ ...a, abs: path.join(ROOT, a.rel) }));

  const built = [];
  for (const a of artifacts) {
    if (!fs.existsSync(a.abs)) continue;
    const stat = fs.statSync(a.abs);
    const sha256 = await sha256File(a.abs);
    built.push({
      platform: a.platform,
      label: a.label,
      file: path.basename(a.abs),
      abs: a.abs,
      url: `${base}/${encodeURIComponent(path.basename(a.abs))}`,
      sha256,
      size: stat.size,
    });
  }

  if (built.length === 0) {
    console.error('未找到任何安装包。请先执行：');
    console.error('  npm run dist:win       # 生成 release/windows/XueHui-Setup-<version>.exe');
    console.error('  npm run build:android  # 生成 release/android/XueHui-Android-<version>.apk');
    process.exit(1);
  }

  const entry = (a) => ({
    version,
    url: a.url,
    sha256: a.sha256,
    size: a.size,
    notes,
    releaseDate,
  });

  const win = built.find((a) => a.platform === 'windows');
  const android = built.find((a) => a.platform === 'android');

  const manifest = {
    version,
    notes,
    releaseDate,
    ...(win ? { url: win.url, sha256: win.sha256, size: win.size } : {}),
    platforms: {
      ...(win ? { windows: entry(win) } : {}),
      ...(android ? { android: entry(android) } : {}),
      web: {
        version,
        notes: '网页版刷新页面即可获取最新版本，学习记录保存在本机浏览器中。',
        releaseDate,
      },
    },
  };

  const updatesDir = path.join(ROOT, 'updates');
  fs.mkdirSync(updatesDir, { recursive: true });
  fs.writeFileSync(path.join(updatesDir, 'latest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  const distDir = path.join(ROOT, 'dist');
  if (fs.existsSync(distDir)) {
    fs.mkdirSync(path.join(distDir, 'updates'), { recursive: true });
    fs.writeFileSync(path.join(distDir, 'updates', 'latest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  }

  console.log(`\n学汇 v${version} 更新清单已生成`);
  console.log(`  源文件：updates/latest.json`);
  console.log(`  网页端：dist/updates/latest.json${fs.existsSync(distDir) ? '' : '（dist 不存在，已跳过）'}`);
  console.log(`  发布时间：${releaseDate}`);
  for (const a of built) {
    console.log(`\n  [${a.label}] ${a.file}`);
    console.log(`    体积：${humanSize(a.size)}（${a.size} 字节）`);
    console.log(`    SHA-256：${a.sha256}`);
    console.log(`    下载地址：${a.url}`);
  }
  const missing = artifacts.filter((a) => !built.some((b) => b.platform === a.platform));
  if (missing.length) {
    console.log(`\n  提示：尚未构建 ${missing.map((m) => m.label).join('、')}，清单中不包含对应平台。`);
  }

  if (placeholder) {
    console.log('\n  ⚠ 未配置下载地址基址：清单中的下载地址是占位地址（OWNER/REPO）。');
    console.log('    发布前请在 release.config.json 填写 repo 或 downloadBase，或使用 --base 参数，');
    console.log('    也可以直接运行：node scripts/release.mjs --upload（会自动使用 GITHUB_REPOSITORY）。');
  }

  if (hasFlag('--upload')) {
    if (!repo) {
      console.error('\n无法上传：未配置 GitHub 仓库。请在 release.config.json 填写 repo（如 "your-name/xuehui"），或设置环境变量 GITHUB_REPOSITORY。');
      process.exit(1);
    }
    const tag = `v${version}`;
    const files = built.map((b) => b.abs);
    let releaseExists = true;
    try {
      execFileSync('gh', ['release', 'view', tag, '-R', repo], { stdio: 'ignore' });
    } catch {
      releaseExists = false;
    }
    try {
      if (releaseExists) {
        execFileSync('gh', ['release', 'upload', tag, ...files, '-R', repo, '--clobber'], { stdio: 'inherit' });
      } else {
        execFileSync('gh', ['release', 'create', tag, ...files, '-R', repo, '-t', `学汇 ${tag}`, '-n', notes], { stdio: 'inherit' });
      }
      console.log(`\n已上传到 GitHub Release：https://github.com/${repo}/releases/tag/${tag}`);
    } catch (err) {
      console.error('\n上传失败：', err && err.message ? err.message : err);
      console.error('请确认已安装 GitHub CLI（gh）并完成登录（gh auth login）。');
      process.exit(1);
    }
  } else {
    console.log('\n下一步：');
    console.log('  1) 把安装包上传到 GitHub Release（推荐）或你的下载服务器，确保下载地址与清单一致；');
    console.log('  2) 运行 node scripts/release.mjs --upload 可自动创建 Release 并上传（需要 gh 登录）；');
    console.log('  3) 重新部署 dist/（含 updates/latest.json），客户端即可在应用内检查到新版本。');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
