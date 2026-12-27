import {
  apiErrorSchema,
  apiMetaSchema,
  liveHealthDataSchema,
  readyHealthDataSchema,
  systemStatusDataSchema,
  verificationJobTriggerDataSchema,
  versionDataSchema,
} from '@vats/validation';
import { z } from 'zod';

import type {
  ApiErrorPayload,
  ApiResponse,
  AuthCompanyMembershipSummary,
  AuthMeData,
  AuthSessionItem,
  CsrfTokenData,
  InvitationVerifyData,
  LiveHealthData,
  LoginHistoryItem,
  LoginResponseData,
  MfaRecoveryCodesData,
  MfaSetupData,
  ReadyHealthData,
  SecurityEventItem,
  SystemStatusData,
  VerificationJobTriggerData,
  VersionData,
} from '@vats/contracts';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly requestId: string | undefined;
  public readonly details: ApiErrorPayload['details'];

  constructor(
    message: string,
    options: {
      statusCode: number;
      code: string;
      requestId?: string | undefined;
      details?: ApiErrorPayload['details'];
    },
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.requestId = options.requestId;
    this.details = options.details ?? [];
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

function readBrowserCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.split('; ').find((row) => row.startsWith('vats_csrf='));
  return match ? decodeURIComponent(match.slice('vats_csrf='.length)) : null;
}

const passthroughSchema = z.unknown();

export function createApiClient(options: ApiClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8000;

  async function ensureCsrfToken(): Promise<string | null> {
    const existing = readBrowserCsrfCookie();
    if (existing) return existing;
    try {
      const res = await request<CsrfTokenData>(
        '/auth/csrf',
        passthroughSchema as z.ZodType<CsrfTokenData>,
      );
      return res.data.csrfToken;
    } catch {
      return null;
    }
  }

  async function request<T>(
    path: string,
    schema: z.ZodType<T>,
    init?: RequestInit,
  ): Promise<{ data: T; requestId: string; timestamp: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    try {
      const method = (init?.method ?? 'GET').toUpperCase();
      const headers = new Headers(init?.headers);
      headers.set('Accept', 'application/json');
      if (init?.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (
        method !== 'GET' &&
        method !== 'HEAD' &&
        method !== 'OPTIONS' &&
        !headers.has('X-CSRF-Token')
      ) {
        const csrfToken = await ensureCsrfToken();
        if (csrfToken) {
          headers.set('X-CSRF-Token', csrfToken);
        }
      }

      const response = await fetchFn(`${baseUrl}${path}`, {
        ...init,
        credentials: 'include',
        headers,
        signal: init?.signal ?? controller.signal,
      });

      const rawJson: unknown = await response.json().catch(() => null);
      if (!rawJson) {
        throw new ApiClientError(`Invalid JSON response from ${path}`, {
          statusCode: response.status,
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      const envelope = rawJson as ApiResponse<unknown>;
      if (!response.ok || !envelope.success) {
        const parsedError = apiErrorSchema.safeParse(rawJson);
        if (parsedError.success) {
          throw new ApiClientError(parsedError.data.error.message, {
            statusCode: response.status,
            code: parsedError.data.error.code,
            requestId: parsedError.data.meta.requestId,
            details: parsedError.data.error.details,
          });
        }
        throw new ApiClientError(`Request failed with status ${response.status}`, {
          statusCode: response.status,
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      const parsedData = schema.safeParse(envelope.data);
      const parsedMeta = apiMetaSchema.safeParse(envelope.meta);
      if (!parsedData.success || !parsedMeta.success) {
        throw new ApiClientError('Response validation failed against API contract', {
          statusCode: response.status,
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      return {
        data: parsedData.data,
        requestId: parsedMeta.data.requestId,
        timestamp: parsedMeta.data.timestamp,
      };
    } catch (error) {
      if (error instanceof ApiClientError) {
        throw error;
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ApiClientError('API request timed out', {
          statusCode: 503,
          code: 'SERVICE_UNAVAILABLE',
        });
      }
      throw new ApiClientError(
        error instanceof Error ? error.message : 'Unable to reach VATS ERP API',
        {
          statusCode: 503,
          code: 'SERVICE_UNAVAILABLE',
        },
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    getLiveHealth(): Promise<{ data: LiveHealthData; requestId: string; timestamp: string }> {
      return request('/health/live', liveHealthDataSchema);
    },
    getReadyHealth(): Promise<{ data: ReadyHealthData; requestId: string; timestamp: string }> {
      return request('/health/ready', readyHealthDataSchema);
    },
    getSystemStatus(): Promise<{ data: SystemStatusData; requestId: string; timestamp: string }> {
      return request('/system/status', systemStatusDataSchema);
    },
    getVersion(): Promise<{ data: VersionData; requestId: string; timestamp: string }> {
      return request('/version', versionDataSchema);
    },
    triggerVerificationJob(payload?: {
      idempotencyKey?: string;
      note?: string;
    }): Promise<{ data: VerificationJobTriggerData; requestId: string; timestamp: string }> {
      return request('/system/verification-job', verificationJobTriggerDataSchema, {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      });
    },

    // Phase 2 Auth APIs
    getCsrf() {
      return request<CsrfTokenData>('/auth/csrf', passthroughSchema as z.ZodType<CsrfTokenData>);
    },
    login(payload: { companyCode?: string | undefined; identifier: string; password: string }) {
      return request<LoginResponseData>(
        '/auth/login',
        passthroughSchema as z.ZodType<LoginResponseData>,
        { method: 'POST', body: JSON.stringify(payload) },
      );
    },
    verifyMfa(payload: { challengeToken: string; code: string }) {
      return request<LoginResponseData>(
        '/auth/mfa/verify',
        passthroughSchema as z.ZodType<LoginResponseData>,
        { method: 'POST', body: JSON.stringify(payload) },
      );
    },
    verifyRecovery(payload: { challengeToken: string; recoveryCode: string }) {
      return request<LoginResponseData>(
        '/auth/mfa/recovery/verify',
        passthroughSchema as z.ZodType<LoginResponseData>,
        { method: 'POST', body: JSON.stringify(payload) },
      );
    },
    logout() {
      return request<{ loggedOut: boolean }>(
        '/auth/logout',
        passthroughSchema as z.ZodType<{ loggedOut: boolean }>,
        { method: 'POST', body: JSON.stringify({}) },
      );
    },
    logoutAll() {
      return request<{ loggedOut: boolean; revokedCount: number }>(
        '/auth/logout-all',
        passthroughSchema as z.ZodType<{ loggedOut: boolean; revokedCount: number }>,
        { method: 'POST', body: JSON.stringify({}) },
      );
    },
    getMe() {
      return request<AuthMeData>('/auth/me', passthroughSchema as z.ZodType<AuthMeData>);
    },
    reauthenticate(password: string) {
      return request<{ reauthenticated: boolean }>(
        '/auth/reauthenticate',
        passthroughSchema as z.ZodType<{ reauthenticated: boolean }>,
        { method: 'POST', body: JSON.stringify({ password }) },
      );
    },
    forgotPassword(identifier: string) {
      return request<{ message: string }>(
        '/auth/forgot-password',
        passthroughSchema as z.ZodType<{ message: string }>,
        { method: 'POST', body: JSON.stringify({ identifier }) },
      );
    },
    resetPassword(payload: { token: string; newPassword: string; confirmPassword: string }) {
      return request<{ reset: boolean }>(
        '/auth/reset-password',
        passthroughSchema as z.ZodType<{ reset: boolean }>,
        { method: 'POST', body: JSON.stringify(payload) },
      );
    },
    changePassword(payload: {
      currentPassword: string;
      newPassword: string;
      confirmPassword: string;
    }) {
      return request<{ changed: boolean }>(
        '/auth/change-password',
        passthroughSchema as z.ZodType<{ changed: boolean }>,
        { method: 'POST', body: JSON.stringify(payload) },
      );
    },
    verifyInvitation(token: string) {
      return request<InvitationVerifyData>(
        '/auth/invitations/verify',
        passthroughSchema as z.ZodType<InvitationVerifyData>,
        { method: 'POST', body: JSON.stringify({ token }) },
      );
    },
    acceptInvitation(payload: {
      token: string;
      newPassword?: string | undefined;
      confirmPassword?: string | undefined;
    }) {
      return request<{ activated: boolean; companyCode: string }>(
        '/auth/invitations/accept',
        passthroughSchema as z.ZodType<{ activated: boolean; companyCode: string }>,
        { method: 'POST', body: JSON.stringify(payload) },
      );
    },
    setupMfa() {
      return request<MfaSetupData>(
        '/auth/mfa/setup',
        passthroughSchema as z.ZodType<MfaSetupData>,
        { method: 'POST', body: JSON.stringify({}) },
      );
    },
    confirmMfa(code: string) {
      return request<MfaRecoveryCodesData>(
        '/auth/mfa/confirm',
        passthroughSchema as z.ZodType<MfaRecoveryCodesData>,
        { method: 'POST', body: JSON.stringify({ code }) },
      );
    },
    regenerateRecoveryCodes() {
      return request<MfaRecoveryCodesData>(
        '/auth/mfa/recovery/regenerate',
        passthroughSchema as z.ZodType<MfaRecoveryCodesData>,
        { method: 'POST', body: JSON.stringify({}) },
      );
    },
    disableMfa() {
      return request<{ disabled: boolean }>(
        '/auth/mfa/disable',
        passthroughSchema as z.ZodType<{ disabled: boolean }>,
        { method: 'POST', body: JSON.stringify({}) },
      );
    },
    getCompanies() {
      return request<{
        activeCompany: AuthCompanyMembershipSummary | null;
        memberships: AuthCompanyMembershipSummary[];
      }>(
        '/auth/companies',
        passthroughSchema as z.ZodType<{
          activeCompany: AuthCompanyMembershipSummary | null;
          memberships: AuthCompanyMembershipSummary[];
        }>,
      );
    },
    selectCompany(companyId: string) {
      return request<AuthMeData>(
        '/auth/select-company',
        passthroughSchema as z.ZodType<AuthMeData>,
        { method: 'POST', body: JSON.stringify({ companyId }) },
      );
    },
    switchCompany(companyId: string) {
      return request<AuthMeData>(
        '/auth/switch-company',
        passthroughSchema as z.ZodType<AuthMeData>,
        { method: 'POST', body: JSON.stringify({ companyId }) },
      );
    },
    listSessions() {
      return request<{ sessions: AuthSessionItem[] }>(
        '/auth/sessions',
        passthroughSchema as z.ZodType<{ sessions: AuthSessionItem[] }>,
      );
    },
    revokeSession(sessionId: string) {
      return request<{ revoked: boolean }>(
        `/auth/sessions/${encodeURIComponent(sessionId)}`,
        passthroughSchema as z.ZodType<{ revoked: boolean }>,
        { method: 'DELETE' },
      );
    },
    revokeOtherSessions() {
      return request<{ revokedCount: number }>(
        '/auth/sessions/revoke-others',
        passthroughSchema as z.ZodType<{ revokedCount: number }>,
        { method: 'POST', body: JSON.stringify({}) },
      );
    },
    listLoginHistory() {
      return request<{ items: LoginHistoryItem[] }>(
        '/auth/login-history',
        passthroughSchema as z.ZodType<{ items: LoginHistoryItem[] }>,
      );
    },
    listSecurityEvents() {
      return request<{ items: SecurityEventItem[] }>(
        '/auth/security-events',
        passthroughSchema as z.ZodType<{ items: SecurityEventItem[] }>,
      );
    },
  };
}

export type VatsApiClient = ReturnType<typeof createApiClient>;
