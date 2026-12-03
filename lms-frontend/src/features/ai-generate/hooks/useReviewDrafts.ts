import { useMutation, useQueryClient } from '@tanstack/react-query';
import { aiGenerateService } from '../api/ai-generate.service';
import { aiGenerateKeys } from '../api/queryKeys';
import type { ReviewDecision, UpdateQuestionRequest } from '../types/ai-generate.types';

/** Edit and approve/reject actions on drafts; both refresh the drafts still waiting and the question bank. */
export const useReviewDrafts = (jobId: string) => {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: aiGenerateKeys.drafts(jobId) }),
      queryClient.invalidateQueries({ queryKey: aiGenerateKeys.bankAll }),
    ]);
  const update = useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: UpdateQuestionRequest }) =>
      aiGenerateService.updateQuestion(id, changes),
    onSuccess: refresh,
  });
  const review = useMutation({
    mutationFn: ({ ids, decision }: { ids: string[]; decision: ReviewDecision }) =>
      aiGenerateService.reviewQuestions(ids, decision),
    onSuccess: refresh,
  });
  return { update, review };
};