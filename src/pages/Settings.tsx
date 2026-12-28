import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Database, Download, FileJson, GraduationCap, Info, Settings2, ShieldCheck, Trash2, Upload, UserRound } from 'lucide-react';
import { findStageOfGrade, getGradeName, getStage, providers } from '../content';
import { useStore } from '../store';
import type { Route } from '../types';
import { APP_VERSION, platformLabel, detectPlatform } from '../lib/update';
import { GradePickerModal } from '../components/GradePickerModal';
import { UpdateCard } from '../components/UpdateCard';

export function SettingsPage({ navigate }: { navigate: (route: Route) => void }) {
  const { state, setNickname, setStageGrade, updateSettings, exportData, importData, resetAll } = useStore();
  const [name, setName] = useState(state.nickname);
  const [nameSaved, setNameSaved] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dataMsg, setDataMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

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
          <p>个人偏好、学习数据与应用更新都在这里管理。学习记录保存在本机，不会上传到服务器。</p>
        </div>
        <div className="page-head-badge">
          <Settings2 size={16} />
          <span>{platformLabel(platform)} · v{APP_VERSION}</span>
        </div>
      </header>

      <div className="settings-grid">
        <div className="settings-col">
          <section className="panel settings-panel">
            <div className="settings-panel-head">
              <span className="settings-icon"><UserRound size={19} /></span>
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
              <p>关于「国内镜像」：示例视频与 OpenStax 开放教材正文全部随应用打包，运行时只加载应用内资源，不请求境外站点，所以不存在跨境卡顿。其他境外平台内容只有在获得授权并提供境内可用的分发方式后才接入，不做整站镜像。</p>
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
              <div><dt>数据存储</dt><dd>本机存储，无账号、无云端同步</dd></div>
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
