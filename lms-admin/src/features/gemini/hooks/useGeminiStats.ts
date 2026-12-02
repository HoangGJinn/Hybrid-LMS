import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { geminiService } from '../api/gemini.service';

export const geminiKeys = { stats: (days: number) => ['gemini', 'stats', days] as const };

export const useGeminiStats = (days: number, refetchInterval: number | false) =>
  useQuery({
    queryKey: geminiKeys.stats(days),
    queryFn: () => geminiService.getStats(days),
    refetchInterval,
    placeholderData: keepPreviousData,
  });
