import { get, post } from '@/core/api/http';
import type { GeminiKind, GeminiStats, GeminiTestResult } from '../types/gemini.types';

export const geminiService = {
  getStats: (days = 7): Promise<GeminiStats> => get<GeminiStats>('/api/admin/gemini/stats', { days }),
  runTest: (kind: GeminiKind): Promise<GeminiTestResult> =>
    post<GeminiTestResult>('/api/admin/gemini/test', { kind }),
};
