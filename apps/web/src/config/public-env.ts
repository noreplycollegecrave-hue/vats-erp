export const publicEnv = {
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api/v1',
  appEnv: process.env.NEXT_PUBLIC_APP_ENV ?? 'local',
  appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? '0.1.0',
} as const;
