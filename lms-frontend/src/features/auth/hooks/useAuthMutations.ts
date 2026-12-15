import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { useAuthStore } from '@core/store/useAuthStore';
import { useUiStore } from '@core/store/useUiStore';
import { authService } from '../api/auth.service';
import { authKeys } from '../api/queryKeys';

/** Authenticates with username/email and password. */
export const useLogin = () => {
  const queryClient = useQueryClient();
  const setToken = useAuthStore((state) => state.setToken);
  return useMutation({
    mutationFn: ({
      username,
      password,
    }: {
      username: string;
      password: string;
    }) => authService.login(username, password),
    onSuccess: ({ user, accessToken }) => {
      setToken(accessToken);
      useUiStore.getState().collapseSidebar();
      queryClient.setQueryData(authKeys.me(), user);
    },
  });
};

/** Exchanges a Google ID token for a session and stores it. */
export const useLoginWithGoogle = () => {
  const queryClient = useQueryClient();
  const setToken = useAuthStore((state) => state.setToken);
  return useMutation({
    mutationFn: (idToken: string) => authService.loginWithGoogle(idToken),
    onSuccess: ({ user, accessToken }) => {
      setToken(accessToken);
      useUiStore.getState().collapseSidebar();
      queryClient.setQueryData(authKeys.me(), user);
    },
  });
};

/** Signs out. The local session and the whole query cache are cleared even if the API call fails. */
export const useLogout = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const clearSession = useAuthStore((state) => state.logout);

  return useMutation({
    mutationFn: () => authService.logout(),
    onSettled: () => {
      // 1. Navigate to /login
      navigate('/login', { replace: true });

      // 2. Clear token in Zustand
      clearSession();

      setTimeout(() => {
        queryClient.clear();
      }, 0);
    },
  });
};