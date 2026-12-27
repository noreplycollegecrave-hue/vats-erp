'use client';

import { KeyRound, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/common/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/card';
import { StatusBadge } from '@/components/common/status-badge';
import { ErrorState } from '@/components/feedback/error-state';
import { useAuth, useMfa, useSecurityEvents } from '@/features/auth/hooks/use-auth';
import { formatIstTimestamp } from '@/features/auth/utilities/redirect';
import { useToast } from '@/providers/toast-provider';
import { apiClient } from '@/services/api-client';

export default function SecuritySettingsPage() {
  const { me, refetch } = useAuth();
  const { regenerateRecovery, disable } = useMfa();
  const { securityEvents } = useSecurityEvents(true);
  const { notify } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdPending, setPwdPending] = useState(false);

  const [reauthPassword, setReauthPassword] = useState('');
  const [regeneratedCodes, setRegeneratedCodes] = useState<string[] | null>(null);

  if (!me) return null;

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    if (newPassword.length < 15) {
      setPwdError('New password must be at least 15 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('New passwords do not match.');
      return;
    }
    setPwdPending(true);
    try {
      await apiClient.changePassword({ currentPassword, newPassword, confirmPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await refetch();
      notify({
        variant: 'success',
        title: 'Password changed',
        description: 'Other active sessions were signed out.',
      });
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'Unable to change password');
    } finally {
      setPwdPending(false);
    }
  };

  const handleReauthenticate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.reauthenticate(reauthPassword);
      setReauthPassword('');
      await refetch();
      notify({ variant: 'success', title: 'Identity reauthenticated for 10 minutes' });
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Reauthentication failed',
        description: err instanceof Error ? err.message : 'Invalid password',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Account Security</h1>
        <p className="mt-0.5 text-xs text-muted">
          Manage your password, multi-factor authentication, and review security activity.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Account Information</CardTitle>
            <StatusBadge state="healthy" label={me.user.status.toUpperCase()} />
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Full Name</span>
              <span className="font-medium text-foreground">{me.user.displayName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Employee ID</span>
              <span className="font-medium text-foreground">
                {me.activeCompany?.employeeCode ?? '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Verified Email</span>
              <span className="font-medium text-foreground">{me.user.normalizedEmail}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Active Company</span>
              <span className="font-medium text-foreground">
                {me.activeCompany?.companyName ?? 'None'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Current Roles</span>
              <span className="font-medium text-foreground">
                {me.activeCompany?.roles.length
                  ? me.activeCompany.roles.map((r) => r.roleName).join(', ')
                  : 'Standard'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Multi-Factor Authentication
            </CardTitle>
            <StatusBadge
              state={me.user.mfaEnabled ? 'healthy' : 'degraded'}
              label={me.user.mfaEnabled ? 'Enabled' : 'Disabled'}
            />
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <p className="text-muted">
              {me.user.mfaEnabled
                ? `Authenticator app is active. ${me.user.recoveryCodesRemaining} recovery codes remaining.`
                : 'Protect your account with a TOTP authenticator application.'}
            </p>

            {!me.recentlyReauthenticated ? (
              <form
                onSubmit={(e) => {
                  void handleReauthenticate(e);
                }}
                className="flex gap-2"
              >
                <input
                  type="password"
                  required
                  value={reauthPassword}
                  onChange={(e) => {
                    setReauthPassword(e.target.value);
                  }}
                  placeholder="Enter password to unlock MFA actions"
                  className="h-8 flex-1 rounded border border-border bg-surface px-2.5 text-xs"
                />
                <Button type="submit" size="sm" variant="outline">
                  Verify
                </Button>
              </form>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Link href="/auth/mfa/setup">
                <Button size="sm" variant="primary">
                  {me.user.mfaEnabled ? 'Replace Authenticator' : 'Setup Authenticator App'}
                </Button>
              </Link>
              {me.user.mfaEnabled ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!me.recentlyReauthenticated || regenerateRecovery.isPending}
                    onClick={() => {
                      regenerateRecovery.mutate(undefined, {
                        onSuccess(res) {
                          setRegeneratedCodes(res.data.recoveryCodes);
                          notify({ variant: 'success', title: 'Recovery codes regenerated' });
                        },
                        onError(err) {
                          notify({ variant: 'error', title: 'Error', description: err.message });
                        },
                      });
                    }}
                  >
                    Regenerate Recovery Codes
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!me.recentlyReauthenticated || disable.isPending}
                    onClick={() => {
                      disable.mutate(undefined, {
                        onSuccess() {
                          notify({ variant: 'success', title: 'MFA disabled' });
                        },
                        onError(err) {
                          notify({
                            variant: 'error',
                            title: 'Cannot disable MFA',
                            description: err.message,
                          });
                        },
                      });
                    }}
                  >
                    Disable MFA
                  </Button>
                </>
              ) : null}
            </div>

            {regeneratedCodes ? (
              <div className="rounded border border-border bg-background p-3 font-mono text-[11px]">
                <p className="mb-2 font-sans font-semibold text-foreground">
                  New Recovery Codes (save now):
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {regeneratedCodes.map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              Change Password
            </CardTitle>
            <span className="text-[11px] text-muted">
              Last changed: {formatIstTimestamp(me.user.passwordChangedAt)}
            </span>
          </CardHeader>
          <CardContent>
            {pwdError ? (
              <div className="mb-4">
                <ErrorState title="Password update failed" message={pwdError} />
              </div>
            ) : null}
            <form
              onSubmit={(e) => {
                void handleChangePassword(e);
              }}
              className="space-y-3"
            >
              <div>
                <label
                  htmlFor="currentPassword"
                  className="block text-xs font-medium text-foreground"
                >
                  Current Password
                </label>
                <input
                  id="currentPassword"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                  }}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="newPassword" className="block text-xs font-medium text-foreground">
                  New Password (minimum 15 characters)
                </label>
                <input
                  id="newPassword"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                  }}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="confirmPassword"
                  className="block text-xs font-medium text-foreground"
                >
                  Confirm New Password
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                  }}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
                />
              </div>
              <Button type="submit" size="sm" disabled={pwdPending}>
                {pwdPending ? 'Updating...' : 'Update Password'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Security Events</CardTitle>
            <Link
              href="/settings/login-history"
              className="text-xs font-medium text-secondary hover:underline"
            >
              View Login History
            </Link>
          </CardHeader>
          <CardContent>
            {securityEvents.isLoading ? (
              <p className="text-xs text-muted">Loading security events...</p>
            ) : (
              <ul className="divide-y divide-border text-xs">
                {(securityEvents.data ?? []).slice(0, 6).map((evt) => (
                  <li key={evt.id} className="flex items-center justify-between py-2">
                    <div>
                      <p className="font-medium text-foreground">{evt.eventType}</p>
                      <p className="text-[11px] text-muted">{formatIstTimestamp(evt.createdAt)}</p>
                    </div>
                    <StatusBadge
                      state={
                        evt.severity === 'high'
                          ? 'unavailable'
                          : evt.severity === 'warning'
                            ? 'degraded'
                            : 'healthy'
                      }
                      label={evt.severity}
                    />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
