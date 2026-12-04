import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { useLecturerClasses } from '@features/courses';
import { renderWithProviders } from '@/test/integration-helpers';
import { gradingService } from '../api/grading.service';
import type {
  PendingExamSubmission,
  PendingSubmission,
} from '../types/grading.types';
import GradingDeskPage from './GradingDeskPage';

vi.mock('../api/grading.service', () => ({
  gradingService: {
    getPendingSubmissions: vi.fn(),
    getPendingExamSubmissions: vi.fn(),
    grade: vi.fn(),
    gradeExamSession: vi.fn(),
  },
}));

vi.mock('@features/courses', () => ({
  useLecturerClasses: vi.fn(),
}));

vi.mock('@shared/components/file-preview', () => ({
  FilePreviewModal: () => null,
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
  },
}));

const sampleClasses = [
  {
    id: 'class-1',
    classCode: 'CS101-01',
    name: 'Software Testing',
    subjectId: 'sub-1',
    subjectCode: 'CS101',
    subjectName: 'Software Testing',
    semesterId: 'sem-1',
    semesterCode: 'HK261',
    semesterName: 'Fall 2026',
    lecturerId: 'lec-1',
    lecturerName: 'Lecturer One',
    isActive: true,
    studentCount: 30,
  },
];

const sampleExamQueue: PendingExamSubmission[] = [
  {
    sessionId: 'sess-1',
    examId: 'exam-1',
    classId: 'class-1',
    examName: 'Practical File Exam',
    attemptNumber: 1,
    studentId: 'stu-1',
    studentCode: 'SV26000001',
    studentName: 'Nguyen Van A',
    email: 'a@school.edu.vn',
    status: 'COMPLETED',
    startedAt: new Date(Date.now() - 3_600_000).toISOString(),
    endedAt: new Date(Date.now() - 1_800_000).toISOString(),
    submittedAt: new Date(Date.now() - 1_800_000).toISOString(),
    gradedAt: null,
    score: null,
    comment: null,
    questionFile: null,
    submittedFiles: [],
  },
];

const sampleAssignmentQueue: PendingSubmission[] = [
  {
    id: 'sub-1',
    assignmentId: 'assign-1',
    submittedBy: 'stu-2',
    studentName: 'Tran Thi B',
    studentCode: 'SV26000002',
    submittedAt: new Date(Date.now() - 900_000).toISOString(),
    score: null,
    comment: null,
    answerText: 'Assignment answer text',
    fileNames: [],
    files: [],
    assignment: {
      id: 'assign-1',
      classId: 'class-1',
      classCode: 'CS101-01',
      className: 'Software Testing',
      title: 'Lab 01: Unit & Integration',
      instruction: 'Explain layers',
      openAt: new Date(Date.now() - 86_400_000).toISOString(),
      endAt: new Date(Date.now() + 86_400_000).toISOString(),
      status: 'SUBMITTED',
      submissionType: 'TEXT',
      acceptedExtensions: [],
      submissionNote: null,
    },
  },
];

describe('GradingDeskPage Integration (Queue + FilterBar + DetailCard + GradeMutation)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useLecturerClasses).mockReturnValue({
      data: sampleClasses,
      isSuccess: true,
      isPending: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useLecturerClasses>);
  });

  it('loads pending exam queue and displays the selected student submission in DetailCard', async () => {
    vi.mocked(gradingService.getPendingExamSubmissions).mockResolvedValue(
      sampleExamQueue,
    );
    vi.mocked(gradingService.getPendingSubmissions).mockResolvedValue(
      sampleAssignmentQueue,
    );

    renderWithProviders(<GradingDeskPage />, {
      initialEntries: ['/lecturer/grading'],
    });

    expect(
      await screen.findByText('Nguyen Van A · SV26000001'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /submit grade/i }),
    ).toBeInTheDocument();
  });

  it('switches between Exams and Assignments sections via GradingDeskFilterBar', async () => {
    const user = userEvent.setup();
    vi.mocked(gradingService.getPendingExamSubmissions).mockResolvedValue(
      sampleExamQueue,
    );
    vi.mocked(gradingService.getPendingSubmissions).mockResolvedValue(
      sampleAssignmentQueue,
    );

    renderWithProviders(<GradingDeskPage />, {
      initialEntries: ['/lecturer/grading'],
    });

    await screen.findByText('Nguyen Van A · SV26000001');
    await user.click(screen.getByRole('tab', { name: /assignments/i }));

    expect(
      await screen.findByText('Tran Thi B · SV26000002'),
    ).toBeInTheDocument();
    expect(screen.getByText('Assignment answer text')).toBeInTheDocument();
  });

  it('validates and submits grade + feedback via gradingService.grade and notifies success', async () => {
    const user = userEvent.setup();
    vi.mocked(gradingService.getPendingExamSubmissions).mockResolvedValue([]);
    vi.mocked(gradingService.getPendingSubmissions).mockResolvedValue(
      sampleAssignmentQueue,
    );
    vi.mocked(gradingService.grade).mockResolvedValue({
      ...sampleAssignmentQueue[0],
      score: 9.5,
      comment: 'Excellent integration work',
    });

    renderWithProviders(<GradingDeskPage />, {
      initialEntries: ['/lecturer/grading?type=assignment'],
    });

    await screen.findByText('Tran Thi B · SV26000002');
    await user.type(screen.getByLabelText(/score \(0–10\)/i), '9.5');
    await user.type(
      screen.getByLabelText(/feedback/i),
      'Excellent integration work',
    );
    await user.click(screen.getByRole('button', { name: /submit grade/i }));

    await waitFor(() => {
      expect(gradingService.grade).toHaveBeenCalledWith(
        sampleAssignmentQueue[0],
        9.5,
        'Excellent integration work',
      );
    });
    expect(toast.success).toHaveBeenCalledWith('Grade saved');
  });

  it('renders clean empty state when no submissions exist in the selected section', async () => {
    vi.mocked(gradingService.getPendingExamSubmissions).mockResolvedValue([]);
    vi.mocked(gradingService.getPendingSubmissions).mockResolvedValue([]);

    renderWithProviders(<GradingDeskPage />, {
      initialEntries: ['/lecturer/grading'],
    });

    expect(
      await screen.findByText('No exam submissions yet'),
    ).toBeInTheDocument();
  });
});
