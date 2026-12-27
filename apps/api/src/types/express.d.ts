import type { RequestContext } from '@vats/contracts';

declare global {
  namespace Express {
    interface Locals {
      requestId: string;
      requestContext?: RequestContext;
    }
  }
}

export {};
