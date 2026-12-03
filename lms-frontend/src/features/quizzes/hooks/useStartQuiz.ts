// /** Số câu đã duyệt tối thiểu của một tài liệu để sinh viên được mở bài ôn tập (tránh quiz quá ít câu). */
// export const MIN_PRACTICE_QUESTIONS = 5;
// export const MAX_PRACTICE_QUESTIONS = 30;
// export const DEFAULT_PRACTICE_QUESTIONS = 10;
// /** Điểm quiz tính trên thang 10, làm tròn 2 chữ số. */
// export const QUIZ_SCORE_SCALE = 10;
// /** Số phiên gần nhất hiện trong trang tài liệu. */
// export const RECENT_SESSIONS_LIMIT = 10;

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