import { useMutation, useQueryClient } from '@tanstack/react-query';
import { masteryKeys } from '@features/mastery';
import { quizService } from '../api/quiz.service';
import { quizKeys } from '../api/queryKeys';
import type { QuizAnswer, QuizSession } from '../types/quizzes.types';

/** Answers one question. The graded question replaces the old one in the cached quiz, so the page updates by itself. */
export const useAnswerQuestion = (quizId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (answer: QuizAnswer) => quizService.answer(quizId, answer),
    onSuccess: (graded) => {
      queryClient.setQueryData<QuizSession | null>(quizKeys.detail(quizId), (quiz) => {
        if (!quiz) return quiz;
        const questions = quiz.questions.map((q) => (q.id === graded.id ? graded : q));
        return {
          ...quiz,
          questions,
          answeredCount: questions.filter((q) => q.selectedOptionId !== null).length,
          correctCount: questions.filter((q) => q.isCorrect).length,
        };
      });
      // Every answer moves the topic's mastery, so refresh it in the background.
      // Không return: nếu không, nút "Checking…" phải chờ cả lần refetch mastery.
      void queryClient.invalidateQueries({ queryKey: masteryKeys.all });
    },
  });
};
