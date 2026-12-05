import { describe, expect, it, vi } from 'vitest';

vi.mock('@core/config/env', () => ({ USE_MOCK: true, API_BASE_URL: '' }));
vi.mock('@core/mocks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/mocks')>()),
  delay: <T,>(value: T) => Promise.resolve(value),
}));

const { quizService } = await import('./quiz.service');

const startQuiz = () => quizService.start({ classId: 'c', documentId: 'd' });

describe('quizService (mock mode)', () => {
  it('hides every answer until a question is answered', async () => {
    const quiz = await startQuiz();
    expect(quiz.status).toBe('IN_PROGRESS');
    expect(quiz.questions.length).toBeGreaterThan(10);
    for (const q of quiz.questions) {
      expect(q.correctOptionId).toBeNull();
      expect(q.explanation).toBeNull();
    }
  });

  it('grades one question right away and reveals only that question', async () => {
    const quiz = await startQuiz();
    const [first, second] = quiz.questions;
    const graded = await quizService.answer(quiz.id, {
      questionId: first.id,
      optionId: first.options[0].id,
    });
    expect(graded.correctOptionId).not.toBeNull();
    expect(graded.isCorrect).toBe(graded.selectedOptionId === graded.correctOptionId);
    const reopened = await quizService.getQuiz(quiz.id);
    expect(reopened?.answeredCount).toBe(1);
    expect(reopened?.questions.find((q) => q.id === second.id)?.correctOptionId).toBeNull();
  });

  it('does not allow answering the same question twice', async () => {
    const quiz = await startQuiz();
    const [first] = quiz.questions;
    const answer = { questionId: first.id, optionId: first.options[0].id };
    await quizService.answer(quiz.id, answer);
    await expect(quizService.answer(quiz.id, answer)).rejects.toThrow();
  });

  it('finishing scores the quiz, counts skipped questions as wrong and locks it', async () => {
    const quiz = await startQuiz();
    const [first] = quiz.questions;
    await quizService.answer(quiz.id, { questionId: first.id, optionId: first.options[0].id });
    const finished = await quizService.finish(quiz.id);
    expect(finished.status).toBe('EVALUATED');
    expect(finished.score).toBeLessThanOrEqual(10);
    expect(finished.questions.every((q) => q.correctOptionId !== null)).toBe(true);
    expect(finished.questions.slice(1).every((q) => q.isCorrect === false)).toBe(true);
    await expect(quizService.finish(quiz.id)).rejects.toThrow();
  });
  it('asks the student to practise more until enough questions are answered', async () => {
    const quiz = await startQuiz();
    expect((await quizService.getFeedback(quiz.id)).status).toBe('INSUFFICIENT');
    for (const q of quiz.questions.slice(0, 10)) {
      await quizService.answer(quiz.id, { questionId: q.id, optionId: q.options[0].id });
    }
    const feedback = await quizService.getFeedback(quiz.id);
    expect(feedback.status).toBe('READY');
    expect(feedback.feedbacks).toHaveLength(1);
  });
});
