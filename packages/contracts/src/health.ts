export type ServiceHealthState = 'healthy' | 'degraded' | 'unavailable';

export interface LiveHealthData {
  status: 'ok';
  service: string;
  uptimeSeconds: number;
}

export interface ReadyCheckItem {
  status: ServiceHealthState;
  latencyMs?: number | undefined;
  message?: string | undefined;
}

export interface ReadyHealthData {
  status: 'ready' | 'unavailable';
  checks: {
    database: ReadyCheckItem;
    migrations: ReadyCheckItem;
  };
}

export interface SystemStatusData {
  application: {
    name: string;
    version: string;
    environment: string;
    phase: number;
    phaseName: string;
  };
  services: {
    api: ServiceHealthState;
    database: ServiceHealthState;
    migrations: ServiceHealthState;
    worker: ServiceHealthState;
  };
  worker: {
    activeWorkers: number;
    lastHeartbeatAt: string | null;
    staleAfterMs: number;
  };
  migrations: {
    appliedCount: number | null;
    status: 'up_to_date' | 'pending_or_unknown' | 'unavailable';
  };
  checkedAt: string;
}

export interface VersionData {
  name: string;
  version: string;
  environment: string;
  apiVersion: string;
}

export interface VerificationJobTriggerData {
  jobId: string;
  jobName: string;
  idempotencyKey: string;
  queuedAt: string;
}
