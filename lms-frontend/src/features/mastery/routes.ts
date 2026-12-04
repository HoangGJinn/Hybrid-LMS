// import type { RouteObject } from 'react-router';
// import { lazyPage } from '@core/router/lazyPage';
// import { crumb } from '@core/router/route-handle';

// export const masteryRoute: RouteObject = {
//   path: 'mastery',
//   ...crumb('Knowledge Mastery'),
//   ...lazyPage(() => import('./views/MasteryPage')),
// };

import type { RouteObject } from 'react-router';
import { lazyPage } from '@core/router/lazyPage';
import { crumb } from '@core/router/route-handle';

export const masteryRoute: RouteObject = {
  path: 'mastery',
  ...crumb('Knowledge Mastery'),
  ...lazyPage(() => import('./views/MasteryPage')),
};

/** "Competencies" tab of a lecturer's class (plugged into LecturerCourseLayout from router.tsx). */
export const lecturerCompetenciesTabRoute: RouteObject = {
  path: 'competencies',
  ...crumb('Competencies'),
  ...lazyPage(() => import('./views/ClassMasteryPage')),
};