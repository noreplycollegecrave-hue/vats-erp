'use client';

import { RefreshCw } from 'lucide-react';

import { Button } from '@/components/common/button';
import { publicEnv } from '@/config/public-env';

export function AppHeader({
  environment,
  isRefreshing,
  onRefresh,
}: {
  environment?: string | undefined;
  isRefreshing: boolean;
  onRefresh: () => void;
}) {
  const envLabel = (environment ?? publicEnv.appEnv).toUpperCase();

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded bg-primary text-xs font-bold tracking-wider text-white">
            VE
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-primary">VATS ERP</h1>
              <span className="rounded border border-border bg-background px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-secondary">
                {envLabel}
              </span>
            </div>
            <p className="text-xs text-muted">Enterprise Resource Planning — VATS Group</p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Manual refresh"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          {isRefreshing ? 'Refreshing...' : 'Refresh Status'}
        </Button>
      </div>
    </header>
  );
}
