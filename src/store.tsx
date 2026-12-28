import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Lesson, UserSettings, UserState } from './types';
import { dateKey } from './lib/format';
import {
  authenticate,
  createAccount,
  getAccountById,
  getSessionAccountId,
  listPublicAccounts,
  loadAccountState,
  saveAccountState,
  setSessionAccountId,
  type AuthResult,
  type PublicAccount,
} from './lib/account';
import { syncAdapters, type SyncAdapter } from './lib/sync';
import { progressKey } from './lib/progress';

const STORAGE_KEY = 'xuehui.state.v1';

export const DEFAULT_SETTINGS: UserSettings = {
  autoplayNext: true,
  defaultRate: 1,
  volume: 0.9,
};

export function createDefaultState(): UserState {
  return {
    onboarded: false,
    nickname: '同学',
    stageId: 'junior',
    gradeId: 'j1',
    favorites: [],
    progress: {},
    notes: {},
    exercise: {},
    activity: {},
    settings: { ...DEFAULT_SETTINGS },
    recentCourses: [],
    createdAt: Date.now(),
  };
}

function sanitizeState(input: unknown): UserState {
  const base = createDefaultState();
  if (!input || typeof input !== 'object') return base;
  const raw = input as Partial<UserState>;
  const settings = { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) };
  return {
    onboarded: Boolean(raw.onboarded),
    nickname: typeof raw.nickname === 'string' && raw.nickname.trim() ? raw.nickname.trim().slice(0, 20) : base.nickname,
    stageId: typeof raw.stageId === 'string' ? raw.stageId : base.stageId,
    gradeId: typeof raw.gradeId === 'string' ? raw.gradeId : base.gradeId,
    favorites: Array.isArray(raw.favorites) ? raw.favorites.filter((x): x is string => typeof x === 'string') : [],
    progress: raw.progress && typeof raw.progress === 'object' ? raw.progress : {},
    notes: raw.notes && typeof raw.notes === 'object' ? raw.notes : {},
    exercise: raw.exercise && typeof raw.exercise === 'object' ? raw.exercise : {},
    activity: raw.activity && typeof raw.activity === 'object' ? raw.activity : {},
    settings: {
      autoplayNext: Boolean(settings.autoplayNext),
      defaultRate: Number(settings.defaultRate) > 0 ? Number(settings.defaultRate) : 1,
      volume: Math.max(0, Math.min(1, Number(settings.volume) || 0)),
    },
    recentCourses: Array.isArray(raw.recentCourses) ? raw.recentCourses.slice(0, 8) : [],
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : base.createdAt,
  };
}

export function loadState(): UserState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    return sanitizeState(JSON.parse(raw));
  } catch {
    return createDefaultState();
  }
}

export function saveState(state: UserState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 存储不可用（隐私模式/配额满）时不阻塞使用
  }
}

interface StoreValue {
  state: UserState;
  completeOnboarding: (stageId: string, gradeId: string, nickname?: string) => void;
  setStageGrade: (stageId: string, gradeId: string) => void;
  setNickname: (name: string) => void;
  toggleFavorite: (courseId: string) => void;
  recordStudy: (course: { id: string }, lesson: Lesson, deltaSeconds: number, position: number, completed?: boolean) => void;
  markCompleted: (course: { id: string }, lesson: Lesson) => void;
  setNote: (courseId: string, lessonId: string, text: string) => void;
  submitExercise: (courseId: string, lessonId: string, selected: number, correct: boolean) => void;
  updateSettings: (patch: Partial<UserSettings>) => void;
  resetAll: () => void;
  account: PublicAccount | null;
  accounts: PublicAccount[];
  syncAdapters: SyncAdapter[];
  registerAccount: (username: string, password: string, nickname?: string) => Promise<AuthResult>;
  loginAccount: (username: string, password: string) => Promise<AuthResult>;
  logoutAccount: () => void;
  exportData: () => string;
  importData: (json: string) => { ok: boolean; error?: string };
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [sessionId, setSessionId] = useState<string | null>(() => getSessionAccountId());
  const [account, setAccount] = useState<PublicAccount | null>(() => getAccountById(getSessionAccountId()));
  const [accounts, setAccounts] = useState<PublicAccount[]>(() => listPublicAccounts());
  const [state, setState] = useState<UserState>(() => {
    const sid = getSessionAccountId();
    const stored = loadAccountState(sid);
    if (stored) return sanitizeState(stored);
    return sid ? createDefaultState() : loadState();
  });
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
    }
    saveAccountState(sessionId, state);
  }, [state, sessionId]);

  const registerAccount = useCallback(
    async (username: string, password: string, nickname?: string): Promise<AuthResult> => {
      const res = await createAccount(username, password, nickname ?? state.nickname);
      if (!res.ok) return res;
      saveAccountState(sessionId, state);
      // 首个账号注册时继承当前访客数据；之后新建的账号从空白开始，确保多账号隔离
      const next: UserState = accounts.length === 0
        ? { ...state, nickname: res.account.nickname }
        : { ...createDefaultState(), onboarded: true, nickname: res.account.nickname };
      saveAccountState(res.account.id, next);
      setSessionId(res.account.id);
      setAccount(res.account);
      setAccounts(listPublicAccounts());
      setState(next);
      return res;
    },
    [state, sessionId, accounts.length],
  );

  const loginAccount = useCallback(
    async (username: string, password: string): Promise<AuthResult> => {
      const res = await authenticate(username, password);
      if (!res.ok) return res;
      saveAccountState(sessionId, state);
      const loaded = loadAccountState(res.account.id);
      const next = loaded
        ? sanitizeState(loaded)
        : { ...createDefaultState(), onboarded: true, nickname: res.account.nickname };
      saveAccountState(res.account.id, next);
      setSessionId(res.account.id);
      setAccount(res.account);
      setAccounts(listPublicAccounts());
      setState(next);
      return res;
    },
    [state, sessionId],
  );

  const logoutAccount = useCallback(() => {
    saveAccountState(sessionId, state);
    setSessionAccountId(null);
    const guest = loadAccountState(null);
    const next = sanitizeState(guest ?? { ...createDefaultState(), onboarded: true });
    saveAccountState(null, next);
    setSessionId(null);
    setAccount(null);
    setState(next);
  }, [state, sessionId]);

  const completeOnboarding = useCallback((stageId: string, gradeId: string, nickname?: string) => {
    setState((s) => ({
      ...s,
      onboarded: true,
      stageId,
      gradeId,
      nickname: nickname?.trim() ? nickname.trim().slice(0, 20) : s.nickname,
    }));
  }, []);

  const setStageGrade = useCallback((stageId: string, gradeId: string) => {
    setState((s) => ({ ...s, stageId, gradeId }));
  }, []);

  const setNickname = useCallback((name: string) => {
    setState((s) => ({ ...s, nickname: name.trim().slice(0, 20) || '同学' }));
  }, []);

  const toggleFavorite = useCallback((courseId: string) => {
    setState((s) => ({
      ...s,
      favorites: s.favorites.includes(courseId) ? s.favorites.filter((id) => id !== courseId) : [courseId, ...s.favorites],
    }));
  }, []);

  const recordStudy = useCallback(
    (course: { id: string }, lesson: Lesson, deltaSeconds: number, position: number, completed = false) => {
      setState((s) => {
        const key = progressKey(course.id, lesson.id);
        const prev = s.progress[key];
        const safePosition = Math.max(0, Math.min(lesson.duration, position));
        const isCompleted = Boolean(completed || prev?.completed || (lesson.duration > 0 && safePosition / lesson.duration >= 0.94));
        const delta = Math.max(0, Math.min(30, deltaSeconds));
        const today = dateKey();
        const activity = delta > 0.2 ? { ...s.activity, [today]: (s.activity[today] ?? 0) + delta } : s.activity;
        const recent = [
          { courseId: course.id, lessonId: lesson.id, at: Date.now() },
          ...s.recentCourses.filter((r) => !(r.courseId === course.id && r.lessonId === lesson.id)),
        ].slice(0, 8);
        return {
          ...s,
          activity,
          progress: {
            ...s.progress,
            [key]: {
              seconds: isCompleted ? lesson.duration : Math.max(prev?.seconds ?? 0, safePosition),
              duration: lesson.duration,
              completed: isCompleted,
              updatedAt: Date.now(),
            },
          },
          recentCourses: recent,
        };
      });
    },
    [],
  );

  const markCompleted = useCallback((course: { id: string }, lesson: Lesson) => {
    setState((s) => {
      const key = progressKey(course.id, lesson.id);
      const prev = s.progress[key];
      return {
        ...s,
        progress: {
          ...s.progress,
          [key]: {
            seconds: lesson.duration,
            duration: lesson.duration,
            completed: true,
            updatedAt: Date.now(),
          },
        },
        recentCourses: [
          { courseId: course.id, lessonId: lesson.id, at: Date.now() },
          ...s.recentCourses.filter((r) => !(r.courseId === course.id && r.lessonId === lesson.id)),
        ].slice(0, 8),
        activity: prev?.completed ? s.activity : s.activity,
      };
    });
  }, []);

  const setNote = useCallback((courseId: string, lessonId: string, text: string) => {
    setState((s) => ({ ...s, notes: { ...s.notes, [progressKey(courseId, lessonId)]: text.slice(0, 5000) } }));
  }, []);

  const submitExercise = useCallback((courseId: string, lessonId: string, selected: number, correct: boolean) => {
    setState((s) => ({
      ...s,
      exercise: { ...s.exercise, [progressKey(courseId, lessonId)]: { selected, correct, at: Date.now() } },
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  }, []);

  const resetAll = useCallback(() => {
    const fresh = createDefaultState();
    setState(fresh);
    saveAccountState(sessionId, fresh);
  }, []);

  const exportData = useCallback(() => {
    return JSON.stringify({ app: 'xuehui', exportedAt: new Date().toISOString(), state }, null, 2);
  }, [state]);

  const importData = useCallback((json: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(json);
      const candidate = parsed?.state ?? parsed;
      if (!candidate || typeof candidate !== 'object' || !candidate.progress || typeof candidate.progress !== 'object') {
        return { ok: false, error: '文件格式不正确：缺少学习进度数据。' };
      }
      const next = sanitizeState({ ...candidate, onboarded: true });
      setState(next);
      saveAccountState(sessionId, next);
      return { ok: true };
    } catch {
      return { ok: false, error: '无法解析该文件，请选择由学汇导出的 JSON 备份。' };
    }
  }, [sessionId]);

  const value = useMemo<StoreValue>(
    () => ({
      state,
      completeOnboarding,
      setStageGrade,
      setNickname,
      toggleFavorite,
      recordStudy,
      markCompleted,
      setNote,
      submitExercise,
      updateSettings,
      resetAll,
      account,
      accounts,
      syncAdapters,
      registerAccount,
      loginAccount,
      logoutAccount,
      exportData,
      importData,
    }),
    [state, completeOnboarding, setStageGrade, setNickname, toggleFavorite, recordStudy, markCompleted, setNote, submitExercise, updateSettings, resetAll, account, accounts, registerAccount, loginAccount, logoutAccount, exportData, importData],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
