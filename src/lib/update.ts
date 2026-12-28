import type { UpdateCheckResult, UpdateEvent, UpdateInfo } from '../types';

declare global {
  interface Window {
    xuehuiNative?: {
      platform: 'windows';
      version: string;
      checkUpdate: () => Promise<UpdateCheckResult>;
      downloadAndInstall: (info: UpdateInfo) => Promise<{ ok: boolean; error?: string }>;
      onEvent: (cb: (event: UpdateEvent) => void) => () => void;
    };
    XueHuiAndroid?: {
      getVersion: () => string;
      checkUpdate: () => string;
      checkUpdateAsync?: (requestId: string) => void;
      downloadAndInstall: (url: string, sha256: string, version: string, size: number) => void;
    };
    __xuehuiNativeEvent?: (json: string) => void;
    __xuehuiUpdateResult?: (requestId: string, json: string) => void;
  }
}

export const APP_VERSION: string = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

export type Platform = 'windows' | 'android' | 'web';

export function detectPlatform(): Platform {
  if (typeof window !== 'undefined') {
    if (window.xuehuiNative) return 'windows';
    if (window.XueHuiAndroid) return 'android';
  }
  return 'web';
}

export function platformLabel(platform: Platform = detectPlatform()): string {
  if (platform === 'windows') return 'Windows 桌面端';
  if (platform === 'android') return 'Android 安卓端';
  return '网页版';
}

export function compareVersions(a: string, b: string): number {
  const pa = String(a).replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

interface FeedPlatform {
  version?: string;
  url?: string;
  sha256?: string;
  size?: number;
  notes?: string;
  releaseDate?: string;
}

interface UpdateFeed {
  version: string;
  notes?: string;
  releaseDate?: string;
  url?: string;
  sha256?: string;
  size?: number;
  platforms?: Partial<Record<Platform, FeedPlatform>>;
}

export function resolveFeedInfo(feed: UpdateFeed, platform: Platform): UpdateInfo {
  const p = feed.platforms?.[platform] ?? {};
  return {
    version: p.version || feed.version,
    notes: p.notes ?? feed.notes,
    releaseDate: p.releaseDate ?? feed.releaseDate,
    url: p.url || feed.url || '',
    sha256: p.sha256 || feed.sha256 || '',
    size: p.size ?? feed.size,
  };
}

export async function checkWebUpdate(): Promise<UpdateCheckResult> {
  const currentVersion = APP_VERSION;
  try {
    const url = new URL('./updates/latest.json', document.baseURI);
    // 保留当前页面的查询参数（例如托管平台的访问口令 sharecode），并追加时间戳避免缓存
    const params = new URLSearchParams(window.location.search);
    params.set('t', String(Date.now()));
    url.search = params.toString();
    const res = await fetch(url.toString(), { cache: 'no-store' });
    if (!res.ok) {
      return { ok: false, currentVersion, hasUpdate: false, error: res.status === 404 ? '更新源尚未发布（未找到 updates/latest.json）' : `更新源返回 ${res.status}` };
    }
    const feed = (await res.json()) as UpdateFeed;
    if (!feed?.version) return { ok: false, currentVersion, hasUpdate: false, error: '更新清单格式不正确' };
    const info = resolveFeedInfo(feed, 'web');
    return { ok: true, currentVersion, hasUpdate: compareVersions(info.version, currentVersion) > 0, info };
  } catch (err) {
    return { ok: false, currentVersion, hasUpdate: false, error: err instanceof Error ? err.message : '无法连接更新源' };
  }
}

export async function checkForUpdate(): Promise<UpdateCheckResult> {
  if (typeof window !== 'undefined' && window.xuehuiNative) {
    try {
      return await window.xuehuiNative.checkUpdate();
    } catch (err) {
      return { ok: false, currentVersion: APP_VERSION, hasUpdate: false, error: err instanceof Error ? err.message : '检查更新失败' };
    }
  }
  if (typeof window !== 'undefined' && window.XueHuiAndroid) {
    const bridge = window.XueHuiAndroid;
    const failed = (error: string): UpdateCheckResult => ({ ok: false, currentVersion: APP_VERSION, hasUpdate: false, error });
    const checkAsync = typeof bridge.checkUpdateAsync === 'function' ? bridge.checkUpdateAsync.bind(bridge) : null;
    if (checkAsync) {
      // 安卓端走异步桥接：网络请求在原生线程完成，结果通过 window.__xuehuiUpdateResult 回调
      return await new Promise<UpdateCheckResult>((resolve) => {
        const requestId = `u${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
        let settled = false;
        let timer = 0;
        const finish = (result: UpdateCheckResult) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          if (window.__xuehuiUpdateResult === handler) window.__xuehuiUpdateResult = undefined;
          resolve(result);
        };
        const handler = (id: string, json: string) => {
          if (id !== requestId) return;
          try {
            finish(JSON.parse(json) as UpdateCheckResult);
          } catch {
            finish(failed('更新结果解析失败，请稍后重试'));
          }
        };
        timer = window.setTimeout(() => finish(failed('连接更新源超时，请检查网络后重试')), 15000);
        window.__xuehuiUpdateResult = handler;
        try {
          checkAsync(requestId);
        } catch {
          finish(failed('检查更新失败，请稍后重试'));
        }
      });
    }
    try {
      return JSON.parse(bridge.checkUpdate()) as UpdateCheckResult;
    } catch {
      return failed('检查更新失败，请稍后重试');
    }
  }
  return checkWebUpdate();
}

export function downloadAndInstall(info: UpdateInfo, onEvent: (event: UpdateEvent) => void): () => void {
  if (typeof window !== 'undefined' && window.xuehuiNative) {
    const off = window.xuehuiNative.onEvent(onEvent);
    window.xuehuiNative
      .downloadAndInstall(info)
      .then((res) => {
        if (!res?.ok) onEvent({ type: 'error', message: res?.error || '更新失败' });
      })
      .catch((err) => onEvent({ type: 'error', message: err instanceof Error ? err.message : '更新失败' }));
    return off;
  }
  if (typeof window !== 'undefined' && window.XueHuiAndroid) {
    window.__xuehuiNativeEvent = (json: string) => {
      try {
        onEvent(JSON.parse(json) as UpdateEvent);
      } catch {
        onEvent({ type: 'error', message: '更新事件解析失败' });
      }
    };
    try {
      window.XueHuiAndroid.downloadAndInstall(info.url, info.sha256, info.version, info.size ?? 0);
    } catch {
      onEvent({ type: 'error', message: '无法启动下载，请检查存储权限' });
    }
    return () => {
      window.__xuehuiNativeEvent = undefined;
    };
  }
  onEvent({ type: 'error', message: '网页版无需下载安装包，刷新页面即可获取最新版本' });
  return () => undefined;
}
