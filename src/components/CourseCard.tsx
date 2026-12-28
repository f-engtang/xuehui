import { CheckCircle2, Clock3, Heart, PlayCircle, Play } from 'lucide-react';
import type { Course, UserState } from '../types';
import { getCourseProgress } from '../lib/progress';
import { formatTotalDuration } from '../lib/format';
import { Cover } from './Cover';

interface CourseCardProps {
  course: Course;
  state: UserState;
  onOpen: (courseId: string) => void;
  onToggleFavorite?: (courseId: string) => void;
  compact?: boolean;
}

export function CourseCard({ course, state, onOpen, onToggleFavorite, compact = false }: CourseCardProps) {
  const prog = getCourseProgress(state, course);
  const fav = state.favorites.includes(course.id);
  return (
    <article
      className={`course-card ${compact ? 'course-card-compact' : ''}`}
      onClick={() => onOpen(course.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(course.id);
        }
      }}
    >
      <div className="course-card-cover">
        <Cover course={course} variant="card" />
        <span className="course-card-provider">{course.providerLabel}</span>
        {onToggleFavorite && (
          <button
            type="button"
            className={`fav-btn ${fav ? 'is-fav' : ''}`}
            aria-label={fav ? '取消收藏' : '收藏课程'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(course.id);
            }}
          >
            <Heart size={17} fill={fav ? 'currentColor' : 'none'} />
          </button>
        )}
        {prog.completed ? (
          <span className="course-card-state done">
            <CheckCircle2 size={15} /> 已学完
          </span>
        ) : prog.started ? (
          <span className="course-card-state">
            <Play size={13} fill="currentColor" /> 已学 {prog.percent}%
          </span>
        ) : null}
      </div>
      <div className="course-card-body">
        <div className="course-card-tags">
          <span className="tag tag-grade">{course.gradeName}</span>
          <span className="tag tag-subject">{course.subjectName}</span>
          <span className="tag tag-soft">{course.level}</span>
        </div>
        <h3>{course.title}</h3>
        <p>{course.subtitle}</p>
        <div className="course-card-meta">
          <span>
            <PlayCircle size={14} /> {course.lessons.length} 课时
          </span>
          <span>
            <Clock3 size={14} /> {formatTotalDuration(course.totalDuration)}
          </span>
        </div>
        {prog.started && (
          <div className="course-card-progress">
            <div className="bar">
              <i style={{ width: `${prog.percent}%` }} />
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
