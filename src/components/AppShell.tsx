import React, { useEffect, useState } from 'react';
import { BarChart3, BookOpenCheck, ChevronDown, Flame, GraduationCap, Heart, Home, Library, Search, Settings } from 'lucide-react';
import type { Route } from '../types';
import { useStore } from '../store';
import { findStageOfGrade, getGradeName, getStage, providers } from '../content';
import { calcStreak } from '../lib/progress';
import { Logo } from './Logo';
import { GradePickerModal } from './GradePickerModal';

interface AppShellProps {
  route: Route;
  navigate: (route: Route) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { key: Route['name']; label: string; icon: typeof Home; hash: string }[] = [
  { key: 'home', label: '首页', icon: Home, hash: '#/home' },
  { key: 'courses', label: '课程中心', icon: Library, hash: '#/courses' },
  { key: 'learning', label: '我的学习', icon: BookOpenCheck, hash: '#/learning' },
  { key: 'report', label: '学习报告', icon: BarChart3, hash: '#/report' },
  { key: 'favorites', label: '我的收藏', icon: Heart, hash: '#/favorites' },
  { key: 'settings', label: '设置与更新', icon: Settings, hash: '#/settings' },
];

const MOBILE_NAV: { key: Route['name']; label: string; icon: typeof Home; hash: string }[] = [
  { key: 'home', label: '首页', icon: Home, hash: '#/home' },
  { key: 'courses', label: '课程', icon: Library, hash: '#/courses' },
  { key: 'learning', label: '学习', icon: BookOpenCheck, hash: '#/learning' },
  { key: 'favorites', label: '收藏', icon: Heart, hash: '#/favorites' },
  { key: 'settings', label: '设置', icon: Settings, hash: '#/settings' },
];

export function AppShell({ route, navigate, children }: AppShellProps) {
  const { state, setStageGrade } = useStore();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState(route.name === 'courses' ? route.q ?? '' : '');

  useEffect(() => {
    setQuery(route.name === 'courses' ? route.q ?? '' : '');
  }, [route]);

  const activeKey: Route['name'] =
    route.name === 'course' || route.name === 'player' ? (route.name === 'player' ? 'learning' : 'courses') : route.name;
  const stage = getStage(state.stageId) ?? findStageOfGrade(state.gradeId);
  const gradeName = getGradeName(state.gradeId);
  const streak = calcStreak(state.activity);
  const enabledProvider = providers.find((p) => p.enabled);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    navigate({ name: 'courses', q: q || undefined });
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button type="button" className="sidebar-brand" onClick={() => navigate({ name: 'home' })} aria-label="学汇首页">
          <Logo light size={42} />
        </button>
        <p className="sidebar-tagline">把想学的，一次找齐</p>

        <nav className="sidebar-nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeKey === item.key;
            return (
              <a
                key={item.key}
                href={item.hash}
                className={`nav-item ${active ? 'is-active' : ''}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ name: item.key } as Route);
                }}
              >
                <Icon size={19} strokeWidth={active ? 2.3 : 1.9} />
                <span>{item.label}</span>
                {item.key === 'favorites' && state.favorites.length > 0 && <em>{state.favorites.length}</em>}
              </a>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <button type="button" className="sidebar-grade" onClick={() => setPickerOpen(true)}>
            <span className="sidebar-grade-icon">
              <GraduationCap size={19} />
            </span>
            <span className="sidebar-grade-text">
              <small>当前学段</small>
              <strong>
                {stage?.name} · {gradeName}
              </strong>
            </span>
            <ChevronDown size={16} />
          </button>
          <div className="sidebar-source">
            <span className="dot" />
            <div>
              <strong>{enabledProvider?.label ?? '未启用内容源'}</strong>
              <small>本地打包 · 国内直连无跳转</small>
            </div>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-mobile-brand">
            <Logo size={34} />
          </div>
          <form className="topbar-search" onSubmit={submitSearch} role="search">
            <Search size={18} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索课程、年级或知识点，例如「函数」「Python」"
              aria-label="搜索课程"
            />
            {query && (
              <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="清空搜索">
                ×
              </button>
            )}
          </form>
          <div className="topbar-actions">
            <button type="button" className="grade-pill" onClick={() => setPickerOpen(true)}>
              <GraduationCap size={17} />
              <span>{stage?.name} · {gradeName}</span>
              <ChevronDown size={14} />
            </button>
            <a
              href="#/report"
              className="streak-pill"
              onClick={(e) => {
                e.preventDefault();
                navigate({ name: 'report' });
              }}
              title="连续学习天数"
            >
              <Flame size={16} />
              <span>{streak > 0 ? `连续 ${streak} 天` : '今天开始学习'}</span>
            </a>
            <button type="button" className="avatar-btn" onClick={() => navigate({ name: 'settings' })} aria-label="个人设置">
              {state.nickname.slice(0, 1)}
            </button>
          </div>
        </header>

        <main className={`page-container page-${route.name}`}>{children}</main>
      </div>

      <nav className="mobile-nav" aria-label="移动端导航">
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeKey === item.key;
          return (
            <a
              key={item.key}
              href={item.hash}
              className={`mobile-nav-item ${active ? 'is-active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                navigate({ name: item.key } as Route);
              }}
            >
              <Icon size={21} strokeWidth={active ? 2.4 : 1.9} />
              <span>{item.label}</span>
            </a>
          );
        })}
      </nav>

      <GradePickerModal
        open={pickerOpen}
        state={state}
        onClose={() => setPickerOpen(false)}
        onConfirm={(stageId, gradeId) => setStageGrade(stageId, gradeId)}
      />
    </div>
  );
}
