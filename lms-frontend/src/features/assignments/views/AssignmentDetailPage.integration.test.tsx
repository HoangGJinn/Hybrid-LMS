import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { renderWithProviders } from '@/test/integration-helpers';
import { assignmentService } from '../api/assignment.service';
import type {
  AssignmentDetail,
  AssignmentSubmission,
} from '../types/assignments.types';
import AssignmentDetailPage from './AssignmentDetailPage';

vi.mock('../api/assignment.service', () => ({
  assignmentService: {
    getDetail: vi.fn(),
    submit: vi.fn(),
    getClassSubmissions: vi.fn(),
  },
}));

vi.mock('@shared/components/file-preview', () => ({
  FilePreviewPanel: () => <div data-testid="mock-file-preview-panel" />,
  ResizableSplitPane: ({
    left,
    right,
  }: {
    left: React.ReactNode;
    right: React.ReactNode;
  }) => (
    <div>
      {left}
      {right}
    </div>
  ),
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
  },
}));

const makeAssignmentDetail = (
  overrides?: Partial<AssignmentDetail>,
): AssignmentDetail => {
  const now = Date.now();
  return {
    id: 'assign-1',
    classId: 'class-1',
    classCode: 'CS101-01',
    className: 'Software Testing',
    title: 'Lab 01: Integration Testing',
    instruction: 'Write integration tests for core user flows.',
    openAt: new Date(now - 3_600_000).toISOString(),
    endAt: new Date(now + 86_400_000).toISOString(),
    status: 'OPEN',
    submissionType: 'TEXT',
    acceptedExtensions: [],
    submissionNote: null,
    files: [],
    mySubmission: null,
    submissionCount: 0,
    ...overrides,
  };
};

const renderAssignmentPage = (path: string) =>
  renderWithProviders(
    <Routes>
      <Route
        path="/student/courses/:courseId/assignments/:assignmentId"
        element={<AssignmentDetailPage />}
      />
      <Route
        path="/lecturer/classes/:courseId/assignments/:assignmentId"
        element={<AssignmentDetailPage />}
      />
    </Routes>,
    { initialEntries: [path] },
  );

describe('AssignmentDetailPage Integration (Detail + SubmissionForm + LecturerSubmissions)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens TEXT SubmissionForm, submits answer, and displays saved confirmation', async () => {
    const user = userEvent.setup();
    vi.mocked(assignmentService.getDetail).mockResolvedValue(
      makeAssignmentDetail(),
    );
    vi.mocked(assignmentService.submit).mockResolvedValue({
      id: 'sub-1',
      submittedAt: new Date().toISOString(),
      score: null,
      comment: null,
      answerText: 'Complete integration test suite',
      files: [],
    });

    renderAssignmentPage('/student/courses/class-1/assignments/assign-1');

    await user.click(
      await screen.findByRole('button', { name: /add submission/i }),
    );
    await user.type(
      screen.getByLabelText(/your answer/i),
      'Complete integration test suite',
    );
    await user.click(
      screen.getByRole('button', { name: /save submission/i }),
    );

    await waitFor(() => {
      expect(assignmentService.submit).toHaveBeenCalledWith(
        'class-1',
        'assign-1',
        {
          keptFileIds: [],
          newFiles: [],
          answerText: 'Complete integration test suite',
        },
      );
    });
    expect(toast.success).toHaveBeenCalledWith('Submission saved');
  });

  it('shows score & feedback and locks editing when submission is GRADED', async () => {
    vi.mocked(assignmentService.getDetail).mockResolvedValue(
      makeAssignmentDetail({
        status: 'GRADED',
        mySubmission: {
          id: 'sub-1',
          submittedAt: new Date().toISOString(),
          score: 9.25,
          comment: 'Clear coverage across modules',
          answerText: 'My submitted work',
          files: [],
        },
      }),
    );

    renderAssignmentPage('/student/courses/class-1/assignments/assign-1');

    expect(await screen.findByText(/9\.25 \/ 10/i)).toBeInTheDocument();
    expect(
      screen.getByText('Clear coverage across modules'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/your submission has been graded, so it can no longer be edited/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /edit submission/i }),
    ).not.toBeInTheDocument();
  });

  it('disables submission actions when the assignment deadline has passed', async () => {
    const now = Date.now();
    vi.mocked(assignmentService.getDetail).mockResolvedValue(
      makeAssignmentDetail({
        status: 'OVERDUE',
        openAt: new Date(now - 172_800_000).toISOString(),
        endAt: new Date(now - 3_600_000).toISOString(),
      }),
    );

    renderAssignmentPage('/student/courses/class-1/assignments/assign-1');

    expect(
      await screen.findByText(
        /the deadline has passed, so submissions are closed/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /add submission/i }),
    ).not.toBeInTheDocument();
  });

  it('renders LecturerSubmissions list instead of student submission form on lecturer route', async () => {
    const rows: AssignmentSubmission[] = [
      {
        id: 'sub-101',
        assignmentId: 'assign-1',
        submittedBy: 'stu-1',
        studentName: 'Nguyen Van A',
        studentCode: 'SV26000001',
        submittedAt: new Date().toISOString(),
        score: null,
        comment: null,
        answerText: 'Student A online answer',
        fileNames: [],
        files: [],
      },
    ];
    vi.mocked(assignmentService.getDetail).mockResolvedValue(
      makeAssignmentDetail({ submissionCount: 1 }),
    );
    vi.mocked(assignmentService.getClassSubmissions).mockResolvedValue(rows);

    renderAssignmentPage('/lecturer/classes/class-1/assignments/assign-1');

    expect(await screen.findByText('Nguyen Van A')).toBeInTheDocument();
    expect(screen.getByText('SV26000001')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /add submission/i }),
    ).not.toBeInTheDocument();
  });
});
