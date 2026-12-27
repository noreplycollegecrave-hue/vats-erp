import fs from 'node:fs/promises';
import path from 'node:path';

import {
  PermissionDeniedError,
  ResourceNotFoundError,
  ValidationError,
} from '../../common/errors/app-error.js';
import {
  type StorageAdapter,
  type StorageUploadInput,
  type StoredFileMetadata,
  validateAndGenerateObjectKey,
} from './storage.interface.js';

export class LocalStorageAdapter implements StorageAdapter {
  private readonly rootDir: string;
  private readonly maxSizeBytes: number;

  constructor(options: { rootDir: string; maxSizeBytes: number }) {
    this.rootDir = path.resolve(options.rootDir);
    this.maxSizeBytes = options.maxSizeBytes;
  }

  private resolveSafePath(objectKey: string): string {
    if (!objectKey || objectKey.includes('..') || path.isAbsolute(objectKey)) {
      throw new ValidationError('Invalid storage object key');
    }
    const target = path.resolve(this.rootDir, objectKey);
    if (!target.startsWith(`${this.rootDir}${path.sep}`)) {
      throw new ValidationError('Storage path traversal rejected');
    }
    return target;
  }

  async upload(input: StorageUploadInput): Promise<StoredFileMetadata> {
    const { objectKey, checksumSha256 } = validateAndGenerateObjectKey(input, this.maxSizeBytes);
    const filePath = this.resolveSafePath(objectKey);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, input.content);

    const metadata: StoredFileMetadata = {
      objectKey,
      mimeType: input.mimeType,
      sizeBytes: input.content.byteLength,
      checksumSha256,
      createdAt: new Date().toISOString(),
    };
    await fs.writeFile(`${filePath}.meta.json`, JSON.stringify(metadata), 'utf8');
    return metadata;
  }

  async download(objectKey: string): Promise<Buffer> {
    const filePath = this.resolveSafePath(objectKey);
    try {
      return await fs.readFile(filePath);
    } catch {
      throw new ResourceNotFoundError('Stored object not found');
    }
  }

  async delete(objectKey: string): Promise<void> {
    const filePath = this.resolveSafePath(objectKey);
    await fs.rm(filePath, { force: true });
    await fs.rm(`${filePath}.meta.json`, { force: true });
  }

  async getMetadata(objectKey: string): Promise<StoredFileMetadata | null> {
    const filePath = this.resolveSafePath(objectKey);
    try {
      const raw = await fs.readFile(`${filePath}.meta.json`, 'utf8');
      return JSON.parse(raw) as StoredFileMetadata;
    } catch {
      return null;
    }
  }

  async getAuthorizedDownloadUrl(
    objectKey: string,
    options: { expiresInSeconds: number; authorized: boolean },
  ): Promise<string> {
    if (!options.authorized) {
      throw new PermissionDeniedError('Not authorized to generate download URL');
    }
    const meta = await this.getMetadata(objectKey);
    if (!meta) {
      throw new ResourceNotFoundError('Stored object not found');
    }
    const expiresAt = Date.now() + options.expiresInSeconds * 1000;
    return Promise.resolve(
      `/api/v1/storage/local/${encodeURIComponent(objectKey)}?expires=${expiresAt}`,
    );
  }
}
