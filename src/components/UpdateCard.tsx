import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Globe, Laptop, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react';
import type { UpdateCheckResult, UpdateEvent } from '../types';
import { formatBytes, formatDateTime } from '../lib/format';
import { APP_VERSION, checkForUpdate, detectPlatform, downloadAndInstall, platformLabel } from '../lib/update';

const PLATFORM_ICONS = { windows: Laptop, android: Smartphone, web: Globe };

export function UpdateCard() {
  const platform = detectPlatform();
  const PlatformIcon = PLATFORM_ICONS[platform];
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [installing, setInstalling] = useState(false);
  const [event, setEvent] = useState<UpdateEvent | null>(null);
  const [progress, setProgress] = useState(0);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanupRef.current?.(), []);

  const doCheck = async () => {
    if (checking || installing) return;
    setChecking(true);
    setResult(null);
    setEvent(null);
    setProgress(0);
    const res = await checkForUpdate();
    setResult(res);
    setChecking(false);
  };

  const doInstall = () => {
    const info = result?.info;
    if (!info || installing) return;
    setInstalling(true);
    setProgress(0);
    setEvent({ type: 'downloading', percent: 0, message: '正在连接更新源…' });
    cleanupRef.current = downloadAndInstall(info, (ev) => {
      setEvent(ev);
      if (typeof ev.percent === 'number') setProgress(Math.max(0, Math.min(100, ev.percent)));
      if (ev.type === 'error' || ev.type === 'done') setInstalling(false);
    });
  };

  const isWeb = platform === 'web';
  const hasUpdate = Boolean(result?.ok && result.hasUpdate && result.info);
  const isLatest = Boolean(result?.ok && !result.hasUpdate);

  const statusText = (() => {
    if (!event) return '';
    switch (event.type) {
      case 'downloading':
        return event.message || `正在下载更新包 ${Math.round(progress)}%`;
      case 'verifying':
        return event.message || '正在校验安装包完整性…';
      case 'installing':
        return event.message || '安装包已启动，请按系统提示完成安装';
      case 'done':
        return event.message || '更新完成';
      case 'error':
        return event.message || '更新失败，请稍后重试';
      default:
        return event.message || '';
    }
  })();

  return (
    <div className="update-card">
      <div className="update-top">
        <div className="update-platform">
          <span className="update-platform-icon"><PlatformIcon size={22} /></span>
          <div>
            <small>当前设备</small>
            <strong>{platformLabel(platform)}</strong>
          </div>
        </div>
        <div className="update-version">
          <small>当前版本</small>
          <strong>v{APP_VERSION}</strong>
        </div>
      </div>

      <div className="update-actions">
        <button type="button" className="btn btn-primary" onClick={doCheck} disabled={checking || installing} data-testid="check-update">
          <RefreshCw size={17} className={checking ? 'spin' : ''} /> {checking ? '正在检查…' : '检查更新'}
        </button>
        {isWeb && hasUpdate && (
          <button type="button" className="btn btn-accent" onClick={() => window.location.reload()}>
            <RefreshCw size={17} /> 立即刷新更新
          </button>
        )}
        {!isWeb && hasUpdate && (
          <button type="button" className="btn btn-accent" onClick={doInstall} disabled={installing} data-testid="install-update">
            <Download size={17} /> {installing ? '正在更新…' : '一键下载并安装'}
          </button>
        )}
      </div>

      {isLatest && (
        <div className="update-msg ok">
          <CheckCircle2 size={18} />
          <div>
            <strong>当前已是最新版本</strong>
            <span>版本号 v{result?.currentVersion}，无需更新。</span>
          </div>
        </div>
      )}

      {result && !result.ok && (
        <div className="update-msg warn">
          <AlertCircle size={18} />
          <div>
            <strong>暂时无法检查更新</strong>
            <span>{result.error || '更新源不可用'}{isWeb ? '。网页版部署后会生成更新清单，刷新页面即可获取最新内容。' : '。请确认网络连接，或稍后再试。'}</span>
          </div>
        </div>
      )}

      {hasUpdate && result?.info && (
        <div className="update-available">
          <div className="update-available-head">
            <div>
              <span className="eyebrow">发现新版本</span>
              <h3>v{result.info.version}</h3>
            </div>
            {result.info.size ? <span className="update-size">{formatBytes(result.info.size)}</span> : null}
          </div>
          {result.info.notes && <p>{result.info.notes}</p>}
          <div className="update-available-meta">
            {result.info.releaseDate && <span>发布时间：{formatDateTime(new Date(result.info.releaseDate).getTime())}</span>}
            {!isWeb && <span><ShieldCheck size={14} /> 下载后校验 SHA-256</span>}
          </div>
          {isWeb ? (
            <p className="update-hint">网页版刷新后会自动加载最新页面资源，学习记录不受影响。</p>
          ) : (
            <p className="update-hint">
              {platform === 'windows'
                ? '更新包下载并校验通过后会自动启动安装程序，应用随后退出，重新打开即为新版本。'
                : '更新包下载并校验通过后会拉起系统安装界面；首次更新需要允许「安装未知来源应用」。'}
            </p>
          )}
        </div>
      )}

      {(installing || event) && (
        <div className={`update-progress-box ${event?.type === 'error' ? 'is-error' : ''}`}>
          <div className="update-progress-head">
            <span>{statusText}</span>
            {event?.type === 'downloading' && <strong>{Math.round(progress)}%</strong>}
          </div>
          {event?.type === 'downloading' && (
            <div className="bar bar-lg"><i style={{ width: `${progress}%` }} /></div>
          )}
          {event?.type === 'verifying' && (
            <div className="bar bar-lg bar-indeterminate"><i style={{ width: '45%' }} /></div>
          )}
          {event?.type === 'installing' && (
            <div className="update-installing">
              <span className="spinner-dot" /> 正在等待系统安装完成…
            </div>
          )}
          {event?.type === 'done' && (
            <div className="update-done">
              <CheckCircle2 size={17} /> {event.message || '更新完成'}
            </div>
          )}
        </div>
      )}

      <div className="update-foot">
        <ShieldCheck size={15} />
        <span>更新包通过 HTTPS 分发并进行 SHA-256 校验；网页版刷新即更新，桌面端与安卓端在应用内一键更新。</span>
      </div>
    </div>
  );
}
