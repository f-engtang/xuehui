import seedJson from '../data/seed.json';
import type { Course, SeedData, Stage, Subject } from '../types';
import { libreTextsProvider } from './providers/libreTextsProvider';
import { localDemoProvider } from './providers/localDemoProvider';
import { mitOcwProvider } from './providers/mitOcwProvider';
import { openStaxProvider } from './providers/openStaxProvider';
import type { ContentProvider } from './types';

export const seed = seedJson as unknown as SeedData;

/**
 * 可插拔内容源注册表。
 * 接入真实授权课程时，在这里追加一个 ContentProvider 实现并把 enabled 设为 true。
 */
export const providers: ContentProvider[] = [localDemoProvider, openStaxProvider, mitOcwProvider, libreTextsProvider];

export const enabledProviders = () => providers.filter((p) => p.enabled);

export const allCourses: Course[] = enabledProviders().flatMap((p) => p.listCourses());

export function getCourse(id: string | undefined): Course | undefined {
  if (!id) return undefined;
  return allCourses.find((c) => c.id === id);
}

export function getLesson(courseId: string | undefined, lessonId: string | undefined) {
  const course = getCourse(courseId);
  if (!course) return undefined;
  const lesson = course.lessons.find((l) => l.id === lessonId) ?? course.lessons[0];
  if (!lesson) return undefined;
  return { course, lesson };
}

export const stages: Stage[] = seed.stages;
export const subjects: Subject[] = seed.subjects;

export function getStage(stageId: string | undefined): Stage | undefined {
  return stages.find((s) => s.id === stageId);
}

export function getGradeName(gradeId: string | undefined): string {
  for (const s of stages) {
    const g = s.grades.find((x) => x.id === gradeId);
    if (g) return g.name;
  }
  return '';
}

export function findStageOfGrade(gradeId: string | undefined): Stage | undefined {
  return stages.find((s) => s.grades.some((g) => g.id === gradeId));
}

export function getSubject(subjectId: string | undefined): Subject | undefined {
  return subjects.find((s) => s.id === subjectId);
}

export function subjectsForStage(stageId: string | undefined, gradeId?: string): Subject[] {
  const pool = allCourses.filter((c) => {
    if (gradeId) return c.gradeId === gradeId;
    if (stageId) return c.stageId === stageId;
    return true;
  });
  const ids = new Set(pool.map((c) => c.subjectId));
  return subjects.filter((s) => ids.has(s.id));
}

export function gradesForStage(stageId: string | undefined): { id: string; name: string; count: number }[] {
  const stage = getStage(stageId);
  if (!stage) return [];
  return stage.grades.map((g) => ({
    ...g,
    count: allCourses.filter((c) => c.gradeId === g.id).length,
  }));
}

export function searchCourses(query: string): Course[] {
  const q = query.trim().toLowerCase();
  if (!q) return allCourses;
  return allCourses.filter((c) => {
    const haystack = [c.title, c.subtitle, c.subjectName, c.gradeName, c.stageName, c.level, ...c.tags, c.intro]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}
