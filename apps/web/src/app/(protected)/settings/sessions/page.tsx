'use client';

import { useQueryClient } from '@tanstack/react-query';
import { MonitorSmartphone, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/common/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/card';
import { StatusBadge } from '@/components/common/status-badge';
import { useActiveSessions, useLogout } from '@/features/auth/hooks/use-auth';
import { formatIstTimestamp } from '@/features/auth/utilities/redirect';
import { useToast } from '@/providers/toast-provider';
import { apiClient } from '@/services/api-client';

export default function SessionsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const sessionsQuery = useActiveSessions(true);
  const logoutMutation = useLogout();
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleRevoke = async (sessionId: string) => {
    setBusyId(sessionId);
    try {
      await apiClient.revokeSession(sessionId);
      await queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
      notify({ variant: 'success', title: 'Session revoked' });
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Failed to revoke session',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleLogoutAll = async () => {
    try {
      await apiClient.logoutAll();
      queryClient.clear();
      logoutMutation.mutate();
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Failed to sign out all devices',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Active Devices & Sessions
          </h1>
          <p className="mt-0.5 text-xs text-muted">
            Review and revoke active browser sessions signed into your account.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void handleLogoutAll();
          }}
        >
          Log Out From All Devices
        </Button>
      </div>

      {sessionsQuery.isLoading ? (
        <p className="text-sm text-muted">Loading active sessions...</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(sessionsQuery.data ?? []).map((s) => (
            <Card key={s.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MonitorSmartphone className="h-4 w-4 text-primary" />
                  {s.deviceLabel}
                </CardTitle>
                {s.isCurrent ? <StatusBadge state="healthy" label="Current Session" /> : null}
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted">Browser / OS</span>
                  <span className="font-medium text-foreground">
                    {s.browserFamily} · {s.operatingSystem}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Network</span>
                  <span className="font-medium text-foreground">{s.ipAddress ?? 'unknown'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Signed In (IST)</span>
                  <span className="font-medium text-foreground">
                    {formatIstTimestamp(s.createdAt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Last Activity (IST)</span>
                  <span className="font-medium text-foreground">
                    {formatIstTimestamp(s.lastActivityAt)}
                  </span>
                </div>

                {!s.isCurrent ? (
                  <div className="pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === s.id}
                      onClick={() => {
                        void handleRevoke(s.id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {busyId === s.id ? 'Revoking...' : 'Revoke Session'}
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
