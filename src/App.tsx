import { useCallback, useEffect, useState } from 'react';
import { StoreProvider, useStore } from './store';
import type { Route } from './types';
import { currentRoute, routeToHash } from './lib/route';
import { AppShell } from './components/AppShell';
import { Onboarding } from './components/Onboarding';
import { HomePage } from './pages/Home';
import { CoursesPage } from './pages/Courses';
import { CourseDetailPage } from './pages/CourseDetail';
import { PlayerPage } from './pages/Player';
import { MyLearningPage } from './pages/MyLearning';
import { ReportPage } from './pages/Report';
import { FavoritesPage } from './pages/Favorites';
import { SettingsPage } from './pages/Settings';

function AppInner() {
  const { state } = useStore();
  const [route, setRoute] = useState<Route>(() => currentRoute());

  useEffect(() => {
    const onHash = () => {
      setRoute(currentRoute());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // 完成引导后进入首页：手机上用户通常已把引导页滑到底部点“开始学习”，这里把滚动位置复位到顶部
  useEffect(() => {
    if (state.onboarded) window.scrollTo({ top: 0, behavior: 'auto' });
  }, [state.onboarded]);

  const navigate = useCallback((next: Route) => {
    const hash = routeToHash(next);
    if (window.location.hash === hash) {
      setRoute(next);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.location.hash = hash;
    }
  }, []);

  if (!state.onboarded) {
    return (
      <Onboarding
        onDone={() => {
          if (!window.location.hash || window.location.hash === '#/') {
            window.location.hash = '#/home';
          }
        }}
      />
    );
  }

  let page: React.ReactNode;
  switch (route.name) {
    case 'courses':
      page = <CoursesPage route={route} navigate={navigate} />;
      break;
    case 'course':
      page = <CourseDetailPage id={route.id} navigate={navigate} />;
      break;
    case 'player':
      page = <PlayerPage courseId={route.courseId} lessonId={route.lessonId} navigate={navigate} />;
      break;
    case 'learning':
      page = <MyLearningPage navigate={navigate} />;
      break;
    case 'report':
      page = <ReportPage navigate={navigate} />;
      break;
    case 'favorites':
      page = <FavoritesPage navigate={navigate} />;
      break;
    case 'settings':
      page = <SettingsPage navigate={navigate} />;
      break;
    case 'home':
    default:
      page = <HomePage navigate={navigate} />;
  }

  return (
    <AppShell route={route} navigate={navigate}>
      {page}
    </AppShell>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppInner />
    </StoreProvider>
  );
}
