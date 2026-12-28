import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Filter, RotateCcw, Search, SearchX, SlidersHorizontal, X } from 'lucide-react';
import { allCourses, gradesForStage, getStage, stages, subjectsForStage } from '../content';
import { useStore } from '../store';
import type { Route } from '../types';
import { CourseCard } from '../components/CourseCard';

interface Props {
  route: Extract<Route, { name: 'courses' }>;
  navigate: (route: Route) => void;
}

type SortKey = 'recommended' | 'duration' | 'grade';

const STAGE_ORDER = ['primary', 'junior', 'senior', 'university', 'skills'];

export function CoursesPage({ route, navigate }: Props) {
  const { state, toggleFavorite } = useStore();
  const [stageId, setStageId] = useState(route.stageId ?? '');
  const [gradeId, setGradeId] = useState(route.gradeId ?? '');
  const [subjectId, setSubjectId] = useState(route.subjectId ?? '');
  const [query, setQuery] = useState(route.q ?? '');
  const [sort, setSort] = useState<SortKey>('recommended');

  useEffect(() => {
    setStageId(route.stageId ?? '');
    setGradeId(route.gradeId ?? '');
    setSubjectId(route.subjectId ?? '');
    setQuery(route.q ?? '');
  }, [route]);

  const stage = getStage(stageId);

  const chooseStage = (id: string) => {
    setStageId(id);
    setGradeId('');
    setSubjectId('');
  };

  const chooseGrade = (id: string) => {
    setGradeId(id);
    const allowed = new Set(subjectsForStage(stageId || undefined, id || undefined).map((s) => s.id));
    if (subjectId && !allowed.has(subjectId)) setSubjectId('');
  };

  const subjectOptions = useMemo(() => subjectsForStage(stageId || undefined, gradeId || undefined), [stageId, gradeId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allCourses.filter((c) => {
      if (stageId && c.stageId !== stageId) return false;
      if (gradeId && c.gradeId !== gradeId) return false;
      if (subjectId && c.subjectId !== subjectId) return false;
      if (q) {
        const hay = [c.title, c.subtitle, c.subjectName, c.gradeName, c.stageName, c.level, ...c.tags, c.intro].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const sorted = [...list];
    if (sort === 'duration') sorted.sort((a, b) => a.totalDuration - b.totalDuration);
    else if (sort === 'grade') sorted.sort((a, b) => STAGE_ORDER.indexOf(a.stageId) - STAGE_ORDER.indexOf(b.stageId));
    else sorted.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    return sorted;
  }, [stageId, gradeId, subjectId, query, sort]);

  const activeFilterCount = [stageId, gradeId, subjectId, query.trim()].filter(Boolean).length;
  const gradeOptions = stageId ? gradesForStage(stageId) : [];

  const clearAll = () => {
    setStageId('');
    setGradeId('');
    setSubjectId('');
    setQuery('');
    setSort('recommended');
    navigate({ name: 'courses' });
  };

  const openCourse = (id: string) => navigate({ name: 'course', id });

  return (
    <div className="courses-page">
      <header className="page-head">
        <div>
          <span className="eyebrow">课程中心</span>
          <h1>找到适合现在的那门课</h1>
          <p>按学段、年级、科目逐层筛选。所有课程都在学汇内学习，不跳转外部网站。</p>
        </div>
        <div className="page-head-badge">
          <Filter size={16} />
          <span>共 {allCourses.length} 门课程</span>
        </div>
      </header>

      <section className="filter-panel">
        <div className="filter-row">
          <span className="filter-label">学段</span>
          <div className="chip-row">
            <button type="button" className={`chip ${stageId === '' ? 'is-active' : ''}`} onClick={() => chooseStage('')}>
              全部
            </button>
            {stages.map((s) => (
              <button key={s.id} type="button" className={`chip ${stageId === s.id ? 'is-active' : ''}`} onClick={() => chooseStage(s.id)}>
                {s.name}
                <em>{allCourses.filter((c) => c.stageId === s.id).length}</em>
              </button>
            ))}
          </div>
        </div>

        {stageId && (
          <div className="filter-row">
            <span className="filter-label">年级</span>
            <div className="chip-row">
              <button type="button" className={`chip ${gradeId === '' ? 'is-active' : ''}`} onClick={() => chooseGrade('')}>
                全部年级
              </button>
              {gradeOptions.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`chip ${gradeId === g.id ? 'is-active' : ''} ${g.count === 0 ? 'chip-empty' : ''}`}
                  onClick={() => chooseGrade(g.id)}
                >
                  {g.name}
                  <em>{g.count}</em>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="filter-row">
          <span className="filter-label">科目</span>
          <div className="chip-row">
            <button type="button" className={`chip ${subjectId === '' ? 'is-active' : ''}`} onClick={() => setSubjectId('')}>
              全部科目
            </button>
            {subjectOptions.map((s) => (
              <button key={s.id} type="button" className={`chip ${subjectId === s.id ? 'is-active' : ''}`} onClick={() => setSubjectId(s.id)}>
                {s.name}
              </button>
            ))}
          </div>
        </div>

        <div className="filter-toolbar">
          <div className="filter-search">
            <Search size={17} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="在当前范围内搜索课程或知识点" aria-label="筛选课程" />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="清空关键词">
                <X size={15} />
              </button>
            )}
          </div>
          <div className="filter-sort">
            <SlidersHorizontal size={16} />
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="排序方式">
              <option value="recommended">推荐优先</option>
              <option value="duration">课时从短到长</option>
              <option value="grade">按学段顺序</option>
            </select>
          </div>
          {activeFilterCount > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearAll}>
              <RotateCcw size={14} /> 清除筛选
            </button>
          )}
        </div>
      </section>

      <div className="result-head">
        <div>
          <strong>{filtered.length}</strong> 门课程
          {stage && <span> · {stage.name}{gradeId ? ` · ${gradeOptions.find((g) => g.id === gradeId)?.name ?? ''}` : ''}</span>}
          {query.trim() && <span> · 关键词「{query.trim()}」</span>}
        </div>
        {activeFilterCount > 0 && (
          <div className="result-chips">
            {stage && <button type="button" className="active-chip" onClick={() => chooseStage('')}>{stage.name} <X size={12} /></button>}
            {gradeId && <button type="button" className="active-chip" onClick={() => chooseGrade('')}>{gradeOptions.find((g) => g.id === gradeId)?.name} <X size={12} /></button>}
            {subjectId && <button type="button" className="active-chip" onClick={() => setSubjectId('')}>{subjectOptions.find((s) => s.id === subjectId)?.name ?? '科目'} <X size={12} /></button>}
            {query.trim() && <button type="button" className="active-chip" onClick={() => setQuery('')}>「{query.trim()}」 <X size={12} /></button>}
          </div>
        )}
      </div>

      {filtered.length > 0 ? (
        <div className="course-grid course-grid-3">
          {filtered.map((c) => (
            <CourseCard key={c.id} course={c} state={state} onOpen={openCourse} onToggleFavorite={toggleFavorite} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <span className="empty-icon"><SearchX size={30} /></span>
          <h3>这个范围里暂时没有课程</h3>
          <p>
            {gradeId
              ? '当前年级的课程还在补充中。可以先查看本学段其他年级的课程，或者清除筛选看看全部内容。'
              : '换个关键词，或清除部分筛选条件再试试。'}
          </p>
          <div className="empty-actions">
            {stageId && gradeId && (
              <button type="button" className="btn btn-primary" onClick={() => { setGradeId(''); setSubjectId(''); }}>
                查看{stage?.name}全部课程 <ArrowRight size={16} />
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={clearAll}>
              清除全部筛选
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
