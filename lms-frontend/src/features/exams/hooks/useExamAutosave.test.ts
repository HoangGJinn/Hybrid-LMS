import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { examService } from '../api/exam.service';
import {
  buildSubmitPayload,
  getQuestionAnswerState,
  hasAnyDraftContent,
  useExamAutosave,
} from './useExamAutosave';
import type { StudentExamQuestion } from '../types/exams.types';

vi.mock('../api/exam.service', () => ({
  examService: {
    saveAttemptAnswers: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    info: vi.fn(),
    error: vi.fn(),
    success: vi.fn(),
  },
}));

describe('useExamAutosave helpers', () => {
  const singleMcq: StudentExamQuestion = {
    id: 'q-single',
    type: 'MULTIPLE_CHOICE',
    correctCount: 1,
    content: '1+1?',
    orderIndex: 0,
    options: [
      { id: 'o-1', content: '2' },
      { id: 'o-2', content: '3' },
    ],
  };

  const multiMcq: StudentExamQuestion = {
    id: 'q-multi',
    type: 'MULTIPLE_CHOICE',
    correctCount: 2,
    content: 'Primes?',
    orderIndex: 1,
    options: [
      { id: 'm-1', content: '2' },
      { id: 'm-2', content: '4' },
      { id: 'm-3', content: '5' },
    ],
  };

  const fibQuestion: StudentExamQuestion = {
    id: 'q-fib',
    type: 'FILL_IN_THE_BLANK',
    correctCount: 2,
    content: 'Capital of {{1}} is {{2}}.',
    orderIndex: 2,
    options: [],
  };

  it('computes UNANSWERED, PARTIAL, and ANSWERED states accurately for all question types', () => {
    expect(getQuestionAnswerState(singleMcq, undefined)).toBe('UNANSWERED');
    expect(
      getQuestionAnswerState(singleMcq, { optionIds: ['o-1'], textAnswers: [] }),
    ).toBe('ANSWERED');

    expect(getQuestionAnswerState(multiMcq, undefined)).toBe('UNANSWERED');
    expect(
      getQuestionAnswerState(multiMcq, { optionIds: ['m-1'], textAnswers: [] }),
    ).toBe('PARTIAL');
    expect(
      getQuestionAnswerState(multiMcq, {
        optionIds: ['m-1', 'm-3'],
        textAnswers: [],
      }),
    ).toBe('ANSWERED');

    expect(getQuestionAnswerState(fibQuestion, undefined)).toBe('UNANSWERED');
    expect(
      getQuestionAnswerState(fibQuestion, {
        optionIds: [],
        textAnswers: ['Vietnam', '   '],
      }),
    ).toBe('PARTIAL');
    expect(
      getQuestionAnswerState(fibQuestion, {
        optionIds: [],
        textAnswers: ['Vietnam', 'Hanoi'],
      }),
    ).toBe('ANSWERED');
  });

  it('detects whether a draft contains any input', () => {
    expect(hasAnyDraftContent(undefined)).toBe(false);
    expect(hasAnyDraftContent({ optionIds: [], textAnswers: ['   '] })).toBe(
      false,
    );
    expect(hasAnyDraftContent({ optionIds: ['o-1'], textAnswers: [] })).toBe(
      true,
    );
    expect(hasAnyDraftContent({ optionIds: [], textAnswers: ['Hanoi'] })).toBe(
      true,
    );
  });

  it('builds submit payloads tailored to single-choice, multi-select, and FIB questions', () => {
    const payload = buildSubmitPayload([singleMcq, multiMcq, fibQuestion], {
      'q-single': { optionIds: ['o-1'], textAnswers: [] },
      'q-multi': { optionIds: ['m-1', 'm-3'], textAnswers: [] },
      'q-fib': { optionIds: [], textAnswers: ['Vietnam', 'Hanoi'] },
    });

    expect(payload).toEqual([
      { questionId: 'q-single', optionId: 'o-1', optionIds: ['o-1'] },
      { questionId: 'q-multi', optionIds: ['m-1', 'm-3'] },
      { questionId: 'q-fib', textAnswers: ['Vietnam', 'Hanoi'] },
    ]);
  });
});

describe('useExamAutosave fault-tolerance lifecycle (NFR 2.3.3.2)', () => {
  const mockedSaveAttemptAnswers = vi.mocked(examService.saveAttemptAnswers);
  const mockedToastInfo = vi.mocked(toast.info);

  const singleMcq: StudentExamQuestion = {
    id: 'q-single',
    type: 'MULTIPLE_CHOICE',
    correctCount: 1,
    content: '1+1?',
    orderIndex: 0,
    options: [
      { id: 'o-1', content: '2' },
      { id: 'o-2', content: '3' },
    ],
  };

  const fibQuestion: StudentExamQuestion = {
    id: 'q-fib',
    type: 'FILL_IN_THE_BLANK',
    correctCount: 2,
    content: '{{1}} stores {{2}}',
    orderIndex: 1,
    options: [],
  };

  const baseNowIso = '2026-12-07T03:00:00.000Z';
  const baseDeadlineIso = '2026-12-07T04:00:00.000Z';

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(baseNowIso));
    localStorage.clear();
    mockedSaveAttemptAnswers.mockReset();
    mockedToastInfo.mockReset();
    mockedSaveAttemptAnswers.mockResolvedValue({
      savedQuestionIds: [],
      savedAt: baseNowIso,
      deadline: baseDeadlineIso,
      serverNow: baseNowIso,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('persists MCQ selection to localStorage immediately without firing an immediate API call', () => {
    const { result } = renderHook(() =>
      useExamAutosave({
        sessionId: 'session-nfr-1',
        questions: [singleMcq, fibQuestion],
        initialSavedAnswers: {},
        initialDeadlineIso: baseDeadlineIso,
        initialServerNowIso: baseNowIso,
      }),
    );

    act(() => {
      result.current.selectSingleOption('q-single', 'o-1');
    });

    expect(result.current.dirtyQuestionIds.has('q-single')).toBe(true);
    expect(mockedSaveAttemptAnswers).not.toHaveBeenCalled();

    const stored = JSON.parse(
      localStorage.getItem('exam-draft-session-nfr-1-v2') ?? '{}',
    ) as Record<string, { optionIds: string[]; textAnswers: string[] }>;
    expect(stored['q-single']).toEqual({
      optionIds: ['o-1'],
      textAnswers: [],
    });
  });

  it('debounces fill-in-the-blank typing for exactly 600 ms before batching one server save', async () => {
    const { result } = renderHook(() =>
      useExamAutosave({
        sessionId: 'session-nfr-1',
        questions: [singleMcq, fibQuestion],
        initialSavedAnswers: {},
        initialDeadlineIso: baseDeadlineIso,
        initialServerNowIso: baseNowIso,
      }),
    );

    act(() => {
      result.current.updateBlankText('q-fib', 0, 'D', 2);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    act(() => {
      result.current.updateBlankText('q-fib', 0, 'Da', 2);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    act(() => {
      result.current.updateBlankText('q-fib', 0, 'Database', 2);
    });

    const storedMidTyping = JSON.parse(
      localStorage.getItem('exam-draft-session-nfr-1-v2') ?? '{}',
    ) as Record<string, { optionIds: string[]; textAnswers: string[] }>;
    expect(storedMidTyping['q-fib']?.textAnswers).toEqual(['Database', '']);

    // 599 ms after the final keystroke: debounce has not fired yet
    await act(async () => {
      await vi.advanceTimersByTimeAsync(599);
    });
    const nonEmptyBefore600 = mockedSaveAttemptAnswers.mock.calls.filter(
      ([, batch]) => batch.length > 0,
    );
    expect(nonEmptyBefore600).toHaveLength(0);

    // Reaching 600 ms flushes exactly 1 batch save with the final typed value
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    const nonEmptyAt600 = mockedSaveAttemptAnswers.mock.calls.filter(
      ([, batch]) => batch.length > 0,
    );
    expect(nonEmptyAt600).toHaveLength(1);
    expect(nonEmptyAt600[0]).toEqual([
      'session-nfr-1',
      [{ questionId: 'q-fib', textAnswers: ['Database', ''] }],
    ]);
    expect(result.current.dirtyQuestionIds.has('q-fib')).toBe(false);
    expect(result.current.savedQuestionIds.has('q-fib')).toBe(true);
  });

  it('batches dirty MCQ answers every 60 seconds', async () => {
    const { result } = renderHook(() =>
      useExamAutosave({
        sessionId: 'session-nfr-1',
        questions: [singleMcq, fibQuestion],
        initialSavedAnswers: {},
        initialDeadlineIso: baseDeadlineIso,
        initialServerNowIso: baseNowIso,
      }),
    );

    act(() => {
      result.current.selectSingleOption('q-single', 'o-1');
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(59_999);
    });
    expect(
      mockedSaveAttemptAnswers.mock.calls.filter(([, b]) => b.length > 0),
    ).toHaveLength(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    const batchCalls = mockedSaveAttemptAnswers.mock.calls.filter(
      ([, b]) => b.length > 0,
    );
    expect(batchCalls).toHaveLength(1);
    expect(batchCalls[0]).toEqual([
      'session-nfr-1',
      [{ questionId: 'q-single', optionId: 'o-1', optionIds: ['o-1'] }],
    ]);
    expect(result.current.savedQuestionIds.has('q-single')).toBe(true);
  });

  it('syncs server deadline every 15 seconds and applies lecturer schedule extensions', async () => {
    const extendedDeadlineIso = '2026-12-07T04:10:00.000Z';
    mockedSaveAttemptAnswers.mockResolvedValue({
      savedQuestionIds: [],
      savedAt: '2026-12-07T03:00:15.000Z',
      deadline: extendedDeadlineIso,
      serverNow: '2026-12-07T03:00:15.000Z',
    });

    const { result } = renderHook(() =>
      useExamAutosave({
        sessionId: 'session-nfr-1',
        questions: [singleMcq],
        initialSavedAnswers: {},
        initialDeadlineIso: baseDeadlineIso,
        initialServerNowIso: baseNowIso,
      }),
    );

    const initialDeadlineMs = result.current.deadlineMs;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });

    expect(mockedSaveAttemptAnswers).toHaveBeenCalledWith('session-nfr-1', []);
    expect(result.current.deadlineMs).toBeGreaterThan(initialDeadlineMs);
    expect(mockedToastInfo).toHaveBeenCalledWith(
      'Exam time extended by 10 minutes!',
      expect.objectContaining({
        id: `deadline-extended-${new Date(extendedDeadlineIso).getTime()}`,
      }),
    );
  });

  it('preserves local draft across offline failure + page reload and resyncs automatically on online', async () => {
    mockedSaveAttemptAnswers.mockRejectedValueOnce(new Error('Network Error'));

    const firstMount = renderHook(() =>
      useExamAutosave({
        sessionId: 'session-nfr-1',
        questions: [singleMcq],
        initialSavedAnswers: {},
        initialDeadlineIso: baseDeadlineIso,
        initialServerNowIso: baseNowIso,
      }),
    );

    act(() => {
      firstMount.result.current.selectSingleOption('q-single', 'o-1');
    });

    await act(async () => {
      const ok = await firstMount.result.current.flushDirty();
      expect(ok).toBe(false);
    });

    expect(firstMount.result.current.isOfflineError).toBe(true);
    expect(firstMount.result.current.dirtyQuestionIds.has('q-single')).toBe(
      true,
    );

    // Simulate page reload (F5) while server has no saved answers yet
    firstMount.unmount();
    mockedSaveAttemptAnswers.mockReset();
    mockedSaveAttemptAnswers.mockRejectedValueOnce(new Error('Still offline'));

    const reloadedMount = renderHook(() =>
      useExamAutosave({
        sessionId: 'session-nfr-1',
        questions: [singleMcq],
        initialSavedAnswers: {},
        initialDeadlineIso: baseDeadlineIso,
        initialServerNowIso: baseNowIso,
      }),
    );

    expect(reloadedMount.result.current.draftAnswers['q-single']).toEqual({
      optionIds: ['o-1'],
      textAnswers: [],
    });

    await act(async () => {
      await Promise.resolve();
    });
    expect(reloadedMount.result.current.isOfflineError).toBe(true);

    // Network recovers -> online event automatically resyncs pending draft
    mockedSaveAttemptAnswers.mockResolvedValue({
      savedQuestionIds: [],
      savedAt: baseNowIso,
      deadline: baseDeadlineIso,
      serverNow: baseNowIso,
    });

    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(reloadedMount.result.current.isOfflineError).toBe(false);
    expect(reloadedMount.result.current.dirtyQuestionIds.has('q-single')).toBe(
      false,
    );
    expect(reloadedMount.result.current.savedQuestionIds.has('q-single')).toBe(
      true,
    );
  });
});
