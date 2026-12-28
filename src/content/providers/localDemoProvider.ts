import seedJson from '../../data/seed.json';
import type { Course, Lesson, SeedData } from '../../types';
import type { ContentProvider } from '../types';

const seed = seedJson as unknown as SeedData;

const stageMap = new Map(seed.stages.map((s) => [s.id, s]));
const subjectMap = new Map(seed.subjects.map((s) => [s.id, s]));
const gradeMap = new Map(seed.stages.flatMap((s) => s.grades.map((g) => [g.id, g.name] as const)));

function estimateDuration(narration: string): number {
  // 中文约 4.6 字/秒，加上片头片尾与停顿
  return Math.max(10, Math.round(narration.length / 4.6 + 2.2));
}

function buildCourses(): Course[] {
  return seed.courses.map((raw) => {
    const stage = stageMap.get(raw.stageId);
    const subject = subjectMap.get(raw.subjectId);
    const lessons: Lesson[] = raw.lessons.map((l, index) => ({
      ...l,
      courseId: raw.id,
      index,
      duration: l.duration ?? estimateDuration(l.narration ?? ''),
      mode: 'video' as const,
      video: `media/${raw.id}/${l.id}.mp4`,
      poster: `media/${raw.id}/${l.id}.jpg`,
    }));
    const totalDuration = lessons.reduce((sum, l) => sum + l.duration, 0);
    return {
      ...raw,
      lessons,
      totalDuration,
      stageName: stage?.name ?? '',
      gradeName: gradeMap.get(raw.gradeId) ?? '',
      subjectName: subject?.name ?? '',
      subjectGlyph: subject?.glyph ?? '学',
      subjectColor: subject?.color ?? '#1D5C63',
      providerId: 'xuehui-sample',
      providerLabel: '学汇示例课程',
      license: '学汇自制示例内容 · CC BY-NC-SA 4.0',
    };
  });
}

const courses = buildCourses();

export const localDemoProvider: ContentProvider = {
  id: 'xuehui-sample',
  label: '学汇示例课程',
  kind: 'bundled',
  enabled: true,
  description: '内置 20 门学汇自制示例微课，覆盖小学、初中、高中、大学与成人技能。视频随应用打包，不依赖境外网络；内容采用 CC BY-NC-SA 4.0 许可。',
  listCourses: () => courses,
  getCourse: (id: string) => courses.find((c) => c.id === id),
};
