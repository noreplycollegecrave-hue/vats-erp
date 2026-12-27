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
      '/auth/csrf': {
        get: {
          summary: 'Issue CSRF token',
          responses: { '200': { description: 'CSRF token issued' } },
        },
      },
      '/auth/login': {
        post: {
          summary: 'Employee ID or email login',
          responses: {
            '200': { description: 'Authenticated or MFA/company step required' },
            '401': { description: 'Invalid credentials' },
          },
        },
      },
      '/auth/logout': {
        post: {
          summary: 'Logout current session',
          responses: { '200': { description: 'Logged out' } },
        },
      },
      '/auth/logout-all': {
        post: {
          summary: 'Logout all user sessions',
          responses: { '200': { description: 'All sessions revoked' } },
        },
      },
      '/auth/me': {
        get: {
          summary: 'Get authenticated user & company context',
          responses: {
            '200': { description: 'Current session context' },
            '401': { description: 'Authentication required' },
          },
        },
      },
      '/auth/reauthenticate': {
        post: {
          summary: 'Reauthenticate for sensitive actions',
          responses: { '200': { description: 'Reauthenticated' } },
        },
      },
      '/auth/forgot-password': {
        post: {
          summary: 'Request password reset',
          responses: { '200': { description: 'Generic reset acknowledgement' } },
        },
      },
      '/auth/reset-password': {
        post: {
          summary: 'Complete password reset',
          responses: { '200': { description: 'Password reset' } },
        },
      },
      '/auth/change-password': {
        post: {
          summary: 'Change password',
          responses: { '200': { description: 'Password changed' } },
        },
      },
      '/auth/invitations/verify': {
        post: {
          summary: 'Verify account activation invitation',
          responses: { '200': { description: 'Invitation valid' } },
        },
      },
      '/auth/invitations/accept': {
        post: {
          summary: 'Accept account invitation and activate',
          responses: { '200': { description: 'Account activated' } },
        },
      },
      '/auth/mfa/setup': {
        post: {
          summary: 'Begin TOTP MFA enrollment',
          responses: { '200': { description: 'QR code and URI returned' } },
        },
      },
      '/auth/mfa/confirm': {
        post: {
          summary: 'Confirm TOTP MFA and generate recovery codes',
          responses: { '200': { description: 'MFA active and recovery codes issued' } },
        },
      },
      '/auth/mfa/verify': {
        post: {
          summary: 'Verify TOTP code during login',
          responses: { '200': { description: 'MFA verified' } },
        },
      },
      '/auth/mfa/recovery/verify': {
        post: {
          summary: 'Verify MFA recovery code during login',
          responses: { '200': { description: 'Recovery code accepted' } },
        },
      },
      '/auth/mfa/recovery/regenerate': {
        post: {
          summary: 'Regenerate MFA recovery codes',
          responses: { '200': { description: 'New recovery codes issued' } },
        },
      },
      '/auth/mfa/disable': {
        post: {
          summary: 'Disable MFA (non-privileged accounts)',
          responses: { '200': { description: 'MFA disabled' } },
        },
      },
      '/auth/companies': {
        get: {
          summary: 'List active company memberships',
          responses: { '200': { description: 'Memberships returned' } },
        },
      },
      '/auth/select-company': {
        post: {
          summary: 'Select initial active company',
          responses: { '200': { description: 'Company selected and session rotated' } },
        },
      },
      '/auth/switch-company': {
        post: {
          summary: 'Switch active company',
          responses: { '200': { description: 'Company switched and session rotated' } },
        },
      },
      '/auth/sessions': {
        get: {
          summary: 'List active sessions for current user',
          responses: { '200': { description: 'Sessions returned' } },
        },
      },
      '/auth/sessions/{sessionId}': {
        delete: {
          summary: 'Revoke a specific session',
          responses: { '200': { description: 'Session revoked' } },
        },
      },
      '/auth/sessions/revoke-others': {
        post: {
          summary: 'Revoke all other sessions',
          responses: { '200': { description: 'Other sessions revoked' } },
        },
      },
      '/auth/login-history': {
        get: {
          summary: 'List recent login attempts',
          responses: { '200': { description: 'Login history returned' } },
        },
      },
      '/auth/security-events': {
        get: {
          summary: 'List recent security events',
          responses: { '200': { description: 'Security events returned' } },
        },
      },
    },
  };
}
