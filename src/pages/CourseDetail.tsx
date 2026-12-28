import { ArrowLeft, Award, BookOpen, CheckCircle2, ChevronRight, Clock3, ExternalLink, Heart, Layers, Play, PlayCircle, ShieldCheck } from 'lucide-react';
import { getCourse } from '../content';
import { useStore } from '../store';
import type { Route } from '../types';
import { formatDuration, formatTotalDuration } from '../lib/format';
import { getCourseProgress, progressKey } from '../lib/progress';
import { Cover } from '../components/Cover';

interface Props {
  id: string;
  navigate: (route: Route) => void;
}

export function CourseDetailPage({ id, navigate }: Props) {
  const { state, toggleFavorite } = useStore();
  const course = getCourse(id);

  if (!course) {
    return (
      <div className="empty-state">
        <span className="empty-icon"><BookOpen size={30} /></span>
        <h3>没有找到这门课程</h3>
        <p>课程可能已下架，或链接有误。</p>
        <button type="button" className="btn btn-primary" onClick={() => navigate({ name: 'courses' })}>
          返回课程中心
        </button>
      </div>
    );
  }

  const prog = getCourseProgress(state, course);
  const fav = state.favorites.includes(course.id);
  const startLesson = prog.nextLesson;
  const ctaLabel = prog.completed ? '重新学习' : prog.started ? '继续学习' : '开始学习';
  const isReadingCourse = course.lessons.some((l) => l.mode === 'reading');
  const source = course.source;

  const openPlayer = (lessonId: string) => navigate({ name: 'player', courseId: course.id, lessonId });

  return (
    <div className="detail-page">
      <button type="button" className="back-link" onClick={() => navigate({ name: 'courses', stageId: course.stageId })}>
        <ArrowLeft size={17} /> 返回课程中心
      </button>

      <section className="detail-hero">
        <Cover course={course} variant="hero" className="detail-cover" />
        <div className="detail-info">
          <div className="detail-tags">
            <span className="tag tag-grade">{course.stageName} · {course.gradeName}</span>
            <span className="tag tag-subject">{course.subjectName}</span>
            <span className="tag tag-soft">{course.level}</span>
          </div>
          <h1>{course.title}</h1>
          <p className="detail-subtitle">{course.subtitle}</p>
          <p className="detail-intro">{course.intro}</p>
          <div className="detail-meta">
            <span><Layers size={16} /> {course.lessons.length} 课时</span>
            <span><Clock3 size={16} /> {formatTotalDuration(course.totalDuration)}</span>
            <span><Award size={16} /> {course.providerLabel}</span>
          </div>
          {prog.started && (
            <div className="detail-progress">
              <div className="detail-progress-head">
                <span>{prog.completed ? '已完成全部课时' : `已学 ${prog.percent}% · 已完成 ${prog.completedLessons}/${prog.totalLessons} 课时`}</span>
                <strong>{prog.percent}%</strong>
              </div>
              <div className="bar bar-lg"><i style={{ width: `${prog.percent}%` }} /></div>
            </div>
          )}
          <div className="detail-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={() => openPlayer(startLesson.id)}>
              <Play size={18} fill="currentColor" /> {ctaLabel}
              {prog.started && !prog.completed ? `：${startLesson.title}` : ''}
            </button>
            <button type="button" className={`btn btn-outline btn-lg ${fav ? 'is-fav' : ''}`} onClick={() => toggleFavorite(course.id)}>
              <Heart size={18} fill={fav ? 'currentColor' : 'none'} /> {fav ? '已收藏' : '收藏课程'}
            </button>
          </div>
        </div>
      </section>

      <div className="detail-grid">
        <section className="detail-main">
          <div className="panel">
            <div className="panel-head">
              <div>
                <span className="eyebrow">课程目录</span>
                <h2>{course.lessons.length} 节{isReadingCourse ? '教材精读' : '微课'}，按顺序学完即可</h2>
              </div>
              <span className="panel-note">点击任意一讲开始学习</span>
            </div>
            <ol className="lesson-list">
              {course.lessons.map((lesson, idx) => {
                const p = state.progress[progressKey(course.id, lesson.id)];
                const partial = p && !p.completed && p.seconds > 1 ? Math.min(99, Math.round((p.seconds / (p.duration || lesson.duration)) * 100)) : 0;
                const isNext = prog.nextLesson.id === lesson.id && !prog.completed;
                return (
                  <li key={lesson.id}>
                    <button type="button" className={`lesson-row ${isNext && prog.started ? 'is-next' : ''}`} onClick={() => openPlayer(lesson.id)}>
                      <span className={`lesson-index ${p?.completed ? 'is-done' : ''}`}>
                        {p?.completed ? <CheckCircle2 size={22} /> : String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="lesson-row-body">
                        <span className="lesson-row-top">
                          <strong>{lesson.title}</strong>
                          {isNext && prog.started && <em className="next-badge">下一讲</em>}
                        </span>
                        <span className="lesson-row-summary">{lesson.summary}</span>
                        {partial > 0 && (
                          <span className="lesson-row-progress">
                            <span className="bar"><i style={{ width: `${partial}%` }} /></span>
                            <small>{lesson.mode === 'reading' ? '已读' : '已看'} {partial}%</small>
                          </span>
                        )}
                      </span>
                      <span className="lesson-row-side">
                        <small>{formatDuration(lesson.duration)}</small>
                        <span className="lesson-play">{lesson.mode === 'reading' ? <BookOpen size={22} /> : <PlayCircle size={24} />}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <aside className="detail-side">
          <div className="panel">
            <span className="eyebrow">学习目标</span>
            <h3>学完这门课，你会</h3>
            <ul className="objective-list">
              {course.objectives.map((o) => (
                <li key={o}><CheckCircle2 size={17} /> <span>{o}</span></li>
              ))}
            </ul>
          </div>
          <div className="panel">
            <span className="eyebrow">课程信息</span>
            <dl className="info-list">
              <div><dt>适合年级</dt><dd>{course.stageName} · {course.gradeName}</dd></div>
              <div><dt>科目</dt><dd>{course.subjectName}</dd></div>
              <div><dt>难度</dt><dd>{course.level}</dd></div>
              <div><dt>课时</dt><dd>{course.lessons.length} 节 · {formatTotalDuration(course.totalDuration)}</dd></div>
              <div><dt>内容来源</dt><dd>{course.providerLabel}</dd></div>
              <div><dt>授权说明</dt><dd>{course.license}</dd></div>
            </dl>
            <div className="tag-wrap">
              {course.tags.map((t) => <span key={t} className="tag tag-soft">#{t}</span>)}
            </div>
          </div>
          {source ? (
            <div className="panel panel-source panel-attribution">
              <div className="panel-source-head"><ShieldCheck size={18} /><strong>内容来源与署名</strong></div>
              <dl className="info-list attribution-list">
                <div><dt>原书</dt><dd>{source.title}</dd></div>
                <div><dt>作者</dt><dd>{source.authors.length ? source.authors.join('、') : '开放课程编写团队'}</dd></div>
                <div><dt>许可</dt><dd>{source.licenseName}</dd></div>
                <div><dt>来源</dt><dd>{course.providerLabel}（{source.name}）</dd></div>
                <div><dt>获取日期</dt><dd>{source.retrievedAt}</dd></div>
              </dl>
              <p>{source.note}</p>
              <div className="source-links">
                <a href={source.licenseUrl} target="_blank" rel="noopener noreferrer">查看许可协议 <ExternalLink size={13} /></a>
                <a href={source.sourceUrl} target="_blank" rel="noopener noreferrer">查看原文页面 <ExternalLink size={13} /></a>
              </div>
              <p className="attribution-tip">
                {source.name === 'OpenStax'
                  ? 'OpenStax 是莱斯大学发起的非营利开放教材项目，学汇与 OpenStax 无关联，也不代表其认可本应用。'
                  : source.name === 'MIT OpenCourseWare'
                    ? 'MIT OpenCourseWare 是麻省理工学院公开课项目，学汇与 MIT 无关联，也不代表其认可本应用。'
                    : '学汇仅收录明确开放许可的内容并保留原始署名，与原发布方无关联。'}
              </p>
              <button type="button" className="link-btn" onClick={() => navigate({ name: 'settings' })}>
                了解可插拔内容源 <ChevronRight size={15} />
              </button>
            </div>
          ) : (
            <div className="panel panel-source">
              <div className="panel-source-head"><ShieldCheck size={18} /><strong>内容源说明</strong></div>
              <p>本课程是学汇自制的示例微课，视频与海报随应用打包，在应用内直接播放，不跳转第三方网站，也不依赖境外网络。</p>
              <button type="button" className="link-btn" onClick={() => navigate({ name: 'settings' })}>
                了解可插拔内容源 <ChevronRight size={15} />
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
