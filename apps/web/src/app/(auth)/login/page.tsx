'use client';

import { Eye, EyeOff, Lock } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';

import { Button } from '@/components/common/button';
import { ErrorState } from '@/components/feedback/error-state';
import { useLogin } from '@/features/auth/hooks/use-auth';
import { sanitizeReturnUrl } from '@/features/auth/utilities/redirect';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = sanitizeReturnUrl(searchParams.get('returnTo'));

  const [companyCode, setCompanyCode] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  const loginMutation = useLogin();

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setClientError(null);

    if (!identifier.trim()) {
      setClientError('Employee ID or official email is required.');
      return;
    }
    if (!password) {
      setClientError('Password is required.');
      return;
    }

    loginMutation.mutate(
      {
        ...(companyCode.trim() ? { companyCode: companyCode.trim() } : {}),
        identifier: identifier.trim(),
        password,
      },
      {
        onSuccess(res) {
          const { nextStep, challengeToken } = res.data;
          if (nextStep === 'mfa_required' && challengeToken) {
            sessionStorage.setItem('vats_mfa_challenge', challengeToken);
            router.push(`/auth/mfa/verify?returnTo=${encodeURIComponent(returnTo)}`);
            return;
          }
          if (nextStep === 'company_selection_required') {
            router.push(`/select-company?returnTo=${encodeURIComponent(returnTo)}`);
            return;
          }
          if (nextStep === 'mfa_setup_required') {
            router.push('/auth/mfa/setup');
            return;
          }
          if (nextStep === 'password_change_required') {
            router.push('/settings/security');
            return;
          }
          router.replace(returnTo);
        },
      },
    );
  };

  const errorMessage =
    clientError ?? (loginMutation.error instanceof Error ? loginMutation.error.message : null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Welcome back</h1>
        <p className="mt-1.5 text-sm text-muted">Sign in to your VATS ERP account.</p>
      </div>

      {errorMessage ? <ErrorState title="Sign-in failed" message={errorMessage} /> : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="companyCode" className="block text-xs font-medium text-foreground">
            Company Code <span className="text-muted">(Required for Employee ID)</span>
          </label>
          <input
            id="companyCode"
            name="companyCode"
            type="text"
            autoComplete="organization"
            value={companyCode}
            onChange={(e) => {
              setCompanyCode(e.target.value);
            }}
            placeholder="e.g. DEV-CO-A"
            className="mt-1.5 h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground placeholder:text-muted/70 focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20"
          />
        </div>

        <div>
          <label htmlFor="identifier" className="block text-xs font-medium text-foreground">
            Employee ID or Official Email
          </label>
          <input
            id="identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            required
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value);
            }}
            placeholder="EMP-A-001 or name@vatsgroup.co.in"
            className="mt-1.5 h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground placeholder:text-muted/70 focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="block text-xs font-medium text-foreground">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-secondary hover:underline"
            >
              Forgot Password?
            </Link>
          </div>
          <div className="relative mt-1.5">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
              className="h-10 w-full rounded-lg border border-border bg-surface pl-3 pr-10 text-sm text-foreground focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20"
            />
            <button
              type="button"
              onClick={() => {
                setShowPassword((prev) => !prev);
              }}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <Button type="submit" disabled={loginMutation.isPending} className="h-10 w-full">
          {loginMutation.isPending ? 'Signing In...' : 'Sign In'}
        </Button>
      </form>

      <div className="flex items-center justify-center gap-1.5 border-t border-border pt-4 text-xs text-muted">
        <Lock className="h-3.5 w-3.5" />
        <span>Authorized personnel only.</span>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted">Loading sign-in...</div>}>
      <LoginFormContent />
    </Suspense>
  );
}
