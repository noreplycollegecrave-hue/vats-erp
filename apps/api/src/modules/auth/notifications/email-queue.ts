import PgBoss from 'pg-boss';

export const AUTH_EMAIL_JOB_NAME = 'auth.email.send';

export type AuthEmailTemplate =
  | 'account_invitation'
  | 'account_activated'
  | 'password_reset_request'
  | 'password_changed'
  | 'new_device_signin'
  | 'mfa_enabled'
  | 'mfa_disabled'
  | 'recovery_code_used';

export interface AuthEmailJobPayload {
  idempotencyKey: string;
  template: AuthEmailTemplate;
  toEmail: string;
  recipientName: string;
  companyName?: string;
  actionUrl?: string;
  expiresMinutes?: number;
  deviceLabel?: string;
  ipReference?: string;
  requestedAt: string;
}

export interface EmailQueueClient {
  enqueueEmail(payload: AuthEmailJobPayload): Promise<string | null>;
  stop(): Promise<void>;
}

export function createPgBossEmailQueueClient(connectionString: string): EmailQueueClient {
  const boss = new PgBoss({
    connectionString,
    schema: 'pgboss',
    migrate: false,
  });

  let started = false;
  let startPromise: Promise<void> | null = null;

  async function ensureStarted(): Promise<void> {
    if (started) return;
    startPromise ??= boss
      .start()
      .then(() => {
        started = true;
      })
      .catch((err: unknown) => {
        startPromise = null;
        throw err;
      });
    await startPromise;
  }

  return {
    async enqueueEmail(payload: AuthEmailJobPayload): Promise<string | null> {
      await ensureStarted();
      return boss.send(AUTH_EMAIL_JOB_NAME, payload, {
        singletonKey: payload.idempotencyKey,
        retryLimit: 3,
        retryDelay: 2,
        retryBackoff: true,
      });
    },
    async stop(): Promise<void> {
      if (started) {
        await boss.stop({ graceful: true, timeout: 3000 });
        started = false;
        startPromise = null;
      }
    },
  };
}
