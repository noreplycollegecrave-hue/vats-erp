import { Writable } from 'node:stream';

import { createLogger } from '@vats/logger';
import { describe, expect, it } from 'vitest';

describe('Structured Logger Redaction', () => {
  it('redacts sensitive credentials, cookies, and authorization headers', () => {
    const chunks: string[] = [];
    const destination = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(String(chunk));
        callback();
      },
    });

    const logger = createLogger({
      service: 'vats-api-test',
      environment: 'test',
      level: 'info',
      destination,
    });

    logger.info(
      {
        requestId: 'req-123',
        password: 'super-secret-password',
        sessionId: 'sess-abc',
        apiKey: 'key-xyz',
        headers: {
          authorization: 'Bearer secret-token',
          cookie: 'sid=secret-cookie',
        },
      },
      'Testing redaction',
    );

    const output = chunks.join('');
    expect(output).not.toContain('super-secret-password');
    expect(output).not.toContain('sess-abc');
    expect(output).not.toContain('key-xyz');
    expect(output).not.toContain('Bearer secret-token');
    expect(output).not.toContain('sid=secret-cookie');
    expect(output).toContain('[REDACTED]');
    expect(output).toContain('req-123');
  });
});
