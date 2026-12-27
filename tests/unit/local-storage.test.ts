import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LocalStorageAdapter } from '../../apps/api/src/infrastructure/storage/local-storage.adapter.js';

describe('LocalStorageAdapter', () => {
  let tempDir: string;
  let adapter: LocalStorageAdapter;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vats-storage-test-'));
    adapter = new LocalStorageAdapter({
      rootDir: tempDir,
      maxSizeBytes: 1024 * 1024,
    });
  });

  afterAll(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('uploads, retrieves metadata, downloads, generates authorized URL, and deletes', async () => {
    const content = Buffer.from('col1,col2\nval1,val2\n', 'utf8');
    const meta = await adapter.upload({
      companyId: '11111111-1111-4111-8111-111111111101',
      originalFilename: 'bom.csv',
      mimeType: 'text/csv',
      content,
    });

    expect(meta.objectKey.endsWith('.csv')).toBe(true);
    expect(meta.sizeBytes).toBe(content.byteLength);

    const fetchedMeta = await adapter.getMetadata(meta.objectKey);
    expect(fetchedMeta?.checksumSha256).toBe(meta.checksumSha256);

    const downloaded = await adapter.download(meta.objectKey);
    expect(downloaded.toString('utf8')).toBe('col1,col2\nval1,val2\n');

    const url = await adapter.getAuthorizedDownloadUrl(meta.objectKey, {
      expiresInSeconds: 300,
      authorized: true,
    });
    expect(url).toContain('/api/v1/storage/local/');

    await expect(
      adapter.getAuthorizedDownloadUrl(meta.objectKey, {
        expiresInSeconds: 300,
        authorized: false,
      }),
    ).rejects.toThrow(/Not authorized/);

    await adapter.delete(meta.objectKey);
    expect(await adapter.getMetadata(meta.objectKey)).toBeNull();
  });

  it('rejects unsupported MIME types and path traversal', async () => {
    await expect(
      adapter.upload({
        companyId: '11111111-1111-4111-8111-111111111101',
        originalFilename: 'script.exe',
        mimeType: 'application/x-msdownload',
        content: Buffer.from('bad'),
      }),
    ).rejects.toThrow(/Unsupported file MIME type/);

    await expect(adapter.download('../../etc/passwd')).rejects.toThrow(
      /Invalid storage object key/,
    );
  });
});
