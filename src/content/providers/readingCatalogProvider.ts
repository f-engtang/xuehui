import seedJson from '../../data/seed.json';
import type { Course, CourseSource, Lesson, RawLesson, ReadingBlock, SeedData } from '../../types';
import type { ContentProvider } from '../types';

export interface CatalogBook {
  id: string;
  title: string;
  subtitle: string;
  stageId: string;
  gradeId: string;
  subjectId: string;
  level: string;
  featured?: boolean;
  tags: string[];
  intro: string;
  objectives: string[];
  source: CourseSource;
  contentFile: string;
  lessons: RawLesson[];
}

export interface CatalogFile {
  generatedAt: string;
  source: string;
  note: string;
  books: CatalogBook[];
}

export interface ReadingProviderConfig {
  id: string;
  label: string;
  licensePrefix: string;
  description: string;
}

const seed = seedJson as unknown as SeedData;
const stageMap = new Map(seed.stages.map((s) => [s.id, s]));
const subjectMap = new Map(seed.subjects.map((s) => [s.id, s]));
const gradeMap = new Map(seed.stages.flatMap((s) => s.grades.map((g) => [g.id, g.name] as const)));

/** 阅读型课时正文脚本按课程 ID 载入并缓存；同一 contentFile 可包含多门课程 */
export type BookContent = Record<string, ReadingBlock[]>;
const contentCache = new Map<string, BookContent>();
const pendingLoads = new Map<string, Promise<BookContent>>();

declare global {
  interface Window {
    __XUEHUI_BOOKS__?: Record<string, BookContent>;
  }
}

export function loadBookContent(course: Pick<Course, 'id' | 'contentFile'>): Promise<BookContent> {
  const cached = contentCache.get(course.id);
  if (cached) return Promise.resolve(cached);
  const inflight = pendingLoads.get(course.id);
  if (inflight) return inflight;
  if (!course.contentFile) return Promise.reject(new Error('该课程没有配置教材内容文件'));

  const task = new Promise<BookContent>((resolve, reject) => {
    const url = new URL(`./${course.contentFile}`, document.baseURI);
    if (window.location.search) url.search = window.location.search;
    const script = document.createElement('script');
    script.src = url.toString();
    script.async = true;
    script.dataset.xuehuiCourse = course.id;
    const fail = (message: string) => {
      script.remove();
      pendingLoads.delete(course.id);
      reject(new Error(message));
    };
    script.onload = () => {
      const data = window.__XUEHUI_BOOKS__?.[course.id];
      if (data && typeof data === 'object') {
        contentCache.set(course.id, data);
        pendingLoads.delete(course.id);
        resolve(data);
      } else {
        fail('教材内容文件格式不正确');
      }
    };
    script.onerror = () => fail('教材内容加载失败，请检查网络或重新安装应用');
    document.head.appendChild(script);
  });
  pendingLoads.set(course.id, task);
  return task;
}

export function getCachedBookContent(courseId: string): BookContent | undefined {
  return contentCache.get(courseId);
}

export function createReadingCatalogProvider(catalog: CatalogFile, config: ReadingProviderConfig): {
  provider: ContentProvider;
  courses: Course[];
} {
  const courses: Course[] = catalog.books.map((raw) => {
    const lessons: Lesson[] = raw.lessons.map((l, index) => ({
      ...l,
      courseId: raw.id,
      index,
      duration: l.duration ?? 180,
      mode: 'reading',
      video: '',
      poster: '',
    }));
    const totalDuration = lessons.reduce((sum, l) => sum + l.duration, 0);
    return {
      id: raw.id,
      title: raw.title,
      subtitle: raw.subtitle,
      stageId: raw.stageId,
      gradeId: raw.gradeId,
      subjectId: raw.subjectId,
      level: raw.level,
      featured: raw.featured,
      tags: raw.tags,
      intro: raw.intro,
      objectives: raw.objectives,
      lessons,
      totalDuration,
      stageName: stageMap.get(raw.stageId)?.name ?? '',
      gradeName: gradeMap.get(raw.gradeId) ?? '',
      subjectName: subjectMap.get(raw.subjectId)?.name ?? '',
      subjectGlyph: subjectMap.get(raw.subjectId)?.glyph ?? '学',
      subjectColor: subjectMap.get(raw.subjectId)?.color ?? '#1D5C63',
      providerId: config.id,
      providerLabel: config.label,
      license: `${config.licensePrefix} · ${raw.source.license}`,
      source: raw.source,
      contentFile: raw.contentFile,
    };
  });
  return {
    courses,
    provider: {
      id: config.id,
      label: config.label,
      kind: 'licensed',
      enabled: true,
      description: config.description,
      listCourses: () => courses,
      getCourse: (id: string) => courses.find((c) => c.id === id),
    },
  };
}
