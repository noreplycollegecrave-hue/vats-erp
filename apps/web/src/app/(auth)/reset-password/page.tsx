'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';

import { Button } from '@/components/common/button';
import { ErrorState } from '@/components/feedback/error-state';
import { useToast } from '@/providers/toast-provider';
import { apiClient } from '@/services/api-client';

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const { notify } = useToast();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!token) {
      setError('Missing password reset token.');
      return;
    }
    if (newPassword.length < 15) {
      setError('Password must be at least 15 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setPending(true);
    try {
      await apiClient.resetPassword({ token, newPassword, confirmPassword });
      notify({
        variant: 'success',
        title: 'Password updated',
        description:
          'All existing sessions have been signed out. Please sign in with your new password.',
      });
      router.replace('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Create New Password
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Choose a strong passphrase of at least 15 characters.
        </p>
      </div>

      {error ? <ErrorState title="Reset failed" message={error} /> : null}

      <form
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="newPassword" className="block text-xs font-medium text-foreground">
            New Password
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
          <label htmlFor="confirmPassword" className="block text-xs font-medium text-foreground">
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

        <Button type="submit" disabled={pending} className="h-10 w-full">
          {pending ? 'Updating Password...' : 'Update Password'}
        </Button>
      </form>

      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Sign In
      </Link>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted">Loading...</div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
