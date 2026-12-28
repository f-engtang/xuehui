import type { Route } from '../types';

export function routeToHash(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/home';
    case 'courses': {
      const params = new URLSearchParams();
      if (route.stageId) params.set('stage', route.stageId);
      if (route.gradeId) params.set('grade', route.gradeId);
      if (route.subjectId) params.set('subject', route.subjectId);
      if (route.q) params.set('q', route.q);
      const qs = params.toString();
      return `#/courses${qs ? `?${qs}` : ''}`;
    }
    case 'course':
      return `#/course/${encodeURIComponent(route.id)}`;
    case 'player':
      return `#/player/${encodeURIComponent(route.courseId)}${route.lessonId ? `?lesson=${encodeURIComponent(route.lessonId)}` : ''}`;
    case 'learning':
      return '#/learning';
    case 'report':
      return '#/report';
    case 'favorites':
      return '#/favorites';
    case 'settings':
      return '#/settings';
    default:
      return '#/home';
  }
}

export function parseHash(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = clean.split('?');
  const segments = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
  const params = new URLSearchParams(queryPart);
  const head = segments[0] || 'home';
  if (head === 'courses') {
    return {
      name: 'courses',
      stageId: params.get('stage') || undefined,
      gradeId: params.get('grade') || undefined,
      subjectId: params.get('subject') || undefined,
      q: params.get('q') || undefined,
    };
  }
  if (head === 'course' && segments[1]) return { name: 'course', id: segments[1] };
  if (head === 'player' && segments[1]) return { name: 'player', courseId: segments[1], lessonId: params.get('lesson') || undefined };
  if (head === 'learning') return { name: 'learning' };
  if (head === 'report') return { name: 'report' };
  if (head === 'favorites') return { name: 'favorites' };
  if (head === 'settings') return { name: 'settings' };
  return { name: 'home' };
}

export function currentRoute(): Route {
  return parseHash(window.location.hash || '#/home');
}
