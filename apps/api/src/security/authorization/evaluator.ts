import type {
  AuthenticatedPrincipal,
  AuthorizationDecision,
  PermissionCode,
  ResourceScope,
} from '@vats/contracts';

export interface EvaluateAuthorizationInput {
  principal: AuthenticatedPrincipal | null;
  permission: PermissionCode;
  scope: ResourceScope;
  now?: Date;
  requireOwnership?: boolean;
}

export function evaluateAuthorization(input: EvaluateAuthorizationInput): AuthorizationDecision {
  const { principal, permission, scope } = input;
  const now = input.now ?? new Date();

  if (!principal) {
    return { allowed: false, reason: 'No authenticated principal', matchedRoles: [] };
  }

  if (principal.status !== 'active') {
    return {
      allowed: false,
      reason: `Principal status is ${principal.status}`,
      matchedRoles: [],
    };
  }

  const membership = principal.memberships.find((m) => m.companyId === scope.companyId);
  if (membership?.status !== 'active') {
    return {
      allowed: false,
      reason: 'No active membership in target company',
      matchedRoles: [],
    };
  }

  if (input.requireOwnership && scope.ownerUserId && scope.ownerUserId !== principal.userId) {
    return {
      allowed: false,
      reason: 'Principal is not the owner of the target resource',
      matchedRoles: [],
    };
  }

  const matchedRoles: string[] = [];

  for (const assignment of principal.roleAssignments) {
    if (assignment.companyId !== scope.companyId) {
      continue;
    }

    const validFrom = new Date(assignment.validFrom);
    if (validFrom > now) {
      continue;
    }

    if (assignment.validUntil !== null) {
      const validUntil = new Date(assignment.validUntil);
      if (validUntil <= now) {
        continue;
      }
    }

    if (assignment.plantId !== null) {
      if (!scope.plantId || assignment.plantId !== scope.plantId) {
        continue;
      }
    }

    if (assignment.permissions.includes(permission)) {
      matchedRoles.push(assignment.roleCode);
    }
  }

  if (matchedRoles.length === 0) {
    return {
      allowed: false,
      reason: `Missing permission ${permission} for target scope`,
      matchedRoles: [],
    };
  }

  return {
    allowed: true,
    reason: 'Authorized',
    matchedRoles,
  };
}
