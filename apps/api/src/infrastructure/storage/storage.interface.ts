import crypto from 'node:crypto';
import path from 'node:path';

import { ALLOWED_UPLOAD_MIME_TYPES } from '@vats/validation';

import { ValidationError } from '../../common/errors/app-error.js';

export interface StorageUploadInput {
  companyId: string;
  originalFilename: string;
  mimeType: string;
  content: Buffer;
}

export interface StoredFileMetadata {
  objectKey: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  createdAt: string;
}

export interface StorageAdapter {
  upload(input: StorageUploadInput): Promise<StoredFileMetadata>;
  download(objectKey: string): Promise<Buffer>;
  delete(objectKey: string): Promise<void>;
  getMetadata(objectKey: string): Promise<StoredFileMetadata | null>;
  getAuthorizedDownloadUrl(
    objectKey: string,
    options: { expiresInSeconds: number; authorized: boolean },
  ): Promise<string>;
}

const MIME_TO_EXT: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'text/csv': '.csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
};

export function validateAndGenerateObjectKey(
  input: StorageUploadInput,
  maxSizeBytes: number,
): { objectKey: string; checksumSha256: string } {
  if (
    !ALLOWED_UPLOAD_MIME_TYPES.includes(
      input.mimeType as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number],
    )
  ) {
    throw new ValidationError(`Unsupported file MIME type: ${input.mimeType}`);
  }
  if (input.content.byteLength === 0 || input.content.byteLength > maxSizeBytes) {
    throw new ValidationError(`File size must be between 1 byte and ${maxSizeBytes} bytes`);
  }
  const safeCompanyId = input.companyId.replace(/[^a-zA-Z0-9-]/g, '');
  if (!safeCompanyId) {
    throw new ValidationError('Invalid companyId for storage key');
  }

  const ext = MIME_TO_EXT[input.mimeType] ?? path.extname(input.originalFilename).slice(0, 10);
  const objectKey = `${safeCompanyId}/${crypto.randomUUID()}${ext}`;
  const checksumSha256 = crypto.createHash('sha256').update(input.content).digest('hex');

  return { objectKey, checksumSha256 };
}
