'use client';

import { Activity, CheckCircle, Cpu, Database, Play, Server, ShieldCheck } from 'lucide-react';

import type { ServiceHealthState } from '@vats/contracts';

import { Button } from '@/components/common/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/card';
import { StatusBadge, type BadgeState } from '@/components/common/status-badge';
import { ErrorState } from '@/components/feedback/error-state';
import { AppHeader } from '@/components/layout/app-header';
import { publicEnv } from '@/config/public-env';
import { useSystemStatus, useTriggerVerificationJob } from '@/hooks/use-system-status';
import { useToast } from '@/providers/toast-provider';

function formatDisplayTimestamp(isoString: string | null | undefined): string {
  if (!isoString) {
    return 'Not available';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return 'Invalid timestamp';
  }
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

export function SystemStatusDashboard() {
  const { data, isLoading, isFetching, isError, error, refetch } = useSystemStatus();
  const triggerMutation = useTriggerVerificationJob();
  const { notify } = useToast();

  const statusData = data?.data;

  const resolveServiceState = (state: ServiceHealthState | undefined): BadgeState => {
    if (isLoading) {
      return 'loading';
    }
    if (isError || !state) {
      return 'unavailable';
    }
    return state;
  };

  const handleManualRefresh = () => {
    void refetch();
  };

  const handleTriggerVerificationJob = () => {
    triggerMutation.mutate(
      { note: 'Manual Phase 1 status screen verification' },
      {
        onSuccess(result) {
          notify({
            variant: 'success',
            title: 'Verification job queued',
            description: `Job ${result.data.jobName} (${result.data.idempotencyKey}) queued.`,
          });
          void refetch();
        },
        onError(err) {
          notify({
            variant: 'error',
            title: 'Failed to queue verification job',
            description: err instanceof Error ? err.message : 'API request failed',
          });
        },
      },
    );
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader
        environment={statusData?.application.environment}
        isRefreshing={isFetching}
        onRefresh={handleManualRefresh}
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {isError ? (
          <ErrorState
            title="Backend API Unreachable"
            message={
              error instanceof Error
                ? `${error.message}. Verify that @vats/api is running and reachable.`
                : 'Unable to retrieve system status from backend API.'
            }
          />
        ) : null}

        <section aria-label="System Status">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              System Status
            </h2>
            <span className="text-xs text-muted">
              Last check:{' '}
              <span className="font-medium text-foreground">
                {isLoading
                  ? 'Checking...'
                  : statusData
                    ? formatDisplayTimestamp(statusData.checkedAt)
                    : 'Unavailable'}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="flex items-start justify-between p-4">
                <div>
                  <p className="text-xs font-medium text-muted">Frontend Application</p>
                  <p className="mt-1 text-base font-semibold text-foreground">Next.js Web</p>
                  <p className="mt-1 text-xs text-muted">Version {publicEnv.appVersion}</p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Activity className="h-4 w-4 text-secondary" />
                  <StatusBadge state="healthy" label="Operational" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-start justify-between p-4">
                <div>
                  <p className="text-xs font-medium text-muted">Backend API</p>
                  <p className="mt-1 text-base font-semibold text-foreground">Express REST</p>
                  <p className="mt-1 text-xs text-muted">
                    {statusData ? `v${statusData.application.version}` : 'Disconnected'}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Server className="h-4 w-4 text-secondary" />
                  <StatusBadge state={resolveServiceState(statusData?.services.api)} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-start justify-between p-4">
                <div>
                  <p className="text-xs font-medium text-muted">PostgreSQL Database</p>
                  <p className="mt-1 text-base font-semibold text-foreground">Primary Store</p>
                  <p className="mt-1 text-xs text-muted">
                    {statusData
                      ? `Migrations: ${statusData.migrations.appliedCount ?? 0} applied`
                      : 'Readiness unknown'}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Database className="h-4 w-4 text-secondary" />
                  <StatusBadge state={resolveServiceState(statusData?.services.database)} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-start justify-between p-4">
                <div>
                  <p className="text-xs font-medium text-muted">Background Worker</p>
                  <p className="mt-1 text-base font-semibold text-foreground">pg-boss Queue</p>
                  <p className="mt-1 text-xs text-muted">
                    {statusData
                      ? `Active workers: ${statusData.worker.activeWorkers}`
                      : 'Heartbeat unknown'}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Cpu className="h-4 w-4 text-secondary" />
                  <StatusBadge state={resolveServiceState(statusData?.services.worker)} />
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <section
          aria-label="Development Information"
          className="grid grid-cols-1 gap-4 lg:grid-cols-3"
        >
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Development Information
              </CardTitle>
              <StatusBadge
                state={resolveServiceState(statusData?.services.migrations)}
                label={
                  statusData?.migrations.status === 'up_to_date'
                    ? 'Migrations Up to Date'
                    : statusData?.migrations.status === 'pending_or_unknown'
                      ? 'Migrations Pending'
                      : 'Unavailable'
                }
              />
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-muted">Current Phase</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {statusData
                      ? `Phase ${statusData.application.phase} — ${statusData.application.phaseName}`
                      : 'Phase 1 — Project Foundation'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted">Environment</dt>
                  <dd className="mt-0.5 font-medium uppercase text-foreground">
                    {statusData?.application.environment ?? publicEnv.appEnv}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted">Application Version</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {statusData?.application.version ?? publicEnv.appVersion}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted">API Version</dt>
                  <dd className="mt-0.5 font-medium text-foreground">/api/v1</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted">Last Worker Heartbeat (IST)</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {formatDisplayTimestamp(statusData?.worker.lastHeartbeatAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted">Last Health Check (IST)</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {formatDisplayTimestamp(statusData?.checkedAt)}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-primary" />
                Worker Verification
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs leading-relaxed text-muted">
                Enqueue a harmless, idempotent Phase 1 verification job into the PostgreSQL-backed
                queue to confirm end-to-end API, database, and worker pipeline execution.
              </p>

              <Button
                onClick={handleTriggerVerificationJob}
                disabled={triggerMutation.isPending || isError}
                className="w-full"
              >
                <Play className="h-3.5 w-3.5" />
                {triggerMutation.isPending ? 'Queueing Job...' : 'Run Verification Job'}
              </Button>

              {triggerMutation.data ? (
                <div className="rounded border border-border bg-background p-3 text-xs">
                  <p className="font-medium text-foreground">Last Queued Job</p>
                  <p className="mt-1 truncate text-muted">
                    Key: {triggerMutation.data.data.idempotencyKey}
                  </p>
                  <p className="truncate text-muted">ID: {triggerMutation.data.data.jobId}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
