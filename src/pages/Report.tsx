import { useMemo } from 'react';
import { Award, BarChart3, BookOpenCheck, CheckCircle2, Clock3, Flame, Lightbulb, Target, TrendingUp } from 'lucide-react';
import { allCourses } from '../content';
import { useStore } from '../store';
import type { Route } from '../types';
import { formatMinutes } from '../lib/format';
import { calcStreak, countCompletedLessons, getCourseProgress, lastNDays, subjectBreakdown, totalStudySeconds } from '../lib/progress';

export function ReportPage({ navigate }: { navigate: (route: Route) => void }) {
  const { state } = useStore();
  const week = lastNDays(state.activity, 7);
  const weekSeconds = week.reduce((s, d) => s + d.seconds, 0);
  const maxDay = Math.max(1, ...week.map((d) => d.seconds));
  const totalSeconds = totalStudySeconds(state.activity);
  const streak = calcStreak(state.activity);
  const completedLessons = countCompletedLessons(state);
  const doneCourses = allCourses.filter((c) => getCourseProgress(state, c).completed).length;
  const subjects = useMemo(() => subjectBreakdown(state, allCourses), [state]);
  const exerciseCount = Object.keys(state.exercise).length;
  const activeDays = week.filter((d) => d.seconds > 0).length;

  const achievements = [
    { key: 'first', title: '迈出第一步', desc: '完成第一次学习', icon: BookOpenCheck, unlocked: totalSeconds > 0 },
    { key: 'hour', title: '专注一小时', desc: '累计学习满 60 分钟', icon: Clock3, unlocked: totalSeconds >= 3600 },
    { key: 'streak3', title: '三日坚持', desc: '连续学习 3 天', icon: Flame, unlocked: streak >= 3 },
    { key: 'course', title: '首门结课', desc: '完整学完一门课程', icon: Award, unlocked: doneCourses >= 1 },
    { key: 'practice', title: '练习达人', desc: '完成 3 次随堂练习', icon: Target, unlocked: exerciseCount >= 3 },
    { key: 'ten', title: '十小时定律', desc: '累计学习满 10 小时', icon: TrendingUp, unlocked: totalSeconds >= 36000 },
  ];
  const unlocked = achievements.filter((a) => a.unlocked).length;

  let advice = '挑一门当前年级的推荐课，先完整看完一讲，再完成随堂练习。';
  if (weekSeconds === 0) advice = '这周还没有学习记录。今天先花 10 分钟看一讲微课，把节奏启动起来。';
  else if (streak >= 3) advice = `已经连续学习 ${streak} 天，节奏很好。保持每天一小节，比周末突击更有效。`;
  else if (activeDays <= 2) advice = '本周学习集中在少数几天。试着把学习分散到 3 天以上，记忆会更牢。';
  else if (completedLessons > 0 && exerciseCount === 0) advice = '已经开始看课了，下一步别忘了做随堂练习，用输出检验自己是否真的学会。';

  return (
    <div className="report-page">
      <header className="page-head">
        <div>
          <span className="eyebrow">学习报告</span>
          <h1>看看这周的学习节奏</h1>
          <p>数据来自当前设备上的学习记录，只统计实际播放视频的时长。</p>
        </div>
        <div className="page-head-badge">
          <BarChart3 size={16} />
          <span>最近 7 天</span>
        </div>
      </header>

      <section className="report-summary">
        <div className="report-stat report-stat-main">
          <span className="eyebrow">本周学习时长</span>
          <strong>{formatMinutes(weekSeconds)}</strong>
          <small>日均 {formatMinutes(weekSeconds / 7)} · 本周活跃 {activeDays} 天</small>
        </div>
        <div className="report-stat">
          <span className="stat-icon teal"><CheckCircle2 size={19} /></span>
          <div><small>累计完成课时</small><strong>{completedLessons} 节</strong></div>
        </div>
        <div className="report-stat">
          <span className="stat-icon coral"><Flame size={19} /></span>
          <div><small>连续学习</small><strong>{streak} 天</strong></div>
        </div>
        <div className="report-stat">
          <span className="stat-icon amber"><Award size={19} /></span>
          <div><small>已解锁成就</small><strong>{unlocked} / {achievements.length}</strong></div>
        </div>
      </section>

      <div className="report-grid">
        <section className="panel chart-panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">每日学习时长</span>
              <h2>最近 7 天</h2>
            </div>
            <span className="panel-note">单位：分钟</span>
          </div>
          <div className="week-chart">
            {week.map((d) => {
              const pct = Math.round((d.seconds / maxDay) * 100);
              const mins = d.seconds / 60;
              return (
                <div key={d.key} className={`week-col ${d.isToday ? 'is-today' : ''}`} title={`${d.key}：${formatMinutes(d.seconds)}`}>
                  <span className="week-val">{d.seconds > 0 ? (mins < 1 ? '<1' : Math.round(mins)) : ''}</span>
                  <div className="week-track">
                    <div className="week-bar" style={{ height: `${Math.max(pct, d.seconds > 0 ? 6 : 0)}%` }} />
                  </div>
                  <span className="week-label">{d.label}</span>
                </div>
              );
            })}
          </div>
          <div className="chart-foot">
            <span><Clock3 size={15} /> 累计学习 {formatMinutes(totalSeconds)}</span>
            <span>每天 10 分钟，一周就是 70 分钟</span>
          </div>
        </section>

        <section className="panel advice-panel">
          <div className="advice-icon"><Lightbulb size={22} /></div>
          <span className="eyebrow">本周建议</span>
          <h2>下一步怎么学更稳？</h2>
          <p>{advice}</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate({ name: 'courses', stageId: state.stageId })}>
            去挑一门课
          </button>
          <div className="advice-mini">
            <div><small>随堂练习</small><strong>{exerciseCount} 次</strong></div>
            <div><small>学完课程</small><strong>{doneCourses} 门</strong></div>
          </div>
        </section>
      </div>

      <div className="report-grid report-grid-even">
        <section className="panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">科目分布</span>
              <h2>时间花在了哪里</h2>
            </div>
          </div>
          {subjects.length > 0 ? (
            <div className="subject-bars">
              {subjects.map((s) => (
                <div key={s.subjectId} className="subject-bar-row">
                  <span className="subject-bar-name">{s.name}</span>
                  <div className="bar bar-lg"><i style={{ width: `${s.percent}%`, background: s.color }} /></div>
                  <span className="subject-bar-val">{formatMinutes(s.seconds)} · {s.percent}%</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mini-empty">
              <p>还没有学习时长数据。看完一讲微课，这里就会显示科目分布。</p>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate({ name: 'home' })}>回首页选课</button>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">学习成就</span>
              <h2>已解锁 {unlocked} / {achievements.length}</h2>
            </div>
          </div>
          <div className="achievement-grid">
            {achievements.map((a) => {
              const Icon = a.icon;
              return (
                <div key={a.key} className={`achievement ${a.unlocked ? 'is-unlocked' : ''}`}>
                  <span className="achievement-icon"><Icon size={19} /></span>
                  <div>
                    <strong>{a.title}</strong>
                    <small>{a.desc}</small>
                  </div>
                  {a.unlocked && <CheckCircle2 size={16} className="achievement-check" />}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
