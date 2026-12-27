import crypto from 'node:crypto';

import {
  VERIFICATION_JOB_NAME,
  type JobQueueClient,
} from '../../infrastructure/jobs/verification-queue.js';

import type { HealthRepository } from './health.repository.js';
import type {
  LiveHealthData,
  ReadyHealthData,
  SystemStatusData,
  VerificationJobTriggerData,
  VersionData,
} from '@vats/contracts';

export interface HealthServiceConfig {
  appName: string;
  appVersion: string;
  environment: string;
  workerStaleAfterMs: number;
}

export class HealthService {
  constructor(
    private readonly repository: HealthRepository,
    private readonly config: HealthServiceConfig,
    private readonly jobQueue?: JobQueueClient,
  ) {}

  getLiveHealth(): LiveHealthData {
    return {
      status: 'ok',
      service: 'vats-erp-api',
      uptimeSeconds: Number(process.uptime().toFixed(2)),
    };
  }

  async getReadyHealth(): Promise<{ ready: boolean; data: ReadyHealthData }> {
    const dbCheck = await this.repository.checkDatabaseConnectivity();
    if (!dbCheck.connected) {
      return {
        ready: false,
        data: {
          status: 'unavailable',
          checks: {
            database: {
              status: 'unavailable',
              latencyMs: dbCheck.latencyMs,
              message: 'PostgreSQL connection failed',
            },
            migrations: {
              status: 'unavailable',
              message: 'Skipped because database is unavailable',
            },
          },
        },
      };
    }

    const migrationCheck = await this.repository.checkMigrations();
    const ready = migrationCheck.available;

    return {
      ready,
      data: {
        status: ready ? 'ready' : 'unavailable',
        checks: {
          database: {
            status: 'healthy',
            latencyMs: dbCheck.latencyMs,
          },
          migrations: migrationCheck.available
            ? {
                status: 'healthy',
                message: `${migrationCheck.appliedCount ?? 0} migration(s) applied`,
              }
            : {
                status: 'unavailable',
                message: 'Required database migrations are not applied',
              },
        },
      },
    };
  }

  async getSystemStatus(): Promise<SystemStatusData> {
    const dbCheck = await this.repository.checkDatabaseConnectivity();
    const migrationCheck = dbCheck.connected
      ? await this.repository.checkMigrations()
      : { available: false, appliedCount: null };
    const workerSummary = dbCheck.connected
      ? await this.repository.getWorkerHeartbeatSummary(this.config.workerStaleAfterMs)
      : { available: false, activeWorkers: 0, lastHeartbeatAt: null };

    return {
      application: {
        name: this.config.appName,
        version: this.config.appVersion,
        environment: this.config.environment,
        phase: 1,
        phaseName: 'Project Foundation and System Architecture',
      },
      services: {
        api: 'healthy',
        database: dbCheck.connected ? 'healthy' : 'unavailable',
        migrations: !dbCheck.connected
          ? 'unavailable'
          : migrationCheck.available
            ? 'healthy'
            : 'degraded',
        worker: !dbCheck.connected
          ? 'unavailable'
          : workerSummary.activeWorkers > 0
            ? 'healthy'
            : 'unavailable',
      },
      worker: {
        activeWorkers: workerSummary.activeWorkers,
        lastHeartbeatAt: workerSummary.lastHeartbeatAt,
        staleAfterMs: this.config.workerStaleAfterMs,
      },
      migrations: {
        appliedCount: migrationCheck.appliedCount,
        status: !dbCheck.connected
          ? 'unavailable'
          : migrationCheck.available
            ? 'up_to_date'
            : 'pending_or_unknown',
      },
      checkedAt: new Date().toISOString(),
    };
  }

  getVersion(): VersionData {
    return {
      name: this.config.appName,
      version: this.config.appVersion,
      environment: this.config.environment,
      apiVersion: 'v1',
    };
  }

  async triggerVerificationJob(input: {
    idempotencyKey?: string;
    note?: string;
    requestId: string;
  }): Promise<VerificationJobTriggerData> {
    if (!this.jobQueue) {
      throw new Error('Job queue client is not configured');
    }

    const idempotencyKey = input.idempotencyKey ?? `verify-${crypto.randomUUID()}`;
    const queuedAt = new Date().toISOString();
    const jobId = await this.jobQueue.enqueueVerificationJob({
      idempotencyKey,
      ...(input.note ? { note: input.note } : {}),
      requestedAt: queuedAt,
      requestId: input.requestId,
    });

    return {
      jobId,
      jobName: VERIFICATION_JOB_NAME,
      idempotencyKey,
      queuedAt,
    };
  }
}
