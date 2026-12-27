import { describe, expect, it } from 'vitest';

import { evaluateAuthorization } from '../../apps/api/src/security/authorization/evaluator.js';

import type { AuthenticatedPrincipal } from '@vats/contracts';

const COMPANY_A = '11111111-1111-4111-8111-111111111101';
const COMPANY_B = '11111111-1111-4111-8111-111111111102';
const PLANT_A = '33333333-3333-4333-8333-333333333301';
const PLANT_OTHER = '33333333-3333-4333-8333-333333333399';

function createPrincipal(overrides?: Partial<AuthenticatedPrincipal>): AuthenticatedPrincipal {
  return {
    userId: '44444444-4444-4444-8444-444444444401',
    normalizedEmail: 'operator@example.test',
    displayName: 'Operator A',
    status: 'active',
    memberships: [{ membershipId: 'm-1', companyId: COMPANY_A, status: 'active' }],
    roleAssignments: [
      {
        roleId: 'r-1',
        roleCode: 'PLANT_AUDITOR',
        companyId: COMPANY_A,
        plantId: PLANT_A,
        permissions: ['inventory.read', 'audit.read'],
        validFrom: '2025-01-01T00:00:00.000Z',
        validUntil: null,
      },
    ],
    ...overrides,
  };
}

describe('Authorization Evaluator', () => {
  it('denies unauthenticated null principal', () => {
    const decision = evaluateAuthorization({
      principal: null,
      permission: 'inventory.read',
      scope: { companyId: COMPANY_A, plantId: PLANT_A },
    });
    expect(decision.allowed).toBe(false);
  });

  it('allows matching company, plant, active status, and permission', () => {
    const decision = evaluateAuthorization({
      principal: createPrincipal(),
      permission: 'inventory.read',
      scope: { companyId: COMPANY_A, plantId: PLANT_A },
    });
    expect(decision.allowed).toBe(true);
    expect(decision.matchedRoles).toEqual(['PLANT_AUDITOR']);
  });

  it('denies cross-company access when user lacks membership in target company', () => {
    const decision = evaluateAuthorization({
      principal: createPrincipal(),
      permission: 'inventory.read',
      scope: { companyId: COMPANY_B, plantId: PLANT_A },
    });
    expect(decision.allowed).toBe(false);
  });

  it('denies access to a different plant when role is plant-scoped', () => {
    const decision = evaluateAuthorization({
      principal: createPrincipal(),
      permission: 'inventory.read',
      scope: { companyId: COMPANY_A, plantId: PLANT_OTHER },
    });
    expect(decision.allowed).toBe(false);
  });

  it('denies expired role assignments', () => {
    const principal = createPrincipal({
      roleAssignments: [
        {
          roleId: 'r-1',
          roleCode: 'PLANT_AUDITOR',
          companyId: COMPANY_A,
          plantId: null,
          permissions: ['inventory.read'],
          validFrom: '2025-01-01T00:00:00.000Z',
          validUntil: '2025-06-01T00:00:00.000Z',
        },
      ],
    });
    const decision = evaluateAuthorization({
      principal,
      permission: 'inventory.read',
      scope: { companyId: COMPANY_A },
      now: new Date('2026-01-01T00:00:00.000Z'),
    });
    expect(decision.allowed).toBe(false);
  });

  it('denies suspended principal', () => {
    const decision = evaluateAuthorization({
      principal: createPrincipal({ status: 'suspended' }),
      permission: 'inventory.read',
      scope: { companyId: COMPANY_A, plantId: PLANT_A },
    });
    expect(decision.allowed).toBe(false);
  });
});
