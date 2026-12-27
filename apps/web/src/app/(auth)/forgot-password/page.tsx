'use client';

import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/common/button';
import { ErrorState } from '@/components/feedback/error-state';
import { apiClient } from '@/services/api-client';

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim()) {
      setError('Please enter your official email address.');
      return;
    }
    setPending(true);
    try {
      const res = await apiClient.forgotPassword(identifier.trim());
      setSubmittedMessage(res.data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process request');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Reset Password</h1>
        <p className="mt-1.5 text-sm text-muted">
          Enter your official VATS Group email to receive a time-limited reset link.
        </p>
      </div>

      {error ? <ErrorState title="Request failed" message={error} /> : null}

      {submittedMessage ? (
        <div className="rounded-lg border border-success/30 bg-success/5 p-4 text-sm text-foreground">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
            <p>{submittedMessage}</p>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="identifier" className="block text-xs font-medium text-foreground">
              Official Email
            </label>
            <input
              id="identifier"
              type="email"
              required
              autoComplete="email"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
              }}
              placeholder="name@vatsgroup.co.in"
              className="mt-1.5 h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20"
            />
          </div>

          <Button type="submit" disabled={pending} className="h-10 w-full">
            {pending ? 'Sending Instructions...' : 'Send Reset Instructions'}
          </Button>
        </form>
      )}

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
