export interface Grade {
  id: string;
  name: string;
}

export interface Stage {
  id: string;
  name: string;
  tagline: string;
  grades: Grade[];
}

export interface Subject {
  id: string;
  name: string;
  glyph: string;
  color: string;
}

export interface Exercise {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

/** 阅读型课时的正文块（开放教材使用） */
export interface ReadingBlock {
  type: 'heading' | 'paragraph' | 'list' | 'note' | 'example' | 'code' | 'quote';
  text?: string;
  title?: string;
  items?: string[];
}

export type LessonMode = 'video' | 'reading';

export interface RawLesson {
  id: string;
  title: string;
  summary: string;
  keyPoints: string[];
  /** 视频课时的口播稿；阅读型课时为空 */
  narration?: string;
  /** 随堂练习；开放教材部分小节没有可自动判分的单选题 */
  exercise?: Exercise;
  duration?: number;
  /** 课时形态：video=站内视频，reading=站内教材阅读 */
  mode?: LessonMode;
  /** 阅读型课时的正文（运行时从内容包按需加载，不放进目录） */
  content?: ReadingBlock[];
  /** 开放教材的小节原文链接，用于署名与核对 */
  sourceUrl?: string;
}

/** 开放内容署名信息 */
export interface CourseSource {
  name: string;
  title: string;
  authors: string[];
  license: string;
  licenseName: string;
  licenseUrl: string;
  licenseText: string;
  sourceUrl: string;
  retrievedAt: string;
  archive?: string;
  note: string;
}

export interface RawCourse {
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
  lessons: RawLesson[];
}

export interface Lesson extends RawLesson {
  courseId: string;
  index: number;
  duration: number;
  mode: LessonMode;
  /** 视频课时为站内相对路径；阅读型课时为空字符串 */
  video: string;
  poster: string;
}

export interface Course extends Omit<RawCourse, 'lessons'> {
  lessons: Lesson[];
  totalDuration: number;
  stageName: string;
  gradeName: string;
  subjectName: string;
  subjectGlyph: string;
  subjectColor: string;
  providerId: string;
  providerLabel: string;
  license: string;
  /** 开放内容署名；学汇自制示例课程没有该字段 */
  source?: CourseSource;
  /** 阅读型课程正文文件（相对应用根目录），由 Player 按需加载 */
  contentFile?: string;
}

export interface SeedData {
  version: string;
  brand: { name: string; slogan: string };
  stages: Stage[];
  subjects: Subject[];
  courses: RawCourse[];
}

export interface LessonProgress {
  seconds: number;
  duration: number;
  completed: boolean;
  updatedAt: number;
}

export interface ExerciseAttempt {
  selected: number;
  correct: boolean;
  at: number;
}

export interface UserSettings {
  autoplayNext: boolean;
  defaultRate: number;
  volume: number;
}

export interface RecentCourse {
  courseId: string;
  lessonId: string;
  at: number;
}

export interface UserState {
  onboarded: boolean;
  nickname: string;
  stageId: string;
  gradeId: string;
  favorites: string[];
  progress: Record<string, LessonProgress>;
  notes: Record<string, string>;
  exercise: Record<string, ExerciseAttempt>;
  activity: Record<string, number>;
  settings: UserSettings;
  recentCourses: RecentCourse[];
  createdAt: number;
}

export type Route =
  | { name: 'home' }
  | { name: 'courses'; stageId?: string; gradeId?: string; subjectId?: string; q?: string }
  | { name: 'course'; id: string }
  | { name: 'player'; courseId: string; lessonId?: string }
  | { name: 'learning' }
  | { name: 'report' }
  | { name: 'favorites' }
  | { name: 'settings' };

export interface UpdateInfo {
  version: string;
  notes?: string;
  releaseDate?: string;
  url: string;
  sha256: string;
  size?: number;
}

export interface UpdateCheckResult {
  ok: boolean;
  currentVersion: string;
  hasUpdate: boolean;
  info?: UpdateInfo;
  error?: string;
}

export interface UpdateEvent {
  type: 'checking' | 'none' | 'available' | 'downloading' | 'verifying' | 'installing' | 'done' | 'error';
  percent?: number;
  message?: string;
  info?: UpdateInfo;
}
