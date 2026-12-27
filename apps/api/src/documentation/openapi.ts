export function createOpenApiSpec(options: { version: string; environment: string }) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'VATS ERP API',
      version: options.version,
      description:
        'VATS ERP Phase 1 Foundation API. Authentication and business modules will be introduced in Phase 2+.',
    },
    servers: [
      {
        url: '/api/v1',
        description: `Current (${options.environment})`,
      },
    ],
    components: {
      schemas: {
        ApiMeta: {
          type: 'object',
          required: ['requestId', 'timestamp'],
          properties: {
            requestId: { type: 'string' },
            timestamp: { type: 'string', format: 'date-time' },
          },
        },
        ApiError: {
          type: 'object',
          required: ['success', 'error', 'meta'],
          properties: {
            success: { type: 'boolean', enum: [false] },
            error: {
              type: 'object',
              required: ['code', 'message', 'details'],
              properties: {
                code: {
                  type: 'string',
                  enum: [
                    'INVALID_REQUEST',
                    'AUTHENTICATION_REQUIRED',
                    'PERMISSION_DENIED',
                    'RESOURCE_NOT_FOUND',
                    'CONFLICT',
                    'VALIDATION_ERROR',
                    'RATE_LIMIT_EXCEEDED',
                    'INTERNAL_SERVER_ERROR',
                    'SERVICE_UNAVAILABLE',
                  ],
                },
                message: { type: 'string' },
                details: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      message: { type: 'string' },
                      code: { type: 'string' },
                    },
                  },
                },
              },
            },
            meta: { $ref: '#/components/schemas/ApiMeta' },
          },
        },
      },
    },
    paths: {
      '/health/live': {
        get: {
          summary: 'API Liveness Check',
          description: 'Verifies that the Express API process is running.',
          responses: {
            '200': {
              description: 'API process is alive',
            },
          },
        },
      },
      '/health/ready': {
        get: {
          summary: 'API Readiness Check',
          description: 'Verifies PostgreSQL connectivity and applied database migrations.',
          responses: {
            '200': { description: 'All required dependencies are ready' },
            '503': {
              description: 'One or more required dependencies are unavailable',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ApiError' },
                },
              },
            },
          },
        },
      },
      '/system/status': {
        get: {
          summary: 'System Status Diagnostics',
          description:
            'Reports real-time API, database, migration, and worker heartbeat status. Restricted in production.',
          responses: {
            '200': { description: 'System status returned' },
            '401': { description: 'Authentication required in production' },
          },
        },
      },
      '/system/verification-job': {
        post: {
          summary: 'Enqueue Phase 1 Verification Job',
          description:
            'Enqueues an idempotent harmless verification job to the PostgreSQL-backed worker queue. Restricted in production.',
          requestBody: {
            required: false,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    idempotencyKey: {
                      type: 'string',
                      minLength: 3,
                      maxLength: 128,
                      pattern: '^[a-zA-Z0-9_-]+$',
                    },
                    note: { type: 'string', maxLength: 200 },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'Verification job queued' },
            '422': {
              description: 'Validation error',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ApiError' },
                },
              },
            },
          },
        },
      },
      '/version': {
        get: {
          summary: 'Public Application Version',
          description: 'Returns public-safe application name, version, and API version.',
          responses: {
            '200': { description: 'Version information returned' },
          },
        },
      },
    },
  };
}
