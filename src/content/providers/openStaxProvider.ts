import catalogJson from '../../data/open-catalog.json';
import seedJson from '../../data/seed.json';
import type { Course, CourseSource, Lesson, RawLesson, ReadingBlock, SeedData } from '../../types';
import type { ContentProvider } from '../types';

interface CatalogBook {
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

interface CatalogFile {
  generatedAt: string;
  source: string;
  note: string;
  books: CatalogBook[];
}

const catalog = catalogJson as unknown as CatalogFile;
const seed = seedJson as unknown as SeedData;

const stageMap = new Map(seed.stages.map((s) => [s.id, s]));
const subjectMap = new Map(seed.subjects.map((s) => [s.id, s]));
const gradeMap = new Map(seed.stages.flatMap((s) => s.grades.map((g) => [g.id, g.name] as const)));

function buildCourses(): Course[] {
  return catalog.books.map((raw) => {
    const stage = stageMap.get(raw.stageId);
    const subject = subjectMap.get(raw.subjectId);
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
      stageName: stage?.name ?? '',
      gradeName: gradeMap.get(raw.gradeId) ?? '',
      subjectName: subject?.name ?? '',
      subjectGlyph: subject?.glyph ?? '学',
      subjectColor: subject?.color ?? '#1D5C63',
      providerId: 'openstax',
      providerLabel: 'OpenStax 开放教材',
      license: `OpenStax · ${raw.source.license}`,
      source: raw.source,
      contentFile: raw.contentFile,
    };
  });
}

const courses = buildCourses();

/**
 * 阅读型课时的正文按书拆分成独立脚本（public/courses/open-*.js），
 * 打开课程时才加载，既减小首屏体积，也兼容网页、Electron 与 Android WebView 的 file:// 环境。
 */
type BookContent = Record<string, ReadingBlock[]>;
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

export const openStaxProvider: ContentProvider = {
  id: 'openstax',
  label: 'OpenStax 开放教材',
  kind: 'licensed',
  enabled: true,
  description:
    'OpenStax 是美国莱斯大学发起的开放教材项目，教材经同行评审、免费公开，采用 CC BY 4.0 或 CC BY-NC-SA 4.0 许可。学汇只接入明确标注开放许可的教材，保留英文原文与完整署名，解析为站内阅读课时，随应用分发，运行时不再访问境外站点。',
  listCourses: () => courses,
  getCourse: (id: string) => courses.find((c) => c.id === id),
};
