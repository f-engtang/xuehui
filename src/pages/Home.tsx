import { useMemo, useState } from 'react';
import { ArrowRight, BarChart3, BookOpenCheck, CheckCircle2, ChevronRight, Clock3, Flame, Play, Search, Sparkles } from 'lucide-react';
import { allCourses, findStageOfGrade, getGradeName, getStage, gradesForStage, subjectsForStage } from '../content';
import { useStore } from '../store';
import type { Course, Route } from '../types';
import { formatMinutes, greeting, percent } from '../lib/format';
import { calcStreak, countCompletedLessons, getCourseProgress, lastNDays } from '../lib/progress';
import { Cover } from '../components/Cover';
import { CourseCard } from '../components/CourseCard';

interface Props {
  navigate: (route: Route) => void;
}

export function HomePage({ navigate }: Props) {
  const { state, toggleFavorite } = useStore();
  const [query, setQuery] = useState('');

  const stage = getStage(state.stageId) ?? findStageOfGrade(state.gradeId);
  const gradeName = getGradeName(state.gradeId);

  const gradeCourses = useMemo(() => allCourses.filter((c) => c.gradeId === state.gradeId), [state.gradeId]);
  const stageCourses = useMemo(() => allCourses.filter((c) => c.stageId === state.stageId), [state.stageId]);
  const gradeHasCourses = gradeCourses.length > 0;

  const recommended = useMemo(() => {
    const byFeatured = (list: Course[]) => [...list].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    const picked: Course[] = [];
    const push = (list: Course[]) => {
      for (const c of list) {
        if (picked.length >= 4) break;
        if (!picked.some((p) => p.id === c.id)) picked.push(c);
      }
    };
    // 优先当前年级，其次同学段其他年级，最后才是其他学段的精选课
    push(byFeatured(gradeCourses));
    push(byFeatured(stageCourses));
    push(byFeatured(allCourses));
    return picked;
  }, [gradeCourses, stageCourses]);

  const inProgress = useMemo(() => {
    return allCourses
      .map((c) => ({ course: c, prog: getCourseProgress(state, c) }))
      .filter((x) => x.prog.started && !x.prog.completed)
      .sort((a, b) => b.prog.lastUpdatedAt - a.prog.lastUpdatedAt)
      .slice(0, 2);
  }, [state]);

  const subjectList = useMemo(() => {
    const pool = gradeHasCourses ? gradeCourses : stageCourses;
    return subjectsForStage(state.stageId, gradeHasCourses ? state.gradeId : undefined)
      .map((s) => ({ ...s, count: pool.filter((c) => c.subjectId === s.id).length }))
      .filter((s) => s.count > 0)
      .slice(0, 8);
  }, [gradeHasCourses, gradeCourses, stageCourses, state.stageId, state.gradeId]);

  const week = lastNDays(state.activity, 7);
  const weekSeconds = week.reduce((sum, d) => sum + d.seconds, 0);
  const streak = calcStreak(state.activity);
  const completedLessons = countCompletedLessons(state);
  const heroCourse = recommended[0];

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate({ name: 'courses', q: query.trim() || undefined });
  };

  const openCourse = (id: string) => navigate({ name: 'course', id });

  return (
    <div className="home-page">
      <section className="hero">
        <div className="hero-content">
          <span className="hero-eyebrow">
            <Sparkles size={15} /> {greeting()}，{state.nickname}
          </span>
          <h1>
            今天，想把哪块
            <br />
            知识补上？
          </h1>
          <p className="hero-sub">
            当前学段：{stage?.name} · {gradeName}。{gradeHasCourses ? `已为你挑好 ${recommended.length} 门适合现在学的课。` : '这个年级的课程正在补充，先看看本学段的精选课。'}
          </p>
          <form className="hero-search" onSubmit={submitSearch}>
            <Search size={20} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索课程或知识点" aria-label="搜索课程" />
            <button type="submit" className="btn btn-accent">
              找课 <ArrowRight size={17} />
            </button>
          </form>
          <div className="hero-chips">
            <span>试试：</span>
            {['函数', 'Python', '古诗', 'Excel'].map((word) => (
              <button key={word} type="button" onClick={() => navigate({ name: 'courses', q: word })}>
                {word}
              </button>
            ))}
          </div>
        </div>

        {heroCourse && (
          <div className="hero-feature" onClick={() => openCourse(heroCourse.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && openCourse(heroCourse.id)}>
            <div className="hero-feature-top">
              <span>今日推荐</span>
              <span className="hero-feature-dot" />
            </div>
            <Cover course={heroCourse} variant="hero" />
            <div className="hero-feature-bottom">
              <div>
                <strong>{heroCourse.title}</strong>
                <small>
                  {heroCourse.gradeName} · {heroCourse.lessons.length} 课时 · {formatMinutes(heroCourse.totalDuration)}
                </small>
              </div>
              <span className="hero-play">
                <Play size={20} fill="currentColor" />
              </span>
            </div>
          </div>
        )}
        <div className="hero-blob blob-a" />
        <div className="hero-blob blob-b" />
      </section>

      <section className="home-stats">
        <div className="stat-card">
          <span className="stat-icon teal"><Clock3 size={19} /></span>
          <div><small>本周学习</small><strong>{formatMinutes(weekSeconds)}</strong></div>
        </div>
        <div className="stat-card">
          <span className="stat-icon amber"><CheckCircle2 size={19} /></span>
          <div><small>已完成课时</small><strong>{completedLessons} 节</strong></div>
        </div>
        <div className="stat-card">
          <span className="stat-icon coral"><Flame size={19} /></span>
          <div><small>连续学习</small><strong>{streak} 天</strong></div>
        </div>
        <button type="button" className="stat-card stat-link" onClick={() => navigate({ name: 'report' })}>
          <span className="stat-icon navy"><BarChart3 size={19} /></span>
          <div><small>学习报告</small><strong>查看本周节奏</strong></div>
          <ChevronRight size={18} />
        </button>
      </section>

      {inProgress.length > 0 && (
        <section className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">继续学习</span>
              <h2>接着上次的进度往下学</h2>
            </div>
            <button type="button" className="link-btn" onClick={() => navigate({ name: 'learning' })}>
              全部学习记录 <ArrowRight size={15} />
            </button>
          </div>
          <div className="continue-grid">
            {inProgress.map(({ course, prog }) => (
              <article key={course.id} className="continue-card" onClick={() => navigate({ name: 'player', courseId: course.id, lessonId: prog.nextLesson.id })} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && navigate({ name: 'player', courseId: course.id, lessonId: prog.nextLesson.id })}>
                <Cover course={course} variant="thumb" />
                <div className="continue-body">
                  <span className="continue-tag">{course.gradeName} · {course.subjectName}</span>
                  <h3>{course.title}</h3>
                  <p>下一讲：{prog.nextLesson.title}</p>
                  <div className="continue-progress">
                    <div className="bar"><i style={{ width: `${prog.percent}%` }} /></div>
                    <span>{prog.percent}%</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="continue-play"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate({ name: 'player', courseId: course.id, lessonId: prog.nextLesson.id });
                  }}
                >
                  <Play size={19} fill="currentColor" />
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {subjectList.length > 0 && (
        <section className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">按科目找课</span>
              <h2>{gradeHasCourses ? `${gradeName}可以学这些` : `${stage?.name}阶段热门科目`}</h2>
            </div>
            <button type="button" className="link-btn" onClick={() => navigate({ name: 'courses', stageId: state.stageId, gradeId: gradeHasCourses ? state.gradeId : undefined })}>
              查看全部课程 <ArrowRight size={15} />
            </button>
          </div>
          <div className="subject-grid">
            {subjectList.map((s) => (
              <button
                key={s.id}
                type="button"
                className="subject-tile"
                style={{ ['--subject-color' as string]: s.color }}
                onClick={() => navigate({ name: 'courses', stageId: state.stageId, gradeId: gradeHasCourses ? state.gradeId : undefined, subjectId: s.id })}
              >
                <span className="subject-glyph">{s.glyph}</span>
                <span className="subject-info">
                  <strong>{s.name}</strong>
                  <small>{s.count} 门课</small>
                </span>
                <ChevronRight size={17} />
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <div>
            <span className="eyebrow">为你推荐</span>
            <h2>{gradeHasCourses ? `${gradeName}精选课程` : `${stage?.name}阶段精选课程`}</h2>
          </div>
          <button type="button" className="link-btn" onClick={() => navigate({ name: 'courses', stageId: state.stageId, gradeId: gradeHasCourses ? state.gradeId : undefined })}>
            更多课程 <ArrowRight size={15} />
          </button>
        </div>
        <div className="course-grid">
          {recommended.map((c) => (
            <CourseCard key={c.id} course={c} state={state} onOpen={openCourse} onToggleFavorite={toggleFavorite} />
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <span className="eyebrow">五大阶段</span>
            <h2>从小学到职场，按你的节奏来</h2>
          </div>
        </div>
        <div className="stage-strip">
          {['primary', 'junior', 'senior', 'university', 'skills'].map((id) => {
            const s = getStage(id);
            if (!s) return null;
            const list = allCourses.filter((c) => c.stageId === id);
            return (
              <button key={id} type="button" className="stage-tile" onClick={() => navigate({ name: 'courses', stageId: id })}>
                <span className="stage-tile-count">{list.length} 门</span>
                <strong>{s.name}</strong>
                <small>{s.tagline}</small>
                <span className="stage-tile-grades">{s.grades.slice(0, 4).map((g) => g.name).join(' · ')}{s.grades.length > 4 ? ' …' : ''}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="source-banner">
        <div className="source-banner-icon"><BookOpenCheck size={24} /></div>
        <div>
          <strong>当前内容源：学汇示例课程（20 门自制微课）+ OpenStax 开放教材（84 本）+ MIT OpenCourseWare（162 门）</strong>
          <p>示例视频、开放教材与公开课正文都随应用打包，运行时不再访问境外站点，也不做整站镜像。其他平台课程需取得官方接口或授权后，通过内容适配器接入；未授权内容不抓取、不镜像。</p>
        </div>
        <button type="button" className="btn btn-ghost-light" onClick={() => navigate({ name: 'settings' })}>
          查看内容源说明
        </button>
      </section>
    </div>
  );
}
