import type { RouteObject } from 'react-router';
import { lazyPage } from '@core/router/lazyPage';
import { crumb } from '@core/router/route-handle';
import { DocumentQuestionsCrumb } from './components/DocumentQuestionsCrumb';

export const aiGeneratorRoute: RouteObject = {
  path: 'ai-generator',
  ...crumb('AI Assessment'),
  ...lazyPage(() => import('./views/AiGeneratorPage')),
};

/** Tab of a lecturer's class: the course's question bank. */
export const lecturerQuestionBankTabRoute: RouteObject = {
  path: 'question-bank',
  ...crumb('Question bank'),
  ...lazyPage(() => import('./views/LecturerQuestionBankPage')),
};

/** Standalone page below a lecturer's class: the document plus the questions generated from it. */
export const lecturerDocumentRoute: RouteObject = {
  path: 'documents/:docId',
  ...crumb(DocumentQuestionsCrumb),
  ...lazyPage(() => import('./views/LecturerDocumentPage')),
};
