export type PermissionCode =
  | 'users.read'
  | 'users.create'
  | 'users.update'
  | 'roles.manage'
  | 'inventory.read'
  | 'inventory.issue'
  | 'purchase.create'
  | 'purchase.approve'
  | 'finance.read'
  | 'finance.approve'
  | 'reports.export'
  | 'audit.read'
  | 'system.diagnostics.read';

export type PrincipalStatus = 'active' | 'inactive' | 'suspended';

export interface RoleAssignmentRecord {
  roleId: string;
  roleCode: string;
  companyId: string;
  plantId: string | null;
  permissions: readonly PermissionCode[];
  validFrom: string;
  validUntil: string | null;
}

export interface AuthenticatedPrincipal {
  userId: string;
  normalizedEmail: string;
  displayName: string;
  status: PrincipalStatus;
  memberships: readonly {
    membershipId: string;
    companyId: string;
    status: 'active' | 'inactive' | 'suspended';
  }[];
  roleAssignments: readonly RoleAssignmentRecord[];
}

export interface CompanyContext {
  companyId: string;
  membershipId: string;
  plantId?: string;
}

export interface RequestContext {
  requestId: string;
  principal: AuthenticatedPrincipal | null;
  companyContext: CompanyContext | null;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface Role {
  id: string;
  companyId: string;
  roleCode: string;
  name: string;
  description: string | null;
  status: 'active' | 'inactive';
}

export interface Permission {
  id: string;
  permissionCode: PermissionCode;
  module: string;
  action: string;
  description: string | null;
}

export interface ResourceScope {
  companyId: string;
  plantId?: string;
  ownerUserId?: string;
}

export interface AuthorizationDecision {
  allowed: boolean;
  reason: string;
  matchedRoles: readonly string[];
}
