import { useMutation, useQueryClient } from '@tanstack/react-query';
import { quizService } from '../api/quiz.service';
import { quizKeys } from '../api/queryKeys';
import type { StartReviewRequest } from '../types/review.types';

/** Creates a mixed review quiz for a class. The new quiz is cached, so its page opens without another request. */
export const useStartReview = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (req: StartReviewRequest) => quizService.startReview(req),
    onSuccess: (quiz) => {
      queryClient.setQueryData(quizKeys.detail(quiz.id), quiz);
    },
  });
};