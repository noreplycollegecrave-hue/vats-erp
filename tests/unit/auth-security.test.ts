import { passwordPolicySchema } from '@vats/validation';
import * as OTPAuth from 'otpauth';
import { describe, expect, it } from 'vitest';

import {
  decryptSecret,
  digestToken,
  encryptSecret,
  generateOpaqueToken,
} from '../../apps/api/src/modules/auth/crypto/token-crypto.js';
import {
  issuePreAuthCsrfToken,
  verifyPreAuthCsrfToken,
} from '../../apps/api/src/modules/auth/csrf/csrf.middleware.js';
import {
  createTotpEnrollment,
  generateRecoveryCodes,
  normalizeRecoveryCodeDigest,
  verifyTotpCode,
} from '../../apps/api/src/modules/auth/mfa/totp.service.js';
import {
  hashPassword,
  verifyPassword,
} from '../../apps/api/src/modules/auth/password/password.service.js';
import { sanitizeReturnUrl } from '../../apps/web/src/features/auth/utilities/redirect.js';

describe('Phase 2 Authentication Security Unit Tests', () => {
  it('hashes and verifies Argon2id passwords including spaces and Unicode', async () => {
    const passphrase = 'VATS Steel Fabrication 2026 — पीईबी!';
    const hash = await hashPassword(passphrase, {
      memoryCostKiB: 19456,
      iterations: 2,
      parallelism: 1,
    });

    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, passphrase)).toBe(true);
    expect(await verifyPassword(hash, `${passphrase}x`)).toBe(false);
  });

  it('enforces password policy (minimum 15 chars, rejects common passwords)', () => {
    expect(passwordPolicySchema.safeParse('short-pass').success).toBe(false);
    expect(passwordPolicySchema.safeParse('password1234567').success).toBe(false);
    expect(passwordPolicySchema.safeParse('aaaaaaaaaaaaaaa').success).toBe(false);
    expect(
      passwordPolicySchema.safeParse('engineering structural steel fabrication 2026').success,
    ).toBe(true);
  });

  it('encrypts and decrypts MFA secrets with AES-256-GCM', () => {
    const key = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const secret = 'JBSWY3DPEHPK3PXP';
    const encrypted = encryptSecret(secret, key, 1);

    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(encrypted).not.toContain(secret);
    expect(decryptSecret(encrypted, key)).toBe(secret);
  });

  it('enrolls TOTP, verifies valid code, and prevents time-step replay', async () => {
    const enrollment = await createTotpEnrollment({
      issuer: 'VATS ERP',
      accountName: 'operator@vatsgroup.co.in',
    });
    expect(enrollment.qrCodeDataUrl.startsWith('data:image/png;base64,')).toBe(true);

    const nowMs = Date.now();
    const totp = new OTPAuth.TOTP({
      issuer: 'VATS ERP',
      label: 'operator@vatsgroup.co.in',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(enrollment.secretBase32),
    });
    const code = totp.generate({ timestamp: nowMs });

    const first = verifyTotpCode({
      secretBase32: enrollment.secretBase32,
      code,
      issuer: 'VATS ERP',
      accountName: 'operator@vatsgroup.co.in',
      lastAcceptedTimeStep: null,
      nowMs,
    });
    expect(first.valid).toBe(true);
    expect(first.matchedTimeStep).not.toBeNull();

    // Replay of same time step must be rejected
    const replay = verifyTotpCode({
      secretBase32: enrollment.secretBase32,
      code,
      issuer: 'VATS ERP',
      accountName: 'operator@vatsgroup.co.in',
      lastAcceptedTimeStep: first.matchedTimeStep,
      nowMs,
    });
    expect(replay.valid).toBe(false);
  });

  it('generates 10 unique recovery codes and normalizes digests', () => {
    const { plaintextCodes, codeHashes } = generateRecoveryCodes(10);
    expect(plaintextCodes).toHaveLength(10);
    expect(new Set(codeHashes).size).toBe(10);
    expect(normalizeRecoveryCodeDigest(plaintextCodes[0]!.toLowerCase())).toBe(codeHashes[0]);
  });

  it('signs and verifies pre-auth CSRF tokens and hashes opaque tokens', () => {
    const secret = 'test-session-secret-at-least-32-chars-long';
    const token = issuePreAuthCsrfToken(secret);
    expect(verifyPreAuthCsrfToken(token, secret)).toBe(true);
    expect(verifyPreAuthCsrfToken(`${token}tamper`, secret)).toBe(false);

    const raw = generateOpaqueToken(32);
    expect(digestToken(raw)).toHaveLength(64);
  });

  it('sanitizes return URLs to prevent open redirects', () => {
    expect(sanitizeReturnUrl('/settings/security')).toBe('/settings/security');
    expect(sanitizeReturnUrl('https://evil.example.com')).toBe('/dashboard');
    expect(sanitizeReturnUrl('//evil.example.com')).toBe('/dashboard');
    expect(sanitizeReturnUrl('/login')).toBe('/dashboard');
  });
});
