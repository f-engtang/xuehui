import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  ExternalLink,
  FileText,
  ListVideo,
  Loader2,
  Maximize,
  Minimize,
  NotebookPen,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getLesson } from '../content';
import { getCachedBookContent, loadBookContent } from '../content/providers/openStaxProvider';
import { useStore } from '../store';
import type { Course, Lesson, ReadingBlock, Route } from '../types';
import { formatClock, formatDuration } from '../lib/format';
import { getCourseProgress, progressKey } from '../lib/progress';
import { Cover } from '../components/Cover';

let pendingAutoplay = false;

interface PlayerProps {
  course: Course;
  lesson: Lesson;
  navigate: (route: Route) => void;
}

function ReadingBlockView({ block }: { block: ReadingBlock }) {
  switch (block.type) {
    case 'heading':
      return <h3 className="reading-h">{block.text}</h3>;
    case 'paragraph':
      return <p className="reading-p">{block.text}</p>;
    case 'list':
      return (
        <ul className="reading-list">
          {(block.items ?? []).map((item, i) => <li key={i}>{item}</li>)}
        </ul>
      );
    case 'code':
      return (
        <pre className="reading-code"><code>{block.text}</code></pre>
      );
    case 'quote':
      return <blockquote className="reading-quote">{block.text}</blockquote>;
    case 'note':
    case 'example':
      return (
        <aside className={`reading-box reading-${block.type}`}>
          {block.title && <strong className="reading-box-title">{block.title}</strong>}
          {(block.items ?? []).map((item, i) => <p key={i}>{item}</p>)}
        </aside>
      );
    default:
      return null;
  }
}

function PlayerInner({ course, lesson, navigate }: PlayerProps) {
  const { state, recordStudy, markCompleted, setNote, submitExercise, updateSettings } = useStore();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const readingScrollRef = useRef<HTMLDivElement | null>(null);
  const pendingRef = useRef(0);
  const lastTickRef = useRef(0);
  const positionRef = useRef(0);
  const endedRef = useRef(false);
  const autoNextTimer = useRef<number | null>(null);
  const autoplayRef = useRef(pendingAutoplay);

  const isReading = lesson.mode === 'reading';
  const key = progressKey(course.id, lesson.id);
  const storedProgress = state.progress[key];

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(lesson.duration);
  const [rate, setRate] = useState(state.settings.defaultRate || 1);
  const [volume, setVolume] = useState(state.settings.volume ?? 0.9);
  const [muted, setMuted] = useState(false);
  const [showEnd, setShowEnd] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tab, setTab] = useState<'notes' | 'exercise' | 'transcript'>('notes');
  const [retryExercise, setRetryExercise] = useState(false);

  // 阅读型课时（开放教材）
  const [blocks, setBlocks] = useState<ReadingBlock[] | null>(() => {
    if (!isReading) return null;
    return getCachedBookContent(course.id)?.[lesson.id] ?? null;
  });
  const [contentError, setContentError] = useState<string | null>(null);
  const [loadTick, setLoadTick] = useState(0);
  const [readingPct, setReadingPct] = useState(() => {
    if (!isReading || !storedProgress) return 0;
    if (storedProgress.completed) return 100;
    return Math.min(99, Math.round((storedProgress.seconds / (lesson.duration || 1)) * 100));
  });
  const [readingDone, setReadingDone] = useState(Boolean(isReading && storedProgress?.completed));
  const readingPctRef = useRef(readingPct / 100);
  const readingDoneRef = useRef(Boolean(isReading && storedProgress?.completed));

  const note = state.notes[key] ?? '';
  const attempt = state.exercise[key];
  const exerciseVisible = !retryExercise && attempt;
  const index = lesson.index;
  const prevLesson = course.lessons[index - 1];
  const nextLesson = course.lessons[index + 1];
  const courseProg = getCourseProgress(state, course);

  // 按需加载教材正文
  useEffect(() => {
    if (!isReading || blocks) return;
    let alive = true;
    setContentError(null);
    loadBookContent(course)
      .then((map) => {
        if (!alive) return;
        const found = map[lesson.id];
        if (found && found.length) setBlocks(found);
        else setContentError('本讲正文暂缺，请切换其他课时或更新应用。');
      })
      .catch((err) => {
        if (alive) setContentError(err instanceof Error ? err.message : '教材内容加载失败');
      });
    return () => {
      alive = false;
    };
  }, [isReading, blocks, course, lesson.id, loadTick]);

  const flush = useCallback(
    (force = false) => {
      if (isReading) return;
      const v = videoRef.current;
      const pos = v ? v.currentTime : positionRef.current;
      const pending = pendingRef.current;
      if (pending > 0.25 || (force && pos > 0)) {
        recordStudy(course, lesson, pending, pos, endedRef.current);
        pendingRef.current = 0;
      }
      lastTickRef.current = performance.now();
    },
    [course, lesson, recordStudy, isReading],
  );

  // cleanup on lesson switch / page leave
  useEffect(() => {
    return () => {
      flush(false);
      if (autoNextTimer.current) window.clearTimeout(autoNextTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 阅读计时：每 5 秒记一次学习时长与阅读位置
  useEffect(() => {
    if (!isReading || !blocks) return;
    const timer = window.setInterval(() => {
      if (document.hidden || readingDoneRef.current) return;
      const pos = Math.round(lesson.duration * readingPctRef.current);
      recordStudy(course, lesson, 5, pos, false);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isReading, blocks, course, lesson, recordStudy]);

  const completeReading = useCallback(() => {
    if (readingDoneRef.current) return;
    readingDoneRef.current = true;
    readingPctRef.current = 1;
    setReadingPct(100);
    setReadingDone(true);
    markCompleted(course, lesson);
  }, [course, lesson, markCompleted]);

  const onReadingScroll = () => {
    const el = readingScrollRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 24) {
      setReadingPct(100);
      return;
    }
    const visible = Math.max(0, Math.min(1, (el.scrollTop + el.clientHeight) / el.scrollHeight));
    readingPctRef.current = visible;
    setReadingPct(Math.min(100, Math.round(visible * 100)));
    if (visible >= 0.94 && !readingDoneRef.current) completeReading();
  };

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => setVideoError(true));
    } else {
      v.pause();
    }
  }, []);

  const seekBy = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    const next = Math.max(0, Math.min(v.duration || duration, v.currentTime + delta));
    v.currentTime = next;
    setCurrentTime(next);
    positionRef.current = next;
    if (next < (v.duration || duration) - 0.2) {
      endedRef.current = false;
      setShowEnd(false);
    }
  }, [duration]);

  const toggleFullscreen = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isReading) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seekBy(-5);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        seekBy(5);
      } else if (e.code === 'KeyM') {
        setMuted((m) => {
          if (videoRef.current) videoRef.current.muted = !m;
          return !m;
        });
      } else if (e.code === 'KeyF') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, seekBy, toggleFullscreen, isReading]);

  const onLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : lesson.duration;
    setDuration(dur);
    v.playbackRate = rate;
    v.volume = volume;
    v.muted = muted;
    const saved = storedProgress;
    if (saved && !saved.completed && saved.seconds > 2 && saved.seconds < dur - 3) {
      v.currentTime = saved.seconds;
      setCurrentTime(saved.seconds);
      positionRef.current = saved.seconds;
    }
    if (autoplayRef.current) {
      autoplayRef.current = false;
      v.play().catch(() => undefined);
    }
  };

  const onTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    positionRef.current = v.currentTime;
    setCurrentTime(v.currentTime);
    if (!v.paused && !endedRef.current) {
      const now = performance.now();
      const delta = Math.max(0, Math.min(2, (now - lastTickRef.current) / 1000));
      lastTickRef.current = now;
      pendingRef.current += delta;
      if (pendingRef.current >= 5) flush(false);
    }
  };

  const onEnded = () => {
    endedRef.current = true;
    setPlaying(false);
    setShowEnd(true);
    pendingRef.current = 0;
    markCompleted(course, lesson);
    if (state.settings.autoplayNext && nextLesson) {
      autoNextTimer.current = window.setTimeout(() => {
        pendingAutoplay = true;
        navigate({ name: 'player', courseId: course.id, lessonId: nextLesson.id });
      }, 2200);
    }
  };

  const restart = () => {
    const v = videoRef.current;
    if (!v) return;
    endedRef.current = false;
    setShowEnd(false);
    v.currentTime = 0;
    setCurrentTime(0);
    positionRef.current = 0;
    v.play().catch(() => undefined);
  };

  const goLesson = (targetId: string) => {
    if (targetId === lesson.id) return;
    if (autoNextTimer.current) window.clearTimeout(autoNextTimer.current);
    navigate({ name: 'player', courseId: course.id, lessonId: targetId });
  };

  const progressPct = duration ? Math.min(100, (currentTime / duration) * 100) : 0;
  const remaining = Math.max(0, duration - currentTime);

  const onVolumeChange = (val: number) => {
    const v = videoRef.current;
    setVolume(val);
    setMuted(val === 0);
    if (v) {
      v.volume = val;
      v.muted = val === 0;
    }
    updateSettings({ volume: val });
  };

  const onRateChange = (val: number) => {
    const v = videoRef.current;
    setRate(val);
    if (v) v.playbackRate = val;
    updateSettings({ defaultRate: val });
  };

  const chooseOption = (idx: number) => {
    if (!lesson.exercise) return;
    const correct = idx === lesson.exercise.answer;
    submitExercise(course.id, lesson.id, idx, correct);
    setRetryExercise(false);
  };

  return (
    <div className="player-page">
      <div className="player-top">
        <button type="button" className="back-link" onClick={() => navigate({ name: 'course', id: course.id })}>
          <ArrowLeft size={17} /> 返回课程详情
        </button>
        <div className="player-crumb">
          <span>{course.title}</span>
          <ChevronRight size={14} />
          <strong>第 {index + 1} 讲 / 共 {course.lessons.length} 讲</strong>
        </div>
      </div>

      <div className="player-layout">
        <div className="player-main">
          {isReading ? (
            <div className="player-stage reading-stage" ref={stageRef}>
              <div className="reading-head">
                <div>
                  <span className="eyebrow">教材精读 · 英文原版</span>
                  <strong>{lesson.title}</strong>
                  <small>{course.title}</small>
                </div>
                <div className="reading-meta">
                  <span><Clock3 size={14} /> 预计 {formatDuration(lesson.duration)}</span>
                  <span className="reading-pct">已读 {readingPct}%</span>
                </div>
              </div>
              <div className="reading-progress-bar"><i style={{ width: `${readingPct}%` }} /></div>

              {contentError ? (
                <div className="reading-state reading-error">
                  <CircleHelp size={26} />
                  <strong>教材正文加载失败</strong>
                  <p>{contentError}</p>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setContentError(null);
                      setLoadTick((t) => t + 1);
                    }}
                  >
                    <RotateCcw size={14} /> 重新加载
                  </button>
                </div>
              ) : !blocks ? (
                <div className="reading-state">
                  <Loader2 size={26} className="spin" />
                  <strong>正在载入教材正文…</strong>
                </div>
              ) : (
                <div className="reading-scroll" ref={readingScrollRef} onScroll={onReadingScroll} tabIndex={0} aria-label="教材正文">
                  <article className="reading-article">
                    {blocks.map((b, i) => <ReadingBlockView key={i} block={b} />)}
                    <div className="reading-end">— 本节结束 —</div>
                  </article>
                </div>
              )}

              <div className="reading-foot">
                <span className="reading-foot-note">
                  <ShieldCheck size={15} /> 正文来自 {course.source?.name ?? course.providerLabel}{course.source ? `《${course.source.title}》` : ''}，{course.source?.license ?? course.license} 许可，原文未改写
                </span>
                {readingDone ? (
                  <div className="reading-done">
                    <span className="end-badge"><Check size={15} strokeWidth={3} /> 本讲已完成</span>
                    {nextLesson ? (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => goLesson(nextLesson.id)}>
                        下一讲 <ChevronRight size={16} />
                      </button>
                    ) : (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate({ name: 'learning' })}>查看学习记录</button>
                    )}
                  </div>
                ) : (
                  <button type="button" className="btn btn-primary btn-sm" onClick={completeReading}>
                    <CheckCircle2 size={16} /> 我已读完，标记完成
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className={`player-stage ${isFullscreen ? 'is-fullscreen' : ''}`} ref={stageRef}>
              <div className="video-wrap">
                <video
                  ref={videoRef}
                  className="video-el"
                  src={lesson.video}
                  poster={lesson.poster}
                  playsInline
                  preload="metadata"
                  onClick={togglePlay}
                  onLoadedMetadata={onLoadedMetadata}
                  onTimeUpdate={onTimeUpdate}
                  onPlay={() => {
                    setPlaying(true);
                    setShowEnd(false);
                    endedRef.current = false;
                    lastTickRef.current = performance.now();
                  }}
                  onPause={() => {
                    setPlaying(false);
                    if (!endedRef.current) flush(false);
                  }}
                  onEnded={onEnded}
                  onError={() => setVideoError(true)}
                />

                {!playing && !showEnd && !videoError && (
                  <button type="button" className="video-center-play" onClick={togglePlay} aria-label="播放视频">
                    <span><Play size={30} fill="currentColor" /></span>
                    <strong>{currentTime > 1 ? '继续播放' : '开始播放'}</strong>
                  </button>
                )}

                {videoError && (
                  <div className="video-error">
                    <Cover course={course} variant="hero" className="video-error-bg" />
                    <div className="video-error-card">
                      <CircleHelp size={28} />
                      <strong>视频加载失败</strong>
                      <p>没有找到本地视频资源，请确认应用资源完整，或重新安装最新版本。</p>
                    </div>
                  </div>
                )}

                {showEnd && !videoError && (
                  <div className="video-end">
                    <span className="end-badge"><Check size={16} strokeWidth={3} /> 本讲已完成</span>
                    <h3>{nextLesson ? '学得不错，接着下一讲？' : '恭喜，这门课的课时全部学完'}</h3>
                    <p>{nextLesson ? `下一讲：${nextLesson.title}` : '去学习报告看看这周的学习节奏，或者再复习一遍。'}</p>
                    <div className="end-actions">
                      <button type="button" className="btn btn-accent" onClick={() => (nextLesson ? goLesson(nextLesson.id) : navigate({ name: 'learning' }))}>
                        {nextLesson ? '下一讲' : '查看学习记录'} {nextLesson && <ChevronRight size={17} />}
                      </button>
                      <button type="button" className="btn btn-ghost-light" onClick={restart}>
                        <RotateCcw size={15} /> 再看一遍
                      </button>
                    </div>
                    {nextLesson && state.settings.autoplayNext && <small className="end-auto">2 秒后自动播放下一讲，可在设置中关闭</small>}
                  </div>
                )}
              </div>

              <div className="video-controls">
                <button type="button" className="ctrl-btn ctrl-play" onClick={togglePlay} aria-label={playing ? '暂停' : '播放'}>
                  {playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
                </button>
                <span className="ctrl-time">{formatClock(currentTime)}</span>
                <input
                  className="ctrl-seek"
                  type="range"
                  min={0}
                  max={duration || 1}
                  step={0.05}
                  value={Math.min(currentTime, duration || 0)}
                  style={{ ['--pct' as string]: `${progressPct}%` }}
                  onChange={(e) => {
                    const v = videoRef.current;
                    const val = Number(e.target.value);
                    if (v) v.currentTime = val;
                    setCurrentTime(val);
                    positionRef.current = val;
                    if (val < (duration || 0) - 0.2) {
                      endedRef.current = false;
                      setShowEnd(false);
                    }
                  }}
                  aria-label="播放进度"
                />
                <span className="ctrl-time ctrl-duration">-{formatClock(remaining)}</span>

                <div className="ctrl-volume">
                  <button
                    type="button"
                    className="ctrl-btn"
                    aria-label={muted ? '取消静音' : '静音'}
                    onClick={() => {
                      const next = !muted;
                      setMuted(next);
                      if (videoRef.current) videoRef.current.muted = next;
                    }}
                  >
                    {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : volume}
                    style={{ ['--pct' as string]: `${(muted ? 0 : volume) * 100}%` }}
                    onChange={(e) => onVolumeChange(Number(e.target.value))}
                    aria-label="音量"
                  />
                </div>

                <select className="ctrl-rate" value={rate} onChange={(e) => onRateChange(Number(e.target.value))} aria-label="播放速度">
                  {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                    <option key={r} value={r}>{r}x</option>
                  ))}
                </select>

                <button type="button" className="ctrl-btn" onClick={toggleFullscreen} aria-label="全屏">
                  {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
                </button>
              </div>
            </div>
          )}

          <section className="player-info">
            <div className="player-info-head">
              <div>
                <span className="eyebrow">第 {index + 1} 讲 · {course.gradeName} {course.subjectName}</span>
                <h1>{lesson.title}</h1>
                <p>{lesson.summary}</p>
              </div>
              <div className="player-nav-btns">
                <button type="button" className="btn btn-outline btn-sm" disabled={!prevLesson} onClick={() => prevLesson && goLesson(prevLesson.id)}>
                  <ChevronLeft size={16} /> 上一讲
                </button>
                <button type="button" className="btn btn-primary btn-sm" disabled={!nextLesson} onClick={() => nextLesson && goLesson(nextLesson.id)}>
                  下一讲 <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div className="keypoint-chips">
              {lesson.keyPoints.map((p, i) => (
                <span key={`${i}-${p}`}><em>{i + 1}</em>{p}</span>
              ))}
            </div>

            <div className="player-tabs">
              <button type="button" className={tab === 'notes' ? 'is-active' : ''} onClick={() => setTab('notes')}>
                <NotebookPen size={17} /> 课程笔记
              </button>
              {lesson.exercise && (
                <button type="button" className={tab === 'exercise' ? 'is-active' : ''} onClick={() => setTab('exercise')}>
                  <CircleHelp size={17} /> 随堂练习
                  {attempt && <i className={attempt.correct ? 'ok' : 'bad'}>{attempt.correct ? '已答对' : '待订正'}</i>}
                </button>
              )}
              <button type="button" className={tab === 'transcript' ? 'is-active' : ''} onClick={() => setTab('transcript')}>
                <FileText size={17} /> {isReading ? '来源与要点' : '本讲文稿'}
              </button>
            </div>

            <div className="player-tab-body">
              {tab === 'notes' && (
                <div className="notes-panel">
                  <textarea
                    value={note}
                    onChange={(e) => setNote(course.id, lesson.id, e.target.value)}
                    placeholder="记录这一讲的重点、公式或还没想通的问题…（内容会自动保存在本机）"
                    rows={7}
                  />
                  <div className="notes-foot">
                    <span><CheckCircle2 size={14} /> 已自动保存到本机</span>
                    <span>{note.length} / 5000</span>
                  </div>
                </div>
              )}

              {tab === 'exercise' && lesson.exercise && (
                <div className="exercise-panel">
                  <div className="exercise-head">
                    <span className="exercise-badge">单选题</span>
                    <h3>{lesson.exercise.question}</h3>
                  </div>
                  <div className="exercise-options">
                    {lesson.exercise.options.map((opt, i) => {
                      const selected = exerciseVisible && attempt?.selected === i;
                      const isAnswer = i === lesson.exercise!.answer;
                      const reveal = Boolean(exerciseVisible);
                      const cls = reveal ? (isAnswer ? 'is-correct' : selected ? 'is-wrong' : '') : '';
                      return (
                        <button key={`${i}-${opt}`} type="button" className={`exercise-option ${cls}`} onClick={() => chooseOption(i)}>
                          <span className="option-letter">{String.fromCharCode(65 + i)}</span>
                          <span className="option-text">{opt}</span>
                          {reveal && isAnswer && <CheckCircle2 size={19} />}
                          {reveal && selected && !isAnswer && <X size={19} />}
                        </button>
                      );
                    })}
                  </div>
                  {exerciseVisible && attempt && (
                    <div className={`exercise-result ${attempt.correct ? 'ok' : 'bad'}`}>
                      <strong>{attempt.correct ? '回答正确' : '再想一想'}</strong>
                      <p>{lesson.exercise.explanation}</p>
                      {!attempt.correct && (
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setRetryExercise(true)}>
                          <RotateCcw size={14} /> 重新作答
                        </button>
                      )}
                    </div>
                  )}
                  {!exerciseVisible && (
                    <p className="exercise-tip">选择你认为正确的选项，提交后会立即看到解析。</p>
                  )}
                </div>
              )}

              {tab === 'transcript' && (
                <div className="transcript-panel">
                  {isReading ? (
                    <>
                      <span className="eyebrow">内容来源与署名</span>
                      <div className="source-card">
                        <strong>{course.source?.title ?? course.title}</strong>
                        <p>作者：{course.source?.authors?.length ? course.source.authors.join('、') : '开放课程编写团队'}</p>
                        <p>许可：{course.source?.licenseName ?? course.license}</p>
                        <p>来源：{course.providerLabel}（{course.source?.name ?? course.providerLabel}）</p>
                        <p>{course.source?.note}</p>
                        <div className="source-links">
                          <a href={course.source?.licenseUrl} target="_blank" rel="noopener noreferrer">
                            查看许可协议 <ExternalLink size={13} />
                          </a>
                          <a href={lesson.sourceUrl ?? course.source?.sourceUrl} target="_blank" rel="noopener noreferrer">
                            查看本节原文 <ExternalLink size={13} />
                          </a>
                        </div>
                      </div>
                      <div className="transcript-points">
                        <strong>本节要点</strong>
                        <ul>
                          {lesson.keyPoints.map((p, i) => <li key={`${i}-${p}`}>{p}</li>)}
                        </ul>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="eyebrow">本讲文稿</span>
                      <p className="transcript-text">{lesson.narration}</p>
                      <div className="transcript-points">
                        <strong>要点回顾</strong>
                        <ul>
                          {lesson.keyPoints.map((p, i) => <li key={`${i}-${p}`}>{p}</li>)}
                        </ul>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="player-side">
          <div className="panel playlist-panel">
            <div className="playlist-head">
              <div>
                <span className="eyebrow">课程目录</span>
                <h3>{course.title}</h3>
              </div>
              <span className="playlist-count">{courseProg.completedLessons}/{courseProg.totalLessons}</span>
            </div>
            <div className="bar"><i style={{ width: `${courseProg.percent}%` }} /></div>
            <ol className="playlist">
              {course.lessons.map((l) => {
                const p = state.progress[progressKey(course.id, l.id)];
                const active = l.id === lesson.id;
                return (
                  <li key={l.id}>
                    <button type="button" className={`playlist-item ${active ? 'is-active' : ''}`} onClick={() => goLesson(l.id)}>
                      <span className="playlist-index">
                        {p?.completed ? <CheckCircle2 size={18} /> : active && playing ? <span className="eq"><i /><i /><i /></span> : String(l.index + 1).padStart(2, '0')}
                      </span>
                      <span className="playlist-body">
                        <strong>{l.title}</strong>
                        <small>
                          {formatDuration(l.duration)}
                          {p && !p.completed && p.seconds > 1
                            ? ` · ${l.mode === 'reading' ? '已读' : '已看'} ${Math.min(99, Math.round((p.seconds / (p.duration || l.duration)) * 100))}%`
                            : ''}
                        </small>
                      </span>
                      {active && <span className="playlist-now">{l.mode === 'reading' ? '阅读中' : '播放中'}</span>}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="panel player-tip">
            <div className="panel-source-head"><ListVideo size={18} /><strong>学习小提示</strong></div>
            <p>
              {isReading
                ? '这是开放教材/公开课的精读课时：边读边记笔记，读完后标记完成。部分小节附带随堂单选题，答错可以重新作答。'
                : '看完一讲再做随堂练习，答错会自动记录，下次进来可以直接订正。笔记和进度只保存在当前设备。'}
            </p>
            <button type="button" className="link-btn" onClick={() => navigate({ name: 'course', id: course.id })}>
              <BookOpen size={15} /> 查看课程介绍与目标
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

interface PlayerPageProps {
  courseId: string;
  lessonId?: string;
  navigate: (route: Route) => void;
}

export function PlayerPage({ courseId, lessonId, navigate }: PlayerPageProps) {
  const found = getLesson(courseId, lessonId);
  if (!found) {
    return (
      <div className="empty-state">
        <span className="empty-icon"><BookOpen size={30} /></span>
        <h3>没有找到要学习的课时</h3>
        <p>课程可能已下架，或链接有误。</p>
        <button type="button" className="btn btn-primary" onClick={() => navigate({ name: 'courses' })}>
          返回课程中心
        </button>
      </div>
    );
  }
  return <PlayerInner key={found.lesson.id} course={found.course} lesson={found.lesson} navigate={navigate} />;
}
