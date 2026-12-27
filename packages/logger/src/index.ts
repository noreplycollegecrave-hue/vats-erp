import pino, { type DestinationStream, type LoggerOptions } from 'pino';

export type LogLevel = 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';

export interface CreateLoggerOptions {
  service: string;
  environment: string;
  level?: LogLevel;
  pretty?: boolean;
  destination?: DestinationStream;
}

export const REDACTED_FIELDS: readonly string[] = [
  'password',
  '*.password',
  'passwordHash',
  '*.passwordHash',
  'sessionId',
  '*.sessionId',
  'sessionToken',
  '*.sessionToken',
  'cookie',
  '*.cookie',
  'req.headers.cookie',
  'req.headers.authorization',
  'headers.cookie',
  'headers.authorization',
  'authorization',
  '*.authorization',
  'apiKey',
  '*.apiKey',
  'secret',
  '*.secret',
  'token',
  '*.token',
  'accessKeyId',
  'secretAccessKey',
  'databaseUrl',
  'DATABASE_URL',
  'MIGRATION_DATABASE_URL',
  'WORKER_DATABASE_URL',
  'SESSION_SECRET',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
];

export function createLogger(options: CreateLoggerOptions) {
  const pinoOptions: LoggerOptions = {
    name: options.service,
    level: options.level ?? 'info',
    base: {
      app: 'VATS ERP',
      service: options.service,
      environment: options.environment,
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [...REDACTED_FIELDS],
      censor: '[REDACTED]',
    },
    formatters: {
      level(label) {
        return { severity: label };
      },
    },
  };

  if (options.pretty && !options.destination) {
    return pino({
      ...pinoOptions,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      },
    });
  }

  return options.destination ? pino(pinoOptions, options.destination) : pino(pinoOptions);
}

export type AppLogger = ReturnType<typeof createLogger>;
