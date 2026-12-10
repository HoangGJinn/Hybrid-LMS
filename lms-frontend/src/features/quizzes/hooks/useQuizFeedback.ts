import { useQuery, useQueryClient } from '@tanstack/react-query';
import { quizService } from '../api/quiz.service';
import { quizKeys } from '../api/queryKeys';

const POLL_INTERVAL_MS = 3000;
/** Stop asking after ~1 minute so a failed Gemini call does not keep the page polling forever. */
const MAX_POLLS = 20;

/**
 * Feedback of a finished quiz; polls while Gemini is still writing it. Enable it only once the quiz is finished.
 * `stalled` is true when polling gave up before the feedback arrived.
 */
export const useQuizFeedback = (quizId: string, enabled: boolean) => {
  const queryClient = useQueryClient();
  const queryKey = quizKeys.feedback(quizId);
  const query = useQuery({
    queryKey,
    queryFn: () => quizService.getFeedback(quizId),
    enabled: enabled && quizId !== '',
    refetchInterval: (q) =>
      q.state.data?.status === 'GENERATING' && q.state.dataUpdateCount < MAX_POLLS ? POLL_INTERVAL_MS : false,
  });
  const updates = queryClient.getQueryState(queryKey)?.dataUpdateCount ?? 0;
  const stalled = query.data?.status === 'GENERATING' && updates >= MAX_POLLS;
  return { ...query, stalled };
};
