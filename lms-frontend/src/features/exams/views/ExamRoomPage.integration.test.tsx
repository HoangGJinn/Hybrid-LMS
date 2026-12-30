import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { renderWithProviders } from '@/test/integration-helpers';
import { examService } from '../api/exam.service';
import type {
  ExamAttempt,
  ExamAttemptReview,
  StudentExamLobby,
} from '../types/exams.types';
import ExamRoomPage from './ExamRoomPage';

vi.mock('../api/exam.service', () => ({
  examService: {
    getStudentLobby: vi.fn(),
    startOrResumeAttempt: vi.fn(),
    saveAttemptAnswers: vi.fn(),
    submitSession: vi.fn(),
    getAttemptReview: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
  },
}));

const makeLobby = (overrides?: Partial<StudentExamLobby>): StudentExamLobby => {
  const now = Date.now();
  return {
    id: 'exam-1',
    classId: 'class-1',
    examName: 'Midterm Integration Exam',
    startTime: new Date(now - 60_000).toISOString(),
    endTime: new Date(now + 3_600_000).toISOString(),
    durationMinutes: 30,
    format: 'MULTIPLE_CHOICE',
    status: 'OPEN',
    questionCount: 2,
    maxAttempts: 2,
    showResults: true,
    shuffleQuestions: false,
    shuffleOptions: false,
    attemptsUsed: 0,
    bestScore: null,
    canStartNewAttempt: true,
    activeSessionId: null,
    attempts: [],
    serverNow: new Date(now).toISOString(),
    ...overrides,
  };
};

const makeAttempt = (overrides?: Partial<ExamAttempt>): ExamAttempt => {
  const now = Date.now();
  return {
    session: {
      id: 'session-1',
      examScheduleId: 'exam-1',
      attemptNumber: 1,
      status: 'IN_PROGRESS',
      startedAt: new Date(now).toISOString(),
      endedAt: null,
      submittedAt: null,
    },
    exam: {
      id: 'exam-1',
      classId: 'class-1',
      examName: 'Midterm Integration Exam',
      format: 'MULTIPLE_CHOICE',
      startTime: new Date(now - 60_000).toISOString(),
      endTime: new Date(now + 3_600_000).toISOString(),
      durationMinutes: 30,
      maxAttempts: 2,
      showResults: true,
    },
    deadline: new Date(now + 1_800_000).toISOString(),
    serverNow: new Date(now).toISOString(),
    questions: [
      {
        id: 'q1',
        type: 'MULTIPLE_CHOICE',
        correctCount: 1,
        content: 'What does HTTP 200 mean?',
        orderIndex: 0,
        options: [
          { id: 'q1-a', content: 'OK' },
          { id: 'q1-b', content: 'Not Found' },
        ],
      },
      {
        id: 'q2',
        type: 'MULTIPLE_CHOICE',
        correctCount: 1,
        content: 'Which layer tests UI end-to-end?',
        orderIndex: 1,
        options: [
          { id: 'q2-a', content: 'Playwright E2E' },
          { id: 'q2-b', content: 'CSS Linter' },
        ],
      },
    ],
    savedAnswers: {},
    savedMultiAnswers: {},
    savedTextAnswers: {},
    ...overrides,
  };
};

const renderExamRoom = () =>
  renderWithProviders(
    <Routes>
      <Route
        path="/student/courses/:courseId/exams/:examId"
        element={<ExamRoomPage />}
      />
    </Routes>,
    { initialEntries: ['/student/courses/class-1/exams/exam-1'] },
  );

describe('ExamRoomPage Integration (Lobby + ActiveAttemptRoom + Autosave + Palette + SubmitDialog)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
  });

  it('loads lobby, starts attempt, and restores pre-saved answers into QuestionPalette', async () => {
    const user = userEvent.setup();
    vi.mocked(examService.getStudentLobby).mockResolvedValue(makeLobby());
    vi.mocked(examService.startOrResumeAttempt).mockResolvedValue(
      makeAttempt({ savedAnswers: { q1: 'q1-a' } }),
    );

    renderExamRoom();

    const startBtn = await screen.findByRole('button', {
      name: /start exam/i,
    });
    await user.click(startBtn);

    expect(await screen.findByText('What does HTTP 200 mean?')).toBeInTheDocument();
    expect(screen.getByText(/1\/2 answered/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Question 1, answer saved/i }),
    ).toBeInTheDocument();
  });

  it('updates draft state when selecting an option and flushes answers via examService.saveAttemptAnswers', async () => {
    const user = userEvent.setup();
    vi.mocked(examService.getStudentLobby).mockResolvedValue(makeLobby());
    vi.mocked(examService.startOrResumeAttempt).mockResolvedValue(makeAttempt());
    vi.mocked(examService.saveAttemptAnswers).mockResolvedValue({
      savedQuestionIds: ['q1'],
      savedAt: new Date().toISOString(),
      deadline: new Date(Date.now() + 1_800_000).toISOString(),
      serverNow: new Date().toISOString(),
    });

    renderExamRoom();

    await user.click(await screen.findByRole('button', { name: /start exam/i }));
    await user.click(await screen.findByLabelText(/A\.\s*OK/i));
    expect(screen.getByText(/1\/2 answered/i)).toBeInTheDocument();

    // Opening submit review triggers flushDirty -> saveAttemptAnswers
    const reviewBtns = screen.getAllByRole('button', {
      name: /review & submit/i,
    });
    await user.click(reviewBtns[0]);

    await waitFor(() => {
      expect(examService.saveAttemptAnswers).toHaveBeenCalledWith('session-1', [
        { questionId: 'q1', optionId: 'q1-a', optionIds: ['q1-a'] },
      ]);
    });
  });

  it('navigates questions via QuestionPalette while preserving selections', async () => {
    const user = userEvent.setup();
    vi.mocked(examService.getStudentLobby).mockResolvedValue(makeLobby());
    vi.mocked(examService.startOrResumeAttempt).mockResolvedValue(makeAttempt());

    renderExamRoom();
    await user.click(await screen.findByRole('button', { name: /start exam/i }));

    await user.click(await screen.findByLabelText(/A\.\s*OK/i));
    const q2PaletteBtn = screen.getByRole('button', {
      name: /Question 2, not answered/i,
    });
    await user.click(q2PaletteBtn);

    await waitFor(() => {
      expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    });
    expect(screen.getByLabelText(/A\.\s*OK/i)).toBeChecked();
  });

  it('opens SubmitReviewDialog, confirms submission, and renders AttemptReviewViewer', async () => {
    const user = userEvent.setup();
    vi.mocked(examService.getStudentLobby).mockResolvedValue(makeLobby());
    vi.mocked(examService.startOrResumeAttempt).mockResolvedValue(makeAttempt());
    vi.mocked(examService.saveAttemptAnswers).mockResolvedValue({
      savedQuestionIds: ['q1'],
      savedAt: new Date().toISOString(),
      deadline: new Date(Date.now() + 1_800_000).toISOString(),
      serverNow: new Date().toISOString(),
    });
    vi.mocked(examService.submitSession).mockResolvedValue({
      sessionId: 'session-1',
      examId: 'exam-1',
      classId: 'class-1',
      attemptNumber: 1,
      status: 'COMPLETED',
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      showResults: true,
      score: 5,
      correctCount: 1,
      totalQuestions: 2,
    });
    const reviewPayload: ExamAttemptReview = {
      sessionId: 'session-1',
      examId: 'exam-1',
      classId: 'class-1',
      examName: 'Midterm Integration Exam',
      format: 'MULTIPLE_CHOICE',
      attemptNumber: 1,
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      score: 5,
      correctCount: 1,
      totalQuestions: 2,
      questions: [
        {
          id: 'q1',
          type: 'MULTIPLE_CHOICE',
          content: 'What does HTTP 200 mean?',
          selectedOptionId: 'q1-a',
          options: [
            { id: 'q1-a', content: 'OK', isCorrect: true },
            { id: 'q1-b', content: 'Not Found', isCorrect: false },
          ],
        },
      ],
    };
    vi.mocked(examService.getAttemptReview).mockResolvedValue(reviewPayload);

    renderExamRoom();
    await user.click(await screen.findByRole('button', { name: /start exam/i }));
    await user.click(await screen.findByLabelText(/A\.\s*OK/i));

    const reviewBtns = screen.getAllByRole('button', {
      name: /review & submit/i,
    });
    await user.click(reviewBtns[0]);

    expect(await screen.findByText(/submit exam\?/i)).toBeInTheDocument();
    expect(screen.getByText(/1 of 2 questions completely answered/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /submit now/i }));

    await waitFor(() => {
      expect(examService.submitSession).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText(/Score: 5\.00 \/ 10/i)).toBeInTheDocument();
  });

  it('displays error feedback when loading lobby or submitting attempt fails', async () => {
    const user = userEvent.setup();
    vi.mocked(examService.getStudentLobby).mockResolvedValue(makeLobby());
    vi.mocked(examService.startOrResumeAttempt).mockRejectedValue(
      new Error('Exam window closed'),
    );

    renderExamRoom();
    await user.click(await screen.findByRole('button', { name: /start exam/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Exam window closed');
    });
  });

  it('links Back to course button to the student course page', async () => {
    const user = userEvent.setup();
    vi.mocked(examService.getStudentLobby).mockResolvedValue(makeLobby());

    renderWithProviders(
      <Routes>
        <Route
          path="/student/courses/:courseId/exams/:examId"
          element={<ExamRoomPage />}
        />
        <Route
          path="/student/courses/:courseId"
          element={<div>Course content destination</div>}
        />
      </Routes>,
      { initialEntries: ['/student/courses/class-1/exams/exam-1'] },
    );

    const backLink = await screen.findByRole('link', {
      name: /back to course/i,
    });
    expect(backLink).toHaveAttribute('href', '/student/courses/class-1');

    await user.click(backLink);
    expect(
      await screen.findByText('Course content destination'),
    ).toBeInTheDocument();
  });
});
