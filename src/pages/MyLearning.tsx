import { useMemo, useState } from 'react';
import { ArrowRight, BarChart3, BookOpenCheck, CheckCircle2, Clock3, Flame, Play, Sparkles } from 'lucide-react';
import { allCourses } from '../content';
import { useStore } from '../store';
import type { Route } from '../types';
import { formatDuration, formatMinutes } from '../lib/format';
import { calcStreak, countCompletedLessons, getCourseProgress, totalStudySeconds } from '../lib/progress';
import { Cover } from '../components/Cover';

interface Props {
  navigate: (route: Route) => void;
}

type FilterKey = 'all' | 'learning' | 'done';

export function MyLearningPage({ navigate }: Props) {
  const { state } = useStore();
  const [filter, setFilter] = useState<FilterKey>('all');

  const items = useMemo(() => {
    return allCourses
      .map((course) => ({ course, prog: getCourseProgress(state, course) }))
      .filter((x) => x.prog.started)
      .sort((a, b) => b.prog.lastUpdatedAt - a.prog.lastUpdatedAt);
  }, [state]);

  const visible = items.filter((x) => (filter === 'all' ? true : filter === 'done' ? x.prog.completed : !x.prog.completed));
  const totalSeconds = totalStudySeconds(state.activity);
  const completedLessons = countCompletedLessons(state);
  const streak = calcStreak(state.activity);
  const doneCourses = items.filter((x) => x.prog.completed).length;

  return (
    <div className="learning-page">
      <header className="page-head">
        <div>
          <span className="eyebrow">我的学习</span>
          <h1>每一步都算数</h1>
          <p>这里汇总你在当前设备上的学习进度。换设备前，可以在「设置」里导出备份再导入。</p>
        </div>
        <button type="button" className="btn btn-outline" onClick={() => navigate({ name: 'report' })}>
          <BarChart3 size={17} /> 查看学习报告
        </button>
      </header>

      <section className="learning-stats">
        <div className="stat-card stat-card-lg">
          <span className="stat-icon teal"><Clock3 size={20} /></span>
          <div><small>累计学习时长</small><strong>{formatMinutes(totalSeconds)}</strong></div>
        </div>
        <div className="stat-card stat-card-lg">
          <span className="stat-icon amber"><CheckCircle2 size={20} /></span>
          <div><small>完成课时</small><strong>{completedLessons} 节</strong></div>
        </div>
        <div className="stat-card stat-card-lg">
          <span className="stat-icon navy"><BookOpenCheck size={20} /></span>
          <div><small>在学 / 学完课程</small><strong>{items.length - doneCourses} / {doneCourses} 门</strong></div>
        </div>
        <div className="stat-card stat-card-lg">
          <span className="stat-icon coral"><Flame size={20} /></span>
          <div><small>连续学习</small><strong>{streak} 天</strong></div>
        </div>
      </section>

      <div className="learning-tabs">
        {([
          ['all', `全部 (${items.length})`],
          ['learning', `在学 (${items.length - doneCourses})`],
          ['done', `已学完 (${doneCourses})`],
        ] as [FilterKey, string][]).map(([k, label]) => (
          <button key={k} type="button" className={`chip ${filter === k ? 'is-active' : ''}`} onClick={() => setFilter(k)}>
            {label}
          </button>
        ))}
      </div>

      {visible.length > 0 ? (
        <div className="learning-list">
          {visible.map(({ course, prog }) => (
            <article key={course.id} className="learning-card">
              <div className="learning-cover" onClick={() => navigate({ name: 'course', id: course.id })} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && navigate({ name: 'course', id: course.id })}>
                <Cover course={course} variant="card" />
                {prog.completed && <span className="learning-done"><CheckCircle2 size={15} /> 已学完</span>}
              </div>
              <div className="learning-body">
                <div className="learning-tags">
                  <span className="tag tag-grade">{course.stageName} · {course.gradeName}</span>
                  <span className="tag tag-subject">{course.subjectName}</span>
                </div>
                <h3 onClick={() => navigate({ name: 'course', id: course.id })}>{course.title}</h3>
                <p className="learning-next">
                  {prog.completed ? '全部课时已完成，可以随时回来复习。' : <>下一讲：<strong>{prog.nextLesson.title}</strong> · {formatDuration(prog.nextLesson.duration)}</>}
                </p>
                <div className="learning-progress">
                  <div className="bar bar-lg"><i style={{ width: `${prog.percent}%` }} /></div>
                  <span>{prog.percent}%</span>
                </div>
                <div className="learning-meta">
                  <span>已完成 {prog.completedLessons}/{prog.totalLessons} 课时</span>
                  <span>上次学习 {new Date(prog.lastUpdatedAt).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}</span>
                </div>
              </div>
              <div className="learning-action">
                <button type="button" className="btn btn-primary" onClick={() => navigate({ name: 'player', courseId: course.id, lessonId: prog.nextLesson.id })}>
                  <Play size={16} fill="currentColor" /> {prog.completed ? '复习' : '继续学习'}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <span className="empty-icon"><Sparkles size={30} /></span>
          <h3>{filter === 'all' ? '还没有开始学习' : filter === 'done' ? '还没有学完的课程' : '没有正在学的课程'}</h3>
          <p>挑一门感兴趣的课，看几分钟或读一节教材就会自动记录进度。视频微课每节 10 到 30 秒，开放教材按节精读，随时可以开始。</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate({ name: 'courses', stageId: state.stageId })}>
            去课程中心逛逛 <ArrowRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
