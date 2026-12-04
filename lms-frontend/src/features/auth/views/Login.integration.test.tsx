import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { useAuthStore } from '@core/store/useAuthStore';
import type { AuthUser, UserRole } from '@core/types/auth.types';
import {
  renderWithProviders,
  resetAuthStore,
} from '@/test/integration-helpers';
import { authService } from '../api/auth.service';
import { refreshAccessToken } from '../api/refresh-session';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { RoleRedirect } from '../components/RoleRedirect';
import Login from './Login';

vi.mock('../api/auth.service', () => ({
  authService: {
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
    getMe: vi.fn(),
    logout: vi.fn(),
  },
}));

vi.mock('../api/refresh-session', () => ({
  refreshAccessToken: vi.fn(),
}));

vi.mock('@react-oauth/google', () => ({
  GoogleLogin: () => <button type="button">Mock Google Sign In</button>,
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
  },
}));

const makeAuthUser = (
  overrides: Pick<AuthUser, 'id' | 'email' | 'fullName' | 'role' | 'code'>,
): AuthUser => ({
  avatarUrl: null,
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const HOME_BY_ROLE: Record<UserRole, string> = {
  STUDENT: '/student/dashboard',
  LECTURER: '/lecturer/dashboard',
  ADMIN: '/login',
};

const AuthAppHarness = () => (
  <Routes>
    <Route path="/login" element={<Login />} />
    <Route
      path="/"
      element={
        <ProtectedRoute>
          <RoleRedirect homeByRole={HOME_BY_ROLE} />
        </ProtectedRoute>
      }
    />
    <Route
      path="/student/dashboard"
      element={
        <ProtectedRoute>
          <div>Student Dashboard View</div>
        </ProtectedRoute>
      }
    />
    <Route
      path="/lecturer/dashboard"
      element={
        <ProtectedRoute>
          <div>Lecturer Dashboard View</div>
        </ProtectedRoute>
      }
    />
  </Routes>
);

describe('Auth Flow Integration (Login + useLogin + ProtectedRoute + RoleRedirect + Store)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAuthStore();
    vi.mocked(refreshAccessToken).mockRejectedValue(new Error('No session'));
    vi.mocked(authService.getMe).mockRejectedValue(new Error('Unauthorized'));
  });

  it('redirects unauthenticated access on ProtectedRoute to /login', async () => {
    renderWithProviders(<AuthAppHarness />, {
      initialEntries: ['/student/dashboard'],
    });

    expect(
      await screen.findByRole('heading', { name: /welcome back/i }),
    ).toBeInTheDocument();
  });

  it('logs in as STUDENT, saves token in Zustand store, and redirects to student dashboard', async () => {
    const user = userEvent.setup();
    const studentUser = makeAuthUser({
      id: 'stu-1',
      email: 'student1@school.edu.vn',
      fullName: 'Student One',
      role: 'STUDENT',
      code: 'SV26000001',
    });
    vi.mocked(authService.login).mockResolvedValue({
      accessToken: 'jwt-student-token',
      user: studentUser,
    });
    vi.mocked(authService.getMe).mockResolvedValue(studentUser);

    renderWithProviders(<AuthAppHarness />, { initialEntries: ['/login'] });

    await user.type(
      screen.getByLabelText(/username, email, or student\/teacher id/i),
      'student1@school.edu.vn',
    );
    await user.type(screen.getByLabelText(/^password$/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(
      await screen.findByText('Student Dashboard View'),
    ).toBeInTheDocument();
    expect(useAuthStore.getState().token).toBe('jwt-student-token');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('logs in as LECTURER and redirects via RoleRedirect to lecturer dashboard', async () => {
    const user = userEvent.setup();
    const lecturerUser = makeAuthUser({
      id: 'lec-1',
      email: 'lecturer1@school.edu.vn',
      fullName: 'Lecturer One',
      role: 'LECTURER',
      code: 'GV26000001',
    });
    vi.mocked(authService.login).mockResolvedValue({
      accessToken: 'jwt-lecturer-token',
      user: lecturerUser,
    });
    vi.mocked(authService.getMe).mockResolvedValue(lecturerUser);

    renderWithProviders(<AuthAppHarness />, { initialEntries: ['/login'] });

    await user.type(
      screen.getByLabelText(/username, email, or student\/teacher id/i),
      'GV26000001',
    );
    await user.type(screen.getByLabelText(/^password$/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(
      await screen.findByText('Lecturer Dashboard View'),
    ).toBeInTheDocument();
    expect(useAuthStore.getState().token).toBe('jwt-lecturer-token');
  });

  it('shows error toast and keeps store unauthenticated when login fails', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.login).mockRejectedValue(
      new Error('Invalid username or password'),
    );

    renderWithProviders(<AuthAppHarness />, { initialEntries: ['/login'] });

    await user.type(
      screen.getByLabelText(/username, email, or student\/teacher id/i),
      'wrong@school.edu.vn',
    );
    await user.type(screen.getByLabelText(/^password$/i), 'WrongPass');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalled();
    });
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().token).toBeNull();
    expect(
      screen.getByRole('heading', { name: /welcome back/i }),
    ).toBeInTheDocument();
  });

  it('blocks ADMIN accounts from entering learning portal ProtectedRoute', async () => {
    useAuthStore.setState({ token: 'admin-token', isAuthenticated: true });
    vi.mocked(authService.getMe).mockResolvedValue(
      makeAuthUser({
        id: 'adm-1',
        email: 'admin@school.edu.vn',
        fullName: 'Admin',
        role: 'ADMIN',
        code: null,
      }),
    );

    renderWithProviders(<AuthAppHarness />, {
      initialEntries: ['/student/dashboard'],
    });

    expect(
      await screen.findByRole('heading', { name: /welcome back/i }),
    ).toBeInTheDocument();
  });
});
