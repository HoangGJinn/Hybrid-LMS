import { useMutation, useQueryClient } from '@tanstack/react-query';
import { masteryKeys } from '@features/mastery';
import { roadmapKeys } from '@features/roadmap';
import { quizService } from '../api/quiz.service';
import { quizKeys } from '../api/queryKeys';

/** Ends the quiz, stores the scored quiz in the cache and refreshes what a quiz result changes. */
export const useFinishQuiz = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (quizId: string) => quizService.finish(quizId),
    onSuccess: (finished) => {
      queryClient.setQueryData(quizKeys.detail(finished.id), finished);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: quizKeys.practiceAll }),
        queryClient.invalidateQueries({ queryKey: masteryKeys.all }),
        queryClient.invalidateQueries({ queryKey: roadmapKeys.all }),
      ]);
    },
  });
};