'use client';

import { useMutation, useQuery } from '@tanstack/react-query';

import { apiClient } from '@/services/api-client';

export function useSystemStatus() {
  return useQuery({
    queryKey: ['system-status'],
    queryFn: () => apiClient.getSystemStatus(),
    refetchInterval: 30000,
  });
}

export function useTriggerVerificationJob() {
  return useMutation({
    mutationFn: (payload?: { idempotencyKey?: string; note?: string }) =>
      apiClient.triggerVerificationJob(payload),
  });
}
