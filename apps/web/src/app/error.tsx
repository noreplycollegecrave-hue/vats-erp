'use client';

import { Button } from '@/components/common/button';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <h1 className="text-lg font-semibold text-primary">Unexpected Application Error</h1>
      <p className="mt-2 max-w-md text-xs text-muted">
        {error.message || 'An unexpected error occurred while rendering the application.'}
      </p>
      <Button onClick={reset} className="mt-4" size="sm">
        Retry
      </Button>
    </div>
  );
}
