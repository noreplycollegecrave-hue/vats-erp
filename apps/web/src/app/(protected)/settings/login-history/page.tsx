'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/card';
import { StatusBadge } from '@/components/common/status-badge';
import { useSecurityEvents } from '@/features/auth/hooks/use-auth';
import { formatIstTimestamp } from '@/features/auth/utilities/redirect';

export default function LoginHistoryPage() {
  const { loginHistory } = useSecurityEvents(true);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Login History</h1>
        <p className="mt-0.5 text-xs text-muted">
          Recent sign-in attempts and authentication outcomes for your account.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Authentication Attempts</CardTitle>
        </CardHeader>
        <CardContent>
          {loginHistory.isLoading ? (
            <p className="text-sm text-muted">Loading login history...</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted">
                    <th className="py-2 pr-4 font-medium">Timestamp (IST)</th>
                    <th className="py-2 pr-4 font-medium">Outcome</th>
                    <th className="py-2 pr-4 font-medium">Network</th>
                    <th className="py-2 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(loginHistory.data ?? []).map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-4 text-foreground">
                        {formatIstTimestamp(item.attemptedAt)}
                      </td>
                      <td className="py-2.5 pr-4">
                        <StatusBadge
                          state={
                            item.outcome === 'success'
                              ? 'healthy'
                              : item.outcome === 'restricted'
                                ? 'unavailable'
                                : 'degraded'
                          }
                          label={item.outcome}
                        />
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-muted">{item.ipReference}</td>
                      <td className="py-2.5 text-muted">{item.failureCategory ?? 'Verified'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
