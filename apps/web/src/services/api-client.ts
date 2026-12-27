import { createApiClient } from '@vats/api-client';

import { publicEnv } from '@/config/public-env';

export const apiClient = createApiClient({
  baseUrl: publicEnv.apiBaseUrl,
  timeoutMs: 8000,
});
