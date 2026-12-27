'use client';

import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';

import { Button } from '@/components/common/button';
import { ErrorState } from '@/components/feedback/error-state';
import { sanitizeReturnUrl } from '@/features/auth/utilities/redirect';
import { apiClient } from '@/services/api-client';

function MfaVerifyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = sanitizeReturnUrl(searchParams.get('returnTo'));

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const challengeToken =
      typeof window !== 'undefined' ? sessionStorage.getItem('vats_mfa_challenge') : null;
    if (!challengeToken) {
      setError('MFA session challenge expired. Please sign in again.');
      return;
    }

    setPending(true);
    try {
      const res = await apiClient.verifyMfa({ challengeToken, code: code.trim() });
      sessionStorage.removeItem('vats_mfa_challenge');
      if (res.data.nextStep === 'company_selection_required') {
        router.replace(`/select-company?returnTo=${encodeURIComponent(returnTo)}`);
        return;
      }
      router.replace(returnTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-secondary">
          <ShieldCheck className="h-4 w-4" />
          Two-Factor Verification
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Enter Authenticator Code
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Enter the 6-digit code from your authenticator application.
        </p>
      </div>

      {error ? <ErrorState title="Verification failed" message={error} /> : null}

      <form
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="code" className="block text-xs font-medium text-foreground">
            6-Digit Verification Code
          </label>
          <input
            id="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, ''));
            }}
            placeholder="000000"
            className="mt-1.5 h-11 w-full rounded-lg border border-border bg-surface px-3 text-center text-lg font-semibold tracking-[0.35em] text-foreground focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20"
          />
        </div>

        <Button type="submit" disabled={pending || code.length !== 6} className="h-10 w-full">
          {pending ? 'Verifying...' : 'Verify & Continue'}
        </Button>
      </form>

      <div className="flex items-center justify-between border-t border-border pt-4 text-xs">
        <Link href="/auth/mfa/recovery" className="font-medium text-secondary hover:underline">
          Use a recovery code
        </Link>
        <Link href="/login" className="text-muted hover:text-foreground">
          Back to Sign In
        </Link>
      </div>
    </div>
  );
}

export default function MfaVerifyPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted">Loading...</div>}>
      <MfaVerifyContent />
    </Suspense>
  );
}
