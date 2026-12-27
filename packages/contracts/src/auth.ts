import type { PermissionCode } from './authorization.js';

export type AuthenticationLevel = 'partial_company_select' | 'password' | 'mfa';

export interface AuthCompanyMembershipSummary {
  membershipId: string;
  companyId: string;
  companyCode: string;
  companyName: string;
  employeeCode: string | null;
  roles: {
    roleId: string;
    roleCode: string;
    roleName: string;
    plantId: string | null;
  }[];
}

export interface AuthUserSummary {
  userId: string;
  normalizedEmail: string;
  displayName: string;
  status: string;
  mfaEnabled: boolean;
  mfaRequired: boolean;
  recoveryCodesRemaining: number;
  lastLoginAt: string | null;
  passwordChangedAt: string | null;
  mustChangePassword: boolean;
}

export interface AuthMeData {
  authenticated: boolean;
  authenticationLevel: AuthenticationLevel;
  user: AuthUserSummary;
  activeCompany: AuthCompanyMembershipSummary | null;
  memberships: AuthCompanyMembershipSummary[];
  permissions: PermissionCode[];
  activeSessionsCount: number;
  recentlyReauthenticated: boolean;
}

export type LoginNextStep =
  | 'authenticated'
  | 'mfa_required'
  | 'mfa_setup_required'
  | 'company_selection_required'
  | 'password_change_required';

export interface LoginResponseData {
  nextStep: LoginNextStep;
  challengeToken?: string | undefined;
  user?: AuthUserSummary | undefined;
  activeCompany?: AuthCompanyMembershipSummary | null | undefined;
  memberships?: AuthCompanyMembershipSummary[] | undefined;
}

export interface CsrfTokenData {
  csrfToken: string;
}

export interface MfaSetupData {
  otpauthUri: string;
  qrCodeDataUrl: string;
  manualEntryKey: string;
  issuer: string;
  accountName: string;
}

export interface MfaRecoveryCodesData {
  recoveryCodes: string[];
  remainingCount: number;
}

export interface AuthSessionItem {
  id: string;
  deviceLabel: string;
  browserFamily: string;
  operatingSystem: string;
  ipAddress: string | null;
  authenticationLevel: AuthenticationLevel;
  activeCompanyId: string | null;
  createdAt: string;
  authenticatedAt: string;
  lastActivityAt: string;
  isCurrent: boolean;
}

export interface LoginHistoryItem {
  id: string;
  companyId: string | null;
  identifierReference: string;
  ipReference: string;
  outcome: 'success' | 'failure' | 'restricted';
  failureCategory: string | null;
  attemptedAt: string;
}

export interface SecurityEventItem {
  id: string;
  companyId: string | null;
  eventType: string;
  severity: 'info' | 'warning' | 'high';
  requestId: string;
  safeMetadata: Record<string, unknown>;
  createdAt: string;
}

export interface InvitationVerifyData {
  valid: boolean;
  companyCode: string;
  companyName: string;
  normalizedEmail: string;
  displayName: string;
  userStatus: string;
  requiresPasswordCreation: boolean;
  mfaRequired: boolean;
}
