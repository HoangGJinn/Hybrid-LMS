import type { RouteObject } from 'react-router';
import { lazyPage } from '@/core/router/lazyPage';
import { crumb } from '@/core/router/route-handle';

export const geminiRoute: RouteObject = {
  path: 'gemini',
  ...crumb('Gemini'),
  ...lazyPage(() => import('./views/GeminiPage')),
};
