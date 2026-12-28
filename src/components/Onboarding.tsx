import { useState } from 'react';
import { ArrowRight, Briefcase, Blocks, Check, GraduationCap, MonitorSmartphone, PlayCircle, Rocket, ShieldCheck, Sprout } from 'lucide-react';
import { allCourses, gradesForStage, stages } from '../content';
import { useStore } from '../store';
import { Logo } from './Logo';

const STAGE_ICONS: Record<string, typeof Sprout> = {
  primary: Sprout,
  junior: Blocks,
  senior: Rocket,
  university: GraduationCap,
  skills: Briefcase,
};

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { state, completeOnboarding } = useStore();
  const [stageId, setStageId] = useState(state.stageId || 'junior');
  const [gradeId, setGradeId] = useState(state.gradeId || 'j1');
  const [nickname, setNickname] = useState(state.nickname === '同学' ? '' : state.nickname);

  const grades = gradesForStage(stageId);
  const stage = stages.find((s) => s.id === stageId);

  const chooseStage = (id: string) => {
    setStageId(id);
    const list = gradesForStage(id);
    const withCourses = list.find((g) => g.count > 0) ?? list[0];
    setGradeId(withCourses?.id ?? '');
  };

  const start = () => {
    if (!gradeId) return;
    completeOnboarding(stageId, gradeId, nickname);
    onDone();
  };

  return (
    <div className="onboarding">
      <section className="onboarding-hero">
        <div className="onboarding-hero-inner">
          <Logo light size={46} />
          <span className="onboarding-kicker">一站式学习中心</span>
          <h1>
            把想学的，
            <br />
            一次找齐。
          </h1>
          <p className="onboarding-lead">
            小学、初中、高中、大学到职场技能，选好年级和科目，打开就能学。课程在应用内直接播放，不跳转、不折腾。
          </p>
          <ul className="onboarding-points">
            <li>
              <span><PlayCircle size={19} /></span>
              <div>
                <strong>站内播放，不跳转外站</strong>
                <small>示例微课与开放教材随应用打包，国内网络直接流畅使用</small>
              </div>
            </li>
            <li>
              <span><MonitorSmartphone size={19} /></span>
              <div>
                <strong>网页、Windows、安卓三端同源</strong>
                <small>同一套界面与学习记录，桌面端和安卓端支持应用内更新</small>
              </div>
            </li>
            <li>
              <span><ShieldCheck size={19} /></span>
              <div>
                <strong>内容源可插拔，合规接入</strong>
                <small>内置学汇自制示例课、OpenStax 开放教材与 MIT OpenCourseWare；其他平台按适配器接入</small>
              </div>
            </li>
          </ul>
          <div className="onboarding-stats">
            <div><strong>{allCourses.length}</strong><span>门课程</span></div>
            <div><strong>{allCourses.reduce((n, c) => n + c.lessons.length, 0)}</strong><span>节课时</span></div>
            <div><strong>{stages.length}</strong><span>大学习阶段</span></div>
          </div>
        </div>
        <div className="onboarding-orbit orbit-a" />
        <div className="onboarding-orbit orbit-b" />
      </section>

      <section className="onboarding-panel">
        <div className="onboarding-form">
          <span className="eyebrow">第 1 步 / 共 2 步</span>
          <h2>先告诉我，你在学什么阶段？</h2>
          <p className="muted">阶段决定首页推荐和可选科目，之后随时可以在右上角切换。</p>

          <div className="onboarding-stages">
            {stages.map((s) => {
              const Icon = STAGE_ICONS[s.id] ?? Sprout;
              const active = stageId === s.id;
              return (
                <button key={s.id} type="button" className={`onboarding-stage ${active ? 'is-active' : ''}`} onClick={() => chooseStage(s.id)}>
                  <span className="onboarding-stage-icon"><Icon size={21} /></span>
                  <span className="onboarding-stage-text">
                    <strong>{s.name}</strong>
                    <small>{s.tagline}</small>
                  </span>
                  {active && <Check size={17} strokeWidth={3} />}
                </button>
              );
            })}
          </div>

          <div className="onboarding-grade-head">
            <strong>{stage?.name} · 选择年级</strong>
            <span>带数字的年级已有课程</span>
          </div>
          <div className="onboarding-grades">
            {grades.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`onboarding-grade ${gradeId === g.id ? 'is-active' : ''} ${g.count === 0 ? 'is-empty' : ''}`}
                onClick={() => setGradeId(g.id)}
              >
                <span>{g.name}</span>
                <small>{g.count > 0 ? `${g.count} 门课` : '待补充'}</small>
              </button>
            ))}
          </div>
          {grades.find((g) => g.id === gradeId)?.count === 0 && (
            <p className="onboarding-hint">这个年级的课程还在补充中。你仍然可以进入，首页会先推荐本学段其他年级的课程，课程中心可按学段筛选。</p>
          )}

          <label className="onboarding-nickname">
            <span>怎么称呼你？（可选）</span>
            <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={12} placeholder="例如：小林" />
          </label>

          <button type="button" className="btn btn-primary btn-lg onboarding-submit" onClick={start} disabled={!gradeId}>
            进入学汇 <ArrowRight size={18} />
          </button>
          <p className="onboarding-privacy">学习记录只保存在这台设备上，支持在「设置」中导出或导入备份。</p>
        </div>
      </section>
    </div>
  );
}
