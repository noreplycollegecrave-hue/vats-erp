'use client';

import { KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/common/button';
import { ErrorState } from '@/components/feedback/error-state';
import { apiClient } from '@/services/api-client';

export default function MfaRecoveryPage() {
  const router = useRouter();
  const [recoveryCode, setRecoveryCode] = useState('');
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
      const res = await apiClient.verifyRecovery({
        challengeToken,
        recoveryCode: recoveryCode.trim(),
      });
      sessionStorage.removeItem('vats_mfa_challenge');
      if (res.data.nextStep === 'company_selection_required') {
        router.replace('/select-company');
        return;
      }
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid recovery code');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-secondary">
          <KeyRound className="h-4 w-4" />
          Account Recovery
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Enter Recovery Code
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Enter one of your single-use 12-character recovery codes.
        </p>
      </div>

      {error ? <ErrorState title="Recovery failed" message={error} /> : null}

      <form
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="recoveryCode" className="block text-xs font-medium text-foreground">
            Recovery Code
          </label>
          <input
            id="recoveryCode"
            type="text"
            required
            value={recoveryCode}
            onChange={(e) => {
              setRecoveryCode(e.target.value.toUpperCase());
            }}
            placeholder="XXXX-XXXX-XXXX"
            className="mt-1.5 h-10 w-full rounded-lg border border-border bg-surface px-3 font-mono text-sm uppercase text-foreground focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20"
          />
        </div>

        <Button type="submit" disabled={pending} className="h-10 w-full">
          {pending ? 'Verifying...' : 'Verify Recovery Code'}
        </Button>
      </form>

      <div className="flex items-center justify-between border-t border-border pt-4 text-xs">
        <Link href="/auth/mfa/verify" className="font-medium text-secondary hover:underline">
          Back to authenticator code
        </Link>
        <Link href="/login" className="text-muted hover:text-foreground">
          Sign In
        </Link>
      </div>
    </div>
  );
}
