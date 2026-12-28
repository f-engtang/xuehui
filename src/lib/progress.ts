import type { Course, Lesson, LessonProgress, UserState } from '../types';
import { addDays, dateKey } from './format';

export function progressKey(courseId: string, lessonId: string): string {
  return `${courseId}:${lessonId}`;
}

export interface CourseProgress {
  watchedSeconds: number;
  totalSeconds: number;
  percent: number;
  completedLessons: number;
  totalLessons: number;
  completed: boolean;
  started: boolean;
  nextLesson: Lesson;
  lastUpdatedAt: number;
}

export function getCourseProgress(state: UserState, course: Course): CourseProgress {
  let watched = 0;
  let completedLessons = 0;
  let lastUpdatedAt = 0;
  let nextLesson = course.lessons[0];
  let foundNext = false;

  for (const lesson of course.lessons) {
    const p = state.progress[progressKey(course.id, lesson.id)];
    const dur = p?.duration || lesson.duration;
    if (p) {
      lastUpdatedAt = Math.max(lastUpdatedAt, p.updatedAt);
      watched += Math.min(dur, p.completed ? dur : p.seconds);
      if (p.completed) completedLessons += 1;
      if (!p.completed && !foundNext) {
        nextLesson = lesson;
        foundNext = true;
      }
    }
  }
  if (!foundNext) {
    // 没有未完成课时：全部完成则回到第一讲，否则进入第一个未开始课时
    const firstUntouched = course.lessons.find((l) => !state.progress[progressKey(course.id, l.id)]);
    nextLesson = firstUntouched ?? course.lessons[0];
  }

  const totalSeconds = course.lessons.reduce((sum, l) => sum + l.duration, 0);
  const pct = totalSeconds ? Math.min(100, Math.round((watched / totalSeconds) * 100)) : 0;
  return {
    watchedSeconds: watched,
    totalSeconds,
    percent: pct,
    completedLessons,
    totalLessons: course.lessons.length,
    completed: completedLessons === course.lessons.length,
    started: lastUpdatedAt > 0,
    nextLesson,
    lastUpdatedAt,
  };
}

export function getLessonProgress(state: UserState, courseId: string, lessonId: string): LessonProgress | undefined {
  return state.progress[progressKey(courseId, lessonId)];
}

export interface DayActivity {
  key: string;
  label: string;
  date: Date;
  seconds: number;
  isToday: boolean;
}

export function lastNDays(activity: Record<string, number>, n: number): DayActivity[] {
  const today = new Date();
  const out: DayActivity[] = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = addDays(today, -i);
    const key = dateKey(d);
    out.push({
      key,
      label: i === 0 ? '今天' : `周${['日', '一', '二', '三', '四', '五', '六'][d.getDay()]}`,
      date: d,
      seconds: activity[key] ?? 0,
      isToday: i === 0,
    });
  }
  return out;
}

export function calcStreak(activity: Record<string, number>): number {
  const today = new Date();
  let cursor = today;
  if (!(activity[dateKey(today)] > 0)) {
    cursor = addDays(today, -1);
    if (!(activity[dateKey(cursor)] > 0)) return 0;
  }
  let streak = 0;
  while (activity[dateKey(cursor)] > 0) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function totalStudySeconds(activity: Record<string, number>): number {
  return Object.values(activity).reduce((sum, v) => sum + (v || 0), 0);
}

export function countCompletedLessons(state: UserState): number {
  return Object.values(state.progress).filter((p) => p.completed).length;
}

export function countLearningCourses(state: UserState, courses: Course[]): number {
  return courses.filter((c) => getCourseProgress(state, c).started).length;
}

export function subjectBreakdown(state: UserState, courses: Course[]): { subjectId: string; name: string; color: string; seconds: number; percent: number }[] {
  const map = new Map<string, { name: string; color: string; seconds: number }>();
  for (const course of courses) {
    let sec = 0;
    for (const lesson of course.lessons) {
      const p = state.progress[progressKey(course.id, lesson.id)];
      if (p) sec += Math.min(p.duration || lesson.duration, p.completed ? (p.duration || lesson.duration) : p.seconds);
    }
    if (sec > 0) {
      const cur = map.get(course.subjectId) ?? { name: course.subjectName, color: course.subjectColor, seconds: 0 };
      cur.seconds += sec;
      map.set(course.subjectId, cur);
    }
  }
  const total = Array.from(map.values()).reduce((s, v) => s + v.seconds, 0) || 1;
  return Array.from(map.entries())
    .map(([subjectId, v]) => ({ subjectId, ...v, percent: Math.round((v.seconds / total) * 100) }))
    .sort((a, b) => b.seconds - a.seconds);
}
