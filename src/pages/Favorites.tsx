import { Heart, ArrowRight } from 'lucide-react';
import { allCourses } from '../content';
import { useStore } from '../store';
import type { Route } from '../types';
import { CourseCard } from '../components/CourseCard';

export function FavoritesPage({ navigate }: { navigate: (route: Route) => void }) {
  const { state, toggleFavorite } = useStore();
  const list = state.favorites.map((id) => allCourses.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => Boolean(c));

  return (
    <div className="favorites-page">
      <header className="page-head">
        <div>
          <span className="eyebrow">我的收藏</span>
          <h1>想学但还没开始的课</h1>
          <p>在课程卡片或详情页点击心形按钮，就能把课程收在这里。</p>
        </div>
        <div className="page-head-badge">
          <Heart size={16} />
          <span>{list.length} 门收藏</span>
        </div>
      </header>

      {list.length > 0 ? (
        <div className="course-grid course-grid-3">
          {list.map((c) => (
            <CourseCard key={c.id} course={c} state={state} onOpen={(id) => navigate({ name: 'course', id })} onToggleFavorite={toggleFavorite} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <span className="empty-icon"><Heart size={30} /></span>
          <h3>还没有收藏课程</h3>
          <p>看到感兴趣的课，点一下卡片右上角的心形，就能在这里快速找到它。</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate({ name: 'courses' })}>
            去发现课程 <ArrowRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
