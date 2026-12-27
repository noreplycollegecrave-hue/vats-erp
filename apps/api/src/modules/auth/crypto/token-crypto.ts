import crypto from 'node:crypto';

export function generateOpaqueToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

export function digestToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function encryptSecret(plaintext: string, hexKey: string, keyVersion: number): string {
  const key = Buffer.from(hexKey, 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v${keyVersion}:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string, hexKey: string): string {
  const parts = payload.split(':');
  if (parts.length !== 4) {
    throw new Error('Invalid encrypted secret format');
  }
  const [, ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('Malformed encrypted secret payload');
  }
  const key = Buffer.from(hexKey, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

export function parseUserAgent(ua: string | undefined): {
  browserFamily: string;
  operatingSystem: string;
  deviceLabel: string;
} {
  if (!ua) {
    return {
      browserFamily: 'Unknown Browser',
      operatingSystem: 'Unknown OS',
      deviceLabel: 'Unknown Device',
    };
  }
  let browserFamily = 'Browser';
  if (ua.includes('Edg/')) browserFamily = 'Microsoft Edge';
  else if (ua.includes('Chrome/')) browserFamily = 'Chrome';
  else if (ua.includes('Firefox/')) browserFamily = 'Firefox';
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browserFamily = 'Safari';

  let operatingSystem = 'Unknown OS';
  if (ua.includes('Mac OS X') || ua.includes('Macintosh')) operatingSystem = 'macOS';
  else if (ua.includes('Windows')) operatingSystem = 'Windows';
  else if (ua.includes('Android')) operatingSystem = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) operatingSystem = 'iOS';
  else if (ua.includes('Linux')) operatingSystem = 'Linux';

  return {
    browserFamily,
    operatingSystem,
    deviceLabel: `${browserFamily} on ${operatingSystem}`,
  };
}

export function maskIpAddress(ip: string | undefined): string {
  if (!ip) return 'unknown';
  const clean = ip.replace(/^::ffff:/, '');
  if (clean.includes('.')) {
    const parts = clean.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
    }
  }
  if (clean.includes(':')) {
    const parts = clean.split(':').slice(0, 3);
    return `${parts.join(':')}::/48`;
  }
  return 'unknown';
}
