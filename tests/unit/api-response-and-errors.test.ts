import { describe, expect, it, vi } from 'vitest';

import {
  AuthenticationRequiredError,
  ValidationError,
} from '../../apps/api/src/common/errors/app-error.js';
import {
  sendError,
  sendNoContent,
  sendSuccess,
} from '../../apps/api/src/common/responses/api-response.js';

import type { Response } from 'express';

function createMockResponse() {
  const json = vi.fn().mockReturnThis();
  const end = vi.fn().mockReturnThis();
  const status = vi.fn().mockReturnValue({ json, end });
  const res = {
    locals: { requestId: 'req-test-1' },
    status,
    json,
    end,
  } as unknown as Response;
  return { res, status, json, end };
}

describe('API Response Formatting and Errors', () => {
  it('formats standard success response envelope', () => {
    const { res, status, json } = createMockResponse();
    sendSuccess(res, { ok: true }, 200);
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: { ok: true },
        meta: expect.objectContaining({
          requestId: 'req-test-1',
        }),
      }),
    );
  });

  it('formats standard error response envelope', () => {
    const { res, status, json } = createMockResponse();
    const err = new ValidationError('Invalid input', [{ field: 'name', message: 'Required' }]);
    sendError(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details,
    });
    expect(status).toHaveBeenCalledWith(422);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: [{ field: 'name', message: 'Required' }],
        },
      }),
    );
  });

  it('returns 204 without JSON body', () => {
    const { res, status, end, json } = createMockResponse();
    sendNoContent(res);
    expect(status).toHaveBeenCalledWith(204);
    expect(end).toHaveBeenCalled();
    expect(json).not.toHaveBeenCalled();
  });

  it('sets proper status codes on typed errors', () => {
    const authErr = new AuthenticationRequiredError();
    expect(authErr.statusCode).toBe(401);
    expect(authErr.code).toBe('AUTHENTICATION_REQUIRED');
  });
});
