'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Building2, Check } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

import type { AuthCompanyMembershipSummary } from '@vats/contracts';

import { ErrorState } from '@/components/feedback/error-state';
import { sanitizeReturnUrl } from '@/features/auth/utilities/redirect';
import { apiClient } from '@/services/api-client';

function SelectCompanyContent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const returnTo = sanitizeReturnUrl(searchParams.get('returnTo'));

  const [memberships, setMemberships] = useState<AuthCompanyMembershipSummary[]>([]);
  const [activeCompanyId, setActiveCompanyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .getCompanies()
      .then((res) => {
        setMemberships(res.data.memberships);
        setActiveCompanyId(res.data.activeCompany?.companyId ?? null);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to load companies');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const handleSelect = async (companyId: string) => {
    setError(null);
    setSwitchingId(companyId);
    try {
      await apiClient.selectCompany(companyId);
      queryClient.clear();
      router.replace(returnTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to select company');
      setSwitchingId(null);
    }
  };

  if (loading) {
    return <p className="text-sm text-muted">Loading authorized companies...</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Select Company</h1>
        <p className="mt-1.5 text-sm text-muted">
          Choose the VATS Group company workspace you want to access.
        </p>
      </div>

      {error ? <ErrorState title="Company selection failed" message={error} /> : null}

      <div className="space-y-3">
        {memberships.map((m) => {
          const isCurrent = m.companyId === activeCompanyId;
          return (
            <button
              key={m.companyId}
              type="button"
              disabled={switchingId !== null}
              onClick={() => {
                void handleSelect(m.companyId);
              }}
              className="flex w-full items-start justify-between rounded-lg border border-border bg-surface p-4 text-left transition-colors hover:border-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded bg-background text-primary">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">{m.companyName}</p>
                  <p className="text-xs text-muted">
                    {m.companyCode}
                    {m.employeeCode ? ` · ${m.employeeCode}` : ''}
                  </p>
                  {m.roles.length > 0 ? (
                    <p className="mt-1 text-xs font-medium text-secondary">
                      {m.roles.map((r) => r.roleName).join(', ')}
                    </p>
                  ) : null}
                </div>
              </div>
              {isCurrent ? (
                <span className="inline-flex items-center gap-1 rounded bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
                  <Check className="h-3 w-3" />
                  Active
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function SelectCompanyPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted">Loading...</div>}>
      <SelectCompanyContent />
    </Suspense>
  );
}
