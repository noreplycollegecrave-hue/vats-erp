'use client';

import { ApiClientError } from '@vats/api-client';
import {
  Activity,
  Building2,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MonitorSmartphone,
  Shield,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { Button } from '@/components/common/button';
import { useAuth, useCrossTabAuthSync, useLogout } from '@/features/auth/hooks/use-auth';

export function ProtectedShell({ children }: { children: ReactNode }) {
  useCrossTabAuthSync();
  const pathname = usePathname();
  const router = useRouter();
  const { me, isLoading, error } = useAuth();
  const logoutMutation = useLogout();

  useEffect(() => {
    if (isLoading) return;
    if (error instanceof ApiClientError && error.statusCode === 401) {
      router.replace(`/login?returnTo=${encodeURIComponent(pathname)}`);
      return;
    }
    if (error instanceof ApiClientError && error.statusCode === 403) {
      router.replace('/403');
      return;
    }
    if (me && !me.authenticated) {
      if (me.authenticationLevel === 'partial_company_select') {
        router.replace('/select-company');
      } else {
        router.replace('/login');
      }
    }
  }, [isLoading, error, me, pathname, router]);

  if (isLoading || !me?.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted">
        Verifying session...
      </div>
    );
  }

  const navItems = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/settings/security', label: 'Security', icon: Shield },
    { href: '/settings/sessions', label: 'Sessions', icon: MonitorSmartphone },
    { href: '/settings/login-history', label: 'Login History', icon: History },
    { href: '/system-status', label: 'System Status', icon: Activity },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded bg-primary text-xs font-bold tracking-wider text-white">
                VE
              </div>
              <span className="text-sm font-semibold tracking-tight text-primary">VATS ERP</span>
            </Link>

            {me.activeCompany ? (
              <Link
                href="/select-company"
                className="inline-flex items-center gap-1.5 rounded border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:border-secondary"
              >
                <Building2 className="h-3.5 w-3.5 text-secondary" />
                <span>{me.activeCompany.companyCode}</span>
                {me.memberships.length > 1 ? (
                  <span className="text-[11px] text-muted">(Switch)</span>
                ) : null}
              </Link>
            ) : null}
          </div>

          <nav aria-label="Primary" className="flex flex-wrap items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-primary text-white'
                      : 'text-muted hover:bg-background hover:text-foreground'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                logoutMutation.mutate();
              }}
              disabled={logoutMutation.isPending}
              className="ml-2"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </Button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}

export { KeyRound };
