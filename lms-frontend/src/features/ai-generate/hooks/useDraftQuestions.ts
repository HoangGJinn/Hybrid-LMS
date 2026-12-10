import { useQuery } from '@tanstack/react-query';
import { aiGenerateService } from '../api/ai-generate.service';
import { aiGenerateKeys } from '../api/queryKeys';

/** Draft questions of a finished job that still wait for the lecturer's review. */
export const useDraftQuestions = (jobId: string | null, enabled: boolean) =>
  useQuery({
    queryKey: aiGenerateKeys.drafts(jobId ?? ''),
    queryFn: () => aiGenerateService.getDrafts(jobId as string),
    enabled: enabled && jobId !== null,
  });
