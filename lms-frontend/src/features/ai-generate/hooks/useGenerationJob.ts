import { useQuery } from '@tanstack/react-query';
import { aiGenerateService } from '../api/ai-generate.service';
import { aiGenerateKeys } from '../api/queryKeys';

const POLL_INTERVAL_MS = 3000;

/** Follows one generation job, refetching every few seconds until it is COMPLETED or FAILED. */
export const useGenerationJob = (jobId: string | null) =>
  useQuery({
    queryKey: aiGenerateKeys.job(jobId ?? ''),
    queryFn: () => aiGenerateService.getJob(jobId as string),
    enabled: jobId !== null,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'PENDING' || status === 'PROCESSING' ? POLL_INTERVAL_MS : false;
    },
  });
