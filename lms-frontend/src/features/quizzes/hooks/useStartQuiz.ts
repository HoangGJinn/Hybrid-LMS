import { useMutation, useQueryClient } from '@tanstack/react-query';
import { quizService } from '../api/quiz.service';
import { quizKeys } from '../api/queryKeys';
import type { StartQuizRequest } from '../types/quizzes.types';

/** Creates a practice quiz from a document. The new quiz is cached, so its page opens without another request. */
export const useStartQuiz = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (req: StartQuizRequest) => quizService.start(req),
    onSuccess: (quiz) => {
      queryClient.setQueryData(quizKeys.detail(quiz.id), quiz);
      return queryClient.invalidateQueries({ queryKey: quizKeys.practiceAll });
    },
  });
};