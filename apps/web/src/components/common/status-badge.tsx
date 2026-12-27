import { cn } from '@vats/ui';

import type { ServiceHealthState } from '@vats/contracts';

export type BadgeState = ServiceHealthState | 'loading';

const STATE_STYLES: Record<BadgeState, { label: string; classes: string; dot: string }> = {
  healthy: {
    label: 'Healthy',
    classes: 'border-success/25 bg-success/10 text-success',
    dot: 'bg-success',
  },
  degraded: {
    label: 'Degraded',
    classes: 'border-warning/25 bg-warning/10 text-warning',
    dot: 'bg-warning',
  },
  unavailable: {
    label: 'Unavailable',
    classes: 'border-danger/25 bg-danger/10 text-danger',
    dot: 'bg-danger',
  },
  loading: {
    label: 'Checking',
    classes: 'border-border bg-background text-muted',
    dot: 'bg-muted',
  },
};

export function StatusBadge({ state, label }: { state: BadgeState; label?: string }) {
  const style = STATE_STYLES[state];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium',
        style.classes,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} aria-hidden="true" />
      {label ?? style.label}
    </span>
  );
}
