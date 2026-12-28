import { useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Database, Download, FileJson, GraduationCap, Info, Settings2, ShieldCheck, Trash2, Upload, UserRound } from 'lucide-react';
import { findStageOfGrade, getGradeName, getStage, providers } from '../content';
import { useStore } from '../store';
import type { Route } from '../types';
import { APP_VERSION, platformLabel, detectPlatform } from '../lib/update';
import { GradePickerModal } from '../components/GradePickerModal';
import { UpdateCard } from '../components/UpdateCard';

export function SettingsPage({ navigate }: { navigate: (route: Route) => void }) {
  const {
    state,
    setNickname,
    setStageGrade,
    updateSettings,
    exportData,
    importData,
    resetAll,
    account,
    accounts,
    syncAdapters,
    registerAccount,
    loginAccount,
    logoutAccount,
  } = useStore();
  const [name, setName] = useState(state.nickname);
  const [nameSaved, setNameSaved] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dataMsg, setDataMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [regNickname, setRegNickname] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [showAccounts, setShowAccounts] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const submitAuth = async (e: FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthMsg(null);
    const res = authMode === 'login'
      ? await loginAccount(username, password)
      : await registerAccount(username, password, regNickname);
    setAuthBusy(false);
    if (res.ok) {
      setAuthMsg({
        ok: true,
        text: authMode === 'login'
          ? `已登录 ${res.account.nickname}，学习数据已切换`
          : `账号 @${res.account.username} 已创建并登录`,
      });
      setUsername('');
      setPassword('');
      setRegNickname('');
      setName(res.account.nickname);
      setShowAccounts(false);
    } else {
      setAuthMsg({ ok: false, text: res.error });
    }
  };

  const stage = getStage(state.stageId) ?? findStageOfGrade(state.gradeId);
  const gradeName = getGradeName(state.gradeId);
  const platform = detectPlatform();

  const saveName = () => {
    setNickname(name);
    setNameSaved(true);
    window.setTimeout(() => setNameSaved(false), 1800);
  };

  const doExport = () => {
    const blob = new Blob([exportData()], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    a.href = url;
    a.download = `xuehui-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDataMsg({ ok: true, text: '备份文件已导出，请妥善保存。' });
  };

  const onImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const res = importData(text);
      setDataMsg({ ok: res.ok, text: res.ok ? '学习记录已导入并生效。' : res.error || '导入失败' });
      if (res.ok) setName(state.nickname);
    } catch {
      setDataMsg({ ok: false, text: '读取文件失败，请重试。' });
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="settings-page">
      <header className="page-head">
        <div>
          <span className="eyebrow">设置与更新</span>
          <h1>把这台设备调成顺手的样子</h1>
          <p>账号、同步、个人偏好、学习数据与应用更新都在这里管理。当前数据保存在本机，不会上传到服务器。</p>
        </div>
        <div className="page-head-badge">
          <Settings2 size={16} />
          <span>{platformLabel(platform)} · v{APP_VERSION}</span>
        </div>
      </header>

      <div className="settings-grid">
        <div className="settings-col">
          <section className="panel settings-panel" id="account-panel">
            <div className="settings-panel-head">
              <span className="settings-icon"><UserRound size={19} /></span>
              <div>
                <h2>账号与同步</h2>
                <p>本机多账号隔离；跨设备云同步待托管服务开通后启用。</p>
              </div>
            </div>
            {account ? (
              <div className="account-card">
                <span className="account-avatar">{account.nickname.slice(0, 1)}</span>
                <div className="account-info">
                  <strong>{account.nickname}</strong>
                  <span>@{account.username} · 本机账号</span>
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => { logoutAccount(); setAuthMode('login'); setAuthMsg(null); }}>退出登录</button>
              </div>
            ) : (
              <div className="auth-box">
                <div className="segmented auth-tabs">
                  <button type="button" className={authMode === 'login' ? 'is-active' : ''} onClick={() => { setAuthMode('login'); setAuthMsg(null); }}>登录</button>
                  <button type="button" className={authMode === 'register' ? 'is-active' : ''} onClick={() => { setAuthMode('register'); setAuthMsg(null); }}>注册</button>
                </div>
                <form className="auth-form" onSubmit={submitAuth}>
                  <label>账号<input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="2–20 位字母、数字或汉字" autoComplete="username" maxLength={20} /></label>
                  {authMode === 'register' && (
                    <label>昵称<input value={regNickname} onChange={(e) => setRegNickname(e.target.value)} placeholder="默认与账号相同" maxLength={20} /></label>
                  )}
                  <label>密码<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="6–32 个字符" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} maxLength={32} /></label>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={authBusy || !username.trim() || password.length < 6}>
                    {authBusy ? '处理中…' : authMode === 'login' ? '登录' : '注册并登录'}
                  </button>
                </form>
                <p className="auth-hint">不登录也能使用：访客数据保存在本机；登录后可在本机建立多个独立账号，进度与笔记互不覆盖。</p>
                {accounts.length > 0 && (
                  <div className="account-list">
                    <button type="button" className="link-btn" onClick={() => setShowAccounts((v) => !v)}>
                      本机已有 {accounts.length} 个账号 {showAccounts ? '（收起）' : '（查看）'}
                    </button>
                    {showAccounts && (
                      <ul>
                        {accounts.map((a) => <li key={a.id}>@{a.username} · {a.nickname}</li>)}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
            {authMsg && (
              <div className={`inline-msg ${authMsg.ok ? 'ok' : 'bad'}`}>
                {authMsg.ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />} {authMsg.text}
              </div>
            )}
            <div className="sync-status">
              <div className="sync-status-head"><ShieldCheck size={16} /><strong>同步适配器</strong></div>
              <ul className="sync-list">
                {syncAdapters.map((ad) => (
                  <li key={ad.id}>
                    <span className={`provider-dot ${ad.available ? 'on' : ''}`} />
                    <div>
                      <strong>{ad.label} <em>{ad.available ? '已启用' : '待开通'}</em></strong>
                      <p>{ad.summary}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="panel settings-panel">
            <div className="settings-panel-head">
              <span className="settings-icon"><GraduationCap size={19} /></span>
              <div>
                <h2>个人资料</h2>
                <p>昵称和当前年级会显示在首页与导航栏。</p>
              </div>
            </div>
            <div className="field-row">
              <label htmlFor="nickname">昵称</label>
              <div className="field-inline">
                <input id="nickname" value={name} maxLength={12} onChange={(e) => { setName(e.target.value); setNameSaved(false); }} placeholder="怎么称呼你" />
                <button type="button" className="btn btn-primary btn-sm" onClick={saveName} disabled={!name.trim() || name.trim() === state.nickname}>
                  {nameSaved ? <><CheckCircle2 size={15} /> 已保存</> : '保存'}
                </button>
              </div>
            </div>
            <div className="field-row">
              <label>当前学段</label>
              <div className="field-inline">
                <div className="field-static">
                  <GraduationCap size={17} />
                  <span>{stage?.name} · {gradeName}</span>
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setPickerOpen(true)}>切换年级</button>
              </div>
            </div>
          </section>

          <section className="panel settings-panel">
            <div className="settings-panel-head">
              <span className="settings-icon"><Settings2 size={19} /></span>
              <div>
                <h2>学习偏好</h2>
                <p>这些设置会作为每次打开播放器的默认值。</p>
              </div>
            </div>
            <div className="field-row field-row-toggle">
              <div>
                <label htmlFor="autoplay">自动播放下一讲</label>
                <p className="field-desc">一讲结束后停留 2 秒，自动进入下一讲；最后一讲不会自动跳转。</p>
              </div>
              <button
                id="autoplay"
                type="button"
                role="switch"
                aria-checked={state.settings.autoplayNext}
                className={`switch ${state.settings.autoplayNext ? 'is-on' : ''}`}
                onClick={() => updateSettings({ autoplayNext: !state.settings.autoplayNext })}
              >
                <span />
              </button>
            </div>
            <div className="field-row">
              <label>默认播放倍速</label>
              <div className="segmented">
                {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={state.settings.defaultRate === r ? 'is-active' : ''}
                    onClick={() => updateSettings({ defaultRate: r })}
                  >
                    {r}x
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="panel settings-panel">
            <div className="settings-panel-head">
              <span className="settings-icon"><Database size={19} /></span>
              <div>
                <h2>学习数据</h2>
                <p>进度、笔记、收藏和练习记录都保存在这台设备上。换设备或重装前请先导出备份。</p>
              </div>
            </div>
            <div className="data-actions">
              <button type="button" className="btn btn-outline" onClick={doExport}>
                <Download size={16} /> 导出备份（JSON）
              </button>
              <button type="button" className="btn btn-outline" onClick={() => fileRef.current?.click()}>
                <Upload size={16} /> 导入备份
              </button>
              <input ref={fileRef} type="file" accept="application/json,.json" className="visually-hidden" onChange={(e) => onImportFile(e.target.files?.[0])} />
            </div>
            {dataMsg && (
              <div className={`inline-msg ${dataMsg.ok ? 'ok' : 'bad'}`}>
                {dataMsg.ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />} {dataMsg.text}
              </div>
            )}
            <div className="danger-zone">
              <div>
                <strong>重置全部学习数据</strong>
                <p>会清空昵称、年级、进度、笔记、收藏和练习记录，且无法恢复。</p>
              </div>
              {!confirmReset ? (
                <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => setConfirmReset(true)}>
                  <Trash2 size={15} /> 重置
                </button>
              ) : (
                <div className="confirm-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmReset(false)}>取消</button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => {
                      resetAll();
                      setConfirmReset(false);
                    }}
                  >
                    确认清空
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>

        <div className="settings-col">
          <section className="panel settings-panel">
            <div className="settings-panel-head">
              <span className="settings-icon"><ShieldCheck size={19} /></span>
              <div>
                <h2>应用更新</h2>
                <p>检查新版本、查看更新说明，并在应用内完成下载与安装。</p>
              </div>
            </div>
            <UpdateCard />
          </section>

          <section className="panel settings-panel">
            <div className="settings-panel-head">
              <span className="settings-icon"><FileJson size={19} /></span>
              <div>
                <h2>内容源</h2>
                <p>课程通过适配器接入，当前启用情况如下。</p>
              </div>
            </div>
            <ul className="provider-list">
              {providers.map((p) => (
                <li key={p.id}>
                  <span className={`provider-dot ${p.enabled ? 'on' : ''}`} />
                  <div>
                    <strong>{p.label} <em>{p.enabled ? '已启用' : '未启用'}</em></strong>
                    <p>{p.description}</p>
                  </div>
                </li>
              ))}
              <li>
                <span className="provider-dot" />
                <div>
                  <strong>官方接口 / 授权课程 <em>待接入</em></strong>
                  <p>拿到平台开放接口文档或授权凭证后，实现 ContentProvider 并在注册表中启用即可；未授权内容不抓取、不镜像。</p>
                </div>
              </li>
            </ul>
            <div className="provider-note">
              <ShieldCheck size={16} />
              <p>关于「国内镜像」：示例视频、OpenStax 开放教材与 MIT OpenCourseWare 正文全部随应用打包，运行时只加载应用内资源，不请求境外站点，所以不存在跨境卡顿。其他境外平台内容只有在获得授权并提供境内可用的分发方式后才接入，不做整站镜像。</p>
            </div>
          </section>

          <section className="panel settings-panel">
            <div className="settings-panel-head">
              <span className="settings-icon"><Info size={19} /></span>
              <div>
                <h2>关于学汇</h2>
                <p>把想学的，一次找齐。</p>
              </div>
            </div>
            <dl className="about-list">
              <div><dt>当前版本</dt><dd>v{APP_VERSION}</dd></div>
              <div><dt>运行平台</dt><dd>{platformLabel(platform)}</dd></div>
              <div><dt>覆盖学段</dt><dd>小学、初中、高中、大学、成人技能</dd></div>
              <div><dt>数据存储</dt><dd>本机存储（按账号隔离），云同步待开通</dd></div>
              <div><dt>开源协议</dt><dd>MIT（代码）；学汇自制内容与开放教材整理 CC BY-NC-SA 4.0，第三方开放内容保留原许可</dd></div>
            </dl>
            <button type="button" className="link-btn" onClick={() => navigate({ name: 'home' })}>
              返回首页
            </button>
          </section>
        </div>
      </div>

      <GradePickerModal
        open={pickerOpen}
        state={state}
        onClose={() => setPickerOpen(false)}
        onConfirm={(stageId, gradeId) => setStageGrade(stageId, gradeId)}
      />
    </div>
  );
}
