import type { ApiErrorResponse, ApiSuccessResponse, ErrorCode, ErrorDetail } from '@vats/contracts';
import type { Response } from 'express';

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
): Response<ApiSuccessResponse<T>> {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    meta: {
      requestId: res.locals.requestId,
      timestamp: new Date().toISOString(),
    },
  };
  return res.status(statusCode).json(payload) as Response<ApiSuccessResponse<T>>;
}

export function sendError(
  res: Response,
  options: {
    statusCode: number;
    code: ErrorCode;
    message: string;
    details?: ErrorDetail[];
  },
): Response<ApiErrorResponse> {
  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: options.code,
      message: options.message,
      details: options.details ?? [],
    },
    meta: {
      requestId: res.locals.requestId,
      timestamp: new Date().toISOString(),
    },
  };
  return res.status(options.statusCode).json(payload) as Response<ApiErrorResponse>;
}

export function sendNoContent(res: Response): Response {
  return res.status(204).end();
}
