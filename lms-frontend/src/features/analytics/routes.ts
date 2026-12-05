import type { RouteObject } from 'react-router';
import { lazyPage } from '@core/router/lazyPage';
import { crumb } from '@core/router/route-handle';
import { ClassCrumb } from './components/ClassCrumb';

export const analyticsRoute: RouteObject = {
  path: 'analytics',
  ...crumb('Analytics'),
  children: [
    {
      index: true,
      ...lazyPage(() => import('./views/AnalyticsOverviewPage')),
    },
    {
      path: ':classId',
      ...crumb(ClassCrumb),
      ...lazyPage(() => import('./views/ClassAnalyticsPage')),
    },
  ],
};
