'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';

import type { InvitationVerifyData } from '@vats/contracts';

import { Button } from '@/components/common/button';
import { ErrorState } from '@/components/feedback/error-state';
import { useToast } from '@/providers/toast-provider';
import { apiClient } from '@/services/api-client';

function ActivateAccountContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const { notify } = useToast();

  const [invitation, setInvitation] = useState<InvitationVerifyData | null>(null);
  const [verifying, setVerifying] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Activation token is missing.');
      setVerifying(false);
      return;
    }
    apiClient
      .verifyInvitation(token)
      .then((res) => {
        setInvitation(res.data);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Invalid or expired invitation link');
      })
      .finally(() => {
        setVerifying(false);
      });
  }, [token]);

  const handleActivate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (invitation?.requiresPasswordCreation) {
      if (newPassword.length < 15) {
        setError('Password must be at least 15 characters long.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setPending(true);
    try {
      await apiClient.acceptInvitation({
        token,
        ...(invitation?.requiresPasswordCreation ? { newPassword, confirmPassword } : {}),
      });
      notify({
        variant: 'success',
        title: 'Account activated',
        description: 'Your account is now active. Please sign in.',
      });
      router.replace('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Activation failed');
    } finally {
      setPending(false);
    }
  };

  if (verifying) {
    return <p className="text-sm text-muted">Verifying invitation...</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Activate Account</h1>
        <p className="mt-1.5 text-sm text-muted">Complete your VATS ERP account setup.</p>
      </div>

      {error ? <ErrorState title="Activation error" message={error} /> : null}

      {invitation ? (
        <form
          onSubmit={(e) => {
            void handleActivate(e);
          }}
          className="space-y-4"
        >
          <div className="rounded-lg border border-border bg-background p-3.5 text-xs space-y-1">
            <p className="font-semibold text-foreground">{invitation.displayName}</p>
            <p className="text-muted">{invitation.normalizedEmail}</p>
            <p className="text-secondary font-medium">
              {invitation.companyName} ({invitation.companyCode})
            </p>
          </div>

          {invitation.requiresPasswordCreation ? (
            <>
              <div>
                <label htmlFor="newPassword" className="block text-xs font-medium text-foreground">
                  Create Password (minimum 15 characters)
                </label>
                <input
                  id="newPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20"
                />
              </div>
              <div>
                <label
                  htmlFor="confirmPassword"
                  className="block text-xs font-medium text-foreground"
                >
                  Confirm Password
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20"
                />
              </div>
            </>
          ) : (
            <p className="text-xs text-muted">
              Your existing VATS ERP credentials will be linked to {invitation.companyName}.
            </p>
          )}

          <Button type="submit" disabled={pending} className="h-10 w-full">
            {pending ? 'Activating...' : 'Activate Account'}
          </Button>
        </form>
      ) : null}
    </div>
  );
}

export default function ActivateAccountPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted">Loading...</div>}>
      <ActivateAccountContent />
    </Suspense>
  );
}
