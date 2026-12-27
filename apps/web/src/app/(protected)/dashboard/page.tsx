'use client';

import { Building2, KeyRound, MonitorSmartphone, Shield, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/common/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/card';
import { StatusBadge } from '@/components/common/status-badge';
import { useAuth, useLogout } from '@/features/auth/hooks/use-auth';
import { formatIstTimestamp } from '@/features/auth/utilities/redirect';

export default function DashboardPage() {
  const { me } = useAuth();
  const logoutMutation = useLogout();

  if (!me) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Welcome, {me.user.displayName}
          </h1>
          <p className="mt-0.5 text-xs text-muted">
            Temporary Phase 2 Authenticated Workspace — VATS ERP
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/settings/security">
            <Button variant="outline" size="sm">
              <Shield className="h-3.5 w-3.5" />
              Account Security
            </Button>
          </Link>
          <Link href="/settings/sessions">
            <Button variant="outline" size="sm">
              <MonitorSmartphone className="h-3.5 w-3.5" />
              Manage Sessions
            </Button>
          </Link>
          {me.memberships.length > 1 ? (
            <Link href="/select-company">
              <Button variant="outline" size="sm">
                <Building2 className="h-3.5 w-3.5" />
                Switch Company
              </Button>
            </Link>
          ) : null}
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              logoutMutation.mutate();
            }}
            disabled={logoutMutation.isPending}
          >
            Sign Out
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              Identity Summary
            </CardTitle>
            <StatusBadge state="healthy" label={me.user.status.toUpperCase()} />
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Official Email</span>
              <span className="font-medium text-foreground">{me.user.normalizedEmail}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Employee ID</span>
              <span className="font-medium text-foreground">
                {me.activeCompany?.employeeCode ?? 'Not assigned'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Last Sign-In (IST)</span>
              <span className="font-medium text-foreground">
                {formatIstTimestamp(me.user.lastLoginAt)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              Active Company
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Company</span>
              <span className="font-medium text-foreground">
                {me.activeCompany?.companyName ?? 'None'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Company Code</span>
              <span className="font-medium text-foreground">
                {me.activeCompany?.companyCode ?? '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted">Assigned Roles</span>
              <span className="text-right font-medium text-foreground">
                {me.activeCompany?.roles.length
                  ? me.activeCompany.roles.map((r) => r.roleName).join(', ')
                  : 'Standard Member'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Security Posture
            </CardTitle>
            <StatusBadge
              state={me.user.mfaEnabled ? 'healthy' : 'degraded'}
              label={me.user.mfaEnabled ? 'MFA Enabled' : 'MFA Off'}
            />
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Authentication Level</span>
              <span className="font-medium uppercase text-foreground">
                {me.authenticationLevel}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Active Sessions</span>
              <span className="font-medium text-foreground">{me.activeSessionsCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Recovery Codes</span>
              <span className="font-medium text-foreground">
                {me.user.recoveryCodesRemaining} remaining
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
