import type { ErrorCode, ErrorDetail } from '@vats/contracts';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details: ErrorDetail[];
  public readonly isOperational: boolean;

  constructor(
    message: string,
    options: {
      statusCode: number;
      code: ErrorCode;
      details?: ErrorDetail[];
      isOperational?: boolean;
    },
  ) {
    super(message);
    this.name = new.target.name;
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.details = options.details ?? [];
    this.isOperational = options.isOperational ?? true;
  }
}

export class InvalidRequestError extends AppError {
  constructor(message = 'Invalid request', details: ErrorDetail[] = []) {
    super(message, { statusCode: 400, code: 'INVALID_REQUEST', details });
  }
}

export class AuthenticationRequiredError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, { statusCode: 401, code: 'AUTHENTICATION_REQUIRED' });
  }
}

export class PermissionDeniedError extends AppError {
  constructor(message = 'Permission denied') {
    super(message, { statusCode: 403, code: 'PERMISSION_DENIED' });
  }
}

export class ResourceNotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, { statusCode: 404, code: 'RESOURCE_NOT_FOUND' });
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(message, { statusCode: 409, code: 'CONFLICT' });
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation error', details: ErrorDetail[] = []) {
    super(message, { statusCode: 422, code: 'VALIDATION_ERROR', details });
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Service temporarily unavailable') {
    super(message, { statusCode: 503, code: 'SERVICE_UNAVAILABLE' });
  }
}
