import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import pkg from './package.json';

/**
 * Electron (file://) 与 Android WebView (file:///android_asset) 不支持远程 ES module 脚本，
 * 因此生产构建输出单文件 IIFE，并把入口 script 标签改为普通 defer 脚本。
 */
function classicScript(): Plugin {
  return {
    name: 'xuehui-classic-script',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml(html) {
      return html.replace(/<script type="module" crossorigin/g, '<script defer');
    },
  };
}

/**
 * dist/media（60 节示例课程视频与海报）与 dist/icons 是脚本预先生成的静态资源，
 * 不参与每次构建，也不能被 emptyOutDir 整体清空。
 * 这里只清理每次构建会重新生成的入口、带哈希的 assets 与发布清单。
 */
function cleanGenerated(): Plugin {
  return {
    name: 'xuehui-clean-generated',
    apply: 'build',
    buildStart() {
      const outDir = path.resolve(__dirname, 'dist');
      for (const name of ['index.html', 'assets', 'updates']) {
        fs.rmSync(path.join(outDir, name), { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), classicScript(), cleanGenerated()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    emptyOutDir: false,
    cssCodeSplit: false,
    modulePreload: false,
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'assets/app-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
