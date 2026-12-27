import crypto from 'node:crypto';

import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';

import { digestToken } from '../crypto/token-crypto.js';

export async function createTotpEnrollment(options: {
  issuer: string;
  accountName: string;
}): Promise<{
  secretBase32: string;
  otpauthUri: string;
  qrCodeDataUrl: string;
}> {
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: options.issuer,
    label: options.accountName,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });

  const otpauthUri = totp.toString();
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUri, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 220,
  });

  return {
    secretBase32: secret.base32,
    otpauthUri,
    qrCodeDataUrl,
  };
}

export function verifyTotpCode(options: {
  secretBase32: string;
  code: string;
  issuer: string;
  accountName: string;
  lastAcceptedTimeStep: number | null;
  nowMs?: number;
}): { valid: boolean; matchedTimeStep: number | null } {
  const nowMs = options.nowMs ?? Date.now();
  const totp = new OTPAuth.TOTP({
    issuer: options.issuer,
    label: options.accountName,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(options.secretBase32),
  });

  const delta = totp.validate({
    token: options.code,
    window: 1,
    timestamp: nowMs,
  });

  if (delta === null) {
    return { valid: false, matchedTimeStep: null };
  }

  const currentStep = Math.floor(nowMs / 1000 / 30);
  const matchedTimeStep = currentStep + delta;

  if (options.lastAcceptedTimeStep !== null && matchedTimeStep <= options.lastAcceptedTimeStep) {
    return { valid: false, matchedTimeStep: null };
  }

  return { valid: true, matchedTimeStep };
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRecoveryCodes(count = 10): {
  plaintextCodes: string[];
  codeHashes: string[];
} {
  const plaintextCodes: string[] = [];
  const codeHashes: string[] = [];

  for (let i = 0; i < count; i++) {
    let raw = '';
    const bytes = crypto.randomBytes(12);
    for (let j = 0; j < 12; j++) {
      const byte = bytes[j] ?? 0;
      raw += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length] ?? 'A';
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
    plaintextCodes.push(formatted);
    codeHashes.push(digestToken(formatted.replace(/-/g, '').toUpperCase()));
  }

  return { plaintextCodes, codeHashes };
}

export function normalizeRecoveryCodeDigest(input: string): string {
  return digestToken(input.replace(/[\s-]/g, '').toUpperCase());
}
