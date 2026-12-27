'use client';

import { Copy, Download, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

import type { MfaSetupData } from '@vats/contracts';

import { Button } from '@/components/common/button';
import { ErrorState } from '@/components/feedback/error-state';
import { useMfa } from '@/features/auth/hooks/use-auth';
import { useToast } from '@/providers/toast-provider';
import { apiClient } from '@/services/api-client';

export default function MfaSetupPage() {
  const router = useRouter();
  const { notify } = useToast();
  const { setup, confirm } = useMfa();

  const [setupData, setSetupData] = useState<MfaSetupData | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSetup = () => {
    setError(null);
    setup.mutate(undefined, {
      onSuccess(res) {
        setSetupData(res.data);
        setNeedsReauth(false);
      },
      onError(err) {
        if (err.message.toLowerCase().includes('reauthentication')) {
          setNeedsReauth(true);
        } else {
          setError(err.message);
        }
      },
    });
  };

  useEffect(() => {
    loadSetup();
    // Run initial setup on mount
  }, []);

  const handleReauth = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiClient.reauthenticate(reauthPassword);
      setReauthPassword('');
      loadSetup();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reauthentication failed');
    }
  };

  const handleConfirm = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    confirm.mutate(code.trim(), {
      onSuccess(res) {
        setRecoveryCodes(res.data.recoveryCodes);
        notify({
          variant: 'success',
          title: 'MFA Enabled',
          description: 'Save your recovery codes before continuing.',
        });
      },
      onError(err) {
        setError(err.message);
      },
    });
  };

  const handleCopyCodes = async () => {
    if (!recoveryCodes) return;
    await navigator.clipboard.writeText(recoveryCodes.join('\n'));
    notify({ variant: 'success', title: 'Recovery codes copied' });
  };

  const handleDownloadCodes = () => {
    if (!recoveryCodes) return;
    const blob = new Blob([`VATS ERP MFA Recovery Codes\n\n${recoveryCodes.join('\n')}\n`], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vats-erp-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (recoveryCodes) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Save Your Recovery Codes</h1>
          <p className="mt-1 text-xs text-muted">
            These 10 single-use codes are shown only once. Store them in a secure password manager.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-background p-4 font-mono text-xs">
          {recoveryCodes.map((c) => (
            <div
              key={c}
              className="rounded bg-surface px-2.5 py-1.5 text-center border border-border"
            >
              {c}
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void handleCopyCodes();
            }}
            className="flex-1"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Codes
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadCodes}
            className="flex-1"
          >
            <Download className="h-3.5 w-3.5" />
            Download .txt
          </Button>
        </div>

        <label className="flex items-center gap-2 text-xs text-foreground">
          <input
            type="checkbox"
            checked={savedConfirmed}
            onChange={(e) => {
              setSavedConfirmed(e.target.checked);
            }}
            className="rounded border-border"
          />
          I have saved these recovery codes in a secure location.
        </label>

        <Button
          type="button"
          disabled={!savedConfirmed}
          onClick={() => {
            router.replace('/dashboard');
          }}
          className="h-10 w-full"
        >
          Continue to Dashboard
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-secondary">
          <ShieldCheck className="h-4 w-4" />
          Authenticator Setup
        </div>
        <h1 className="text-xl font-semibold text-foreground">Set Up Multi-Factor Auth</h1>
        <p className="mt-1 text-xs text-muted">
          Scan the QR code with Google Authenticator, Microsoft Authenticator, or Authy.
        </p>
      </div>

      {error ? <ErrorState title="MFA setup error" message={error} /> : null}

      {needsReauth ? (
        <form
          onSubmit={(e) => {
            void handleReauth(e);
          }}
          className="space-y-4"
        >
          <p className="text-xs text-muted">
            Please verify your current password to continue MFA setup.
          </p>
          <input
            type="password"
            required
            placeholder="Current password"
            value={reauthPassword}
            onChange={(e) => {
              setReauthPassword(e.target.value);
            }}
            className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm"
          />
          <Button type="submit" className="h-10 w-full">
            Verify Password
          </Button>
        </form>
      ) : setupData ? (
        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="flex flex-col items-center rounded-lg border border-border bg-background p-4">
            <img
              src={setupData.qrCodeDataUrl}
              alt="TOTP Authenticator QR Code"
              className="h-44 w-44 rounded bg-white p-2"
            />
            <p className="mt-3 text-[11px] text-muted">Manual Entry Key</p>
            <code className="mt-1 select-all rounded bg-surface px-2 py-1 font-mono text-xs text-foreground border border-border">
              {setupData.manualEntryKey}
            </code>
          </div>

          <div>
            <label htmlFor="mfaCode" className="block text-xs font-medium text-foreground">
              Enter 6-Digit Code from App
            </label>
            <input
              id="mfaCode"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, ''));
              }}
              placeholder="000000"
              className="mt-1.5 h-10 w-full rounded-lg border border-border bg-surface px-3 text-center text-base font-semibold tracking-[0.3em]"
            />
          </div>

          <Button
            type="submit"
            disabled={confirm.isPending || code.length !== 6}
            className="h-10 w-full"
          >
            {confirm.isPending ? 'Activating MFA...' : 'Confirm & Enable MFA'}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted">Generating authenticator setup...</p>
      )}
    </div>
  );
}
