import {
  apiErrorSchema,
  apiMetaSchema,
  liveHealthDataSchema,
  readyHealthDataSchema,
  systemStatusDataSchema,
  verificationJobTriggerDataSchema,
  versionDataSchema,
} from '@vats/validation';

import type {
  ApiErrorPayload,
  ApiResponse,
  LiveHealthData,
  ReadyHealthData,
  SystemStatusData,
  VerificationJobTriggerData,
  VersionData,
} from '@vats/contracts';
import type { z } from 'zod';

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

export function createApiClient(options: ApiClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8000;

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
      const headers = new Headers(init?.headers);
      headers.set('Accept', 'application/json');
      if (init?.body) {
        headers.set('Content-Type', 'application/json');
      }

      const response = await fetchFn(`${baseUrl}${path}`, {
        ...init,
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
  };
}

export type VatsApiClient = ReturnType<typeof createApiClient>;
