'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError } from '@vats/api-client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import type { PermissionCode } from '@vats/contracts';

import { apiClient } from '@/services/api-client';

const AUTH_CHANNEL_NAME = 'vats-auth-sync';

export function broadcastLogout(): void {
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
  channel.postMessage({ type: 'LOGOUT' });
  channel.close();
}

export function useCrossTabAuthSync() {
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
      if (event.data.type === 'LOGOUT') {
        queryClient.clear();
        router.replace('/login');
      }
    };
    return () => {
      channel.close();
    };
  }, [queryClient, router]);
}

export function useCurrentUser() {
  return useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const res = await apiClient.getMe();
      return res.data;
    },
    retry: (failureCount, error) => {
      if (
        error instanceof ApiClientError &&
        (error.statusCode === 401 || error.statusCode === 403)
      ) {
        return false;
      }
      return failureCount < 1;
    },
    staleTime: 15_000,
  });
}

export function useAuth() {
  const meQuery = useCurrentUser();
  return {
    me: meQuery.data ?? null,
    isLoading: meQuery.isLoading,
    isAuthenticated: Boolean(meQuery.data?.authenticated),
    error: meQuery.error,
    refetch: meQuery.refetch,
  };
}

export function useCompanyContext() {
  const { me } = useAuth();
  return {
    activeCompany: me?.activeCompany ?? null,
    memberships: me?.memberships ?? [],
  };
}

export function usePermission(permission: PermissionCode): boolean {
  const { me } = useAuth();
  return Boolean(me?.permissions.includes(permission));
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      companyCode?: string | undefined;
      identifier: string;
      password: string;
    }) => apiClient.login(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: () => apiClient.logout(),
    onSettled: () => {
      queryClient.clear();
      broadcastLogout();
      router.replace('/login');
    },
  });
}

export function useActiveSessions(enabled = true) {
  return useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: async () => {
      const res = await apiClient.listSessions();
      return res.data.sessions;
    },
    enabled,
  });
}

export function useMfa() {
  const queryClient = useQueryClient();
  const setup = useMutation({
    mutationFn: () => apiClient.setupMfa(),
  });
  const confirm = useMutation({
    mutationFn: (code: string) => apiClient.confirmMfa(code),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
  const regenerateRecovery = useMutation({
    mutationFn: () => apiClient.regenerateRecoveryCodes(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
  const disable = useMutation({
    mutationFn: () => apiClient.disableMfa(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
  return { setup, confirm, regenerateRecovery, disable };
}

export function useSecurityEvents(enabled = true) {
  const loginHistory = useQuery({
    queryKey: ['auth', 'login-history'],
    queryFn: async () => {
      const res = await apiClient.listLoginHistory();
      return res.data.items;
    },
    enabled,
  });

  const securityEvents = useQuery({
    queryKey: ['auth', 'security-events'],
    queryFn: async () => {
      const res = await apiClient.listSecurityEvents();
      return res.data.items;
    },
    enabled,
  });

  return { loginHistory, securityEvents };
}
