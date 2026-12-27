import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { PermissionDeniedError, ResourceNotFoundError } from '../../common/errors/app-error.js';
import {
  type StorageAdapter,
  type StorageUploadInput,
  type StoredFileMetadata,
  validateAndGenerateObjectKey,
} from './storage.interface.js';

export class S3StorageAdapter implements StorageAdapter {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly maxSizeBytes: number;

  constructor(options: {
    region: string;
    bucket: string;
    maxSizeBytes: number;
    accessKeyId?: string;
    secretAccessKey?: string;
  }) {
    this.bucket = options.bucket;
    this.maxSizeBytes = options.maxSizeBytes;
    this.client = new S3Client({
      region: options.region,
      ...(options.accessKeyId && options.secretAccessKey
        ? {
            credentials: {
              accessKeyId: options.accessKeyId,
              secretAccessKey: options.secretAccessKey,
            },
          }
        : {}),
    });
  }

  async upload(input: StorageUploadInput): Promise<StoredFileMetadata> {
    const { objectKey, checksumSha256 } = validateAndGenerateObjectKey(input, this.maxSizeBytes);

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
        Body: input.content,
        ContentType: input.mimeType,
        Metadata: {
          sha256: checksumSha256,
        },
      }),
    );

    return {
      objectKey,
      mimeType: input.mimeType,
      sizeBytes: input.content.byteLength,
      checksumSha256,
      createdAt: new Date().toISOString(),
    };
  }

  async download(objectKey: string): Promise<Buffer> {
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
      }),
    );
    if (!response.Body) {
      throw new ResourceNotFoundError('Stored S3 object not found');
    }
    const bytes = await response.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async delete(objectKey: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
      }),
    );
  }

  async getMetadata(objectKey: string): Promise<StoredFileMetadata | null> {
    try {
      const response = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
        }),
      );
      return {
        objectKey,
        mimeType: response.ContentType ?? 'application/octet-stream',
        sizeBytes: response.ContentLength ?? 0,
        checksumSha256: response.Metadata?.sha256 ?? '',
        createdAt: response.LastModified?.toISOString() ?? new Date().toISOString(),
      };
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
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
    });
    return getSignedUrl(this.client, command, { expiresIn: options.expiresInSeconds });
  }
}
