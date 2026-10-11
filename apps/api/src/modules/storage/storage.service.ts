import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as sharp from 'sharp';
import * as crypto from 'crypto';
import * as path from 'path';
import { forcePathStyle, publicBaseUrl } from '../../common/storage/public-url';

export interface UploadResult {
  key: string;
  url: string;
  thumbnailKey?: string;
  thumbnailUrl?: string;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm'];
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_SIZE = 100 * 1024 * 1024; // 100 MB
const THUMBNAIL_WIDTH = 300;
const FULL_WIDTH = 1200;
const PRESIGNED_URL_EXPIRY = 3600; // 1 hour

@Injectable()
export class StorageService {
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly endpoint: string;
  /** Prefix of every public object URL; see common/storage/public-url.ts. */
  private readonly publicBase: string;
  private readonly logger = new Logger(StorageService.name);

  constructor(private readonly config: ConfigService) {
    this.endpoint = this.config.get<string>('S3_ENDPOINT', 'http://localhost:9000');
    this.bucket = this.config.get<string>('S3_BUCKET', 'zarify-media');
    this.publicBase = publicBaseUrl(this.endpoint, this.bucket, this.config.get<string>('S3_PUBLIC_URL'));

    this.s3 = new S3Client({
      endpoint: this.endpoint,
      region: this.config.get<string>('S3_REGION', 'us-east-1'),
      credentials: {
        accessKeyId: this.config.get<string>('S3_ACCESS_KEY', 'minioadmin'),
        secretAccessKey: this.config.get<string>('S3_SECRET_KEY', 'minioadmin'),
      },
      // MinIO needs path style; Selectel's buckets are virtual-hosted.
      forcePathStyle: forcePathStyle(this.config.get<string>('S3_FORCE_PATH_STYLE')),
    });
  }

  // ─── Upload image with resize ───

  async uploadImage(
    file: Express.Multer.File,
    folder: string,
  ): Promise<UploadResult> {
    this.validateFile(file, ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE);

    const id = crypto.randomUUID();
    const ext = path.extname(file.originalname) || '.jpg';

    // Resize full image
    const fullBuffer = await sharp(file.buffer)
      .resize(FULL_WIDTH, null, { withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();

    // Create thumbnail
    const thumbBuffer = await sharp(file.buffer)
      .resize(THUMBNAIL_WIDTH, null, { withoutEnlargement: true })
      .jpeg({ quality: 75 })
      .toBuffer();

    const fullKey = `${folder}/${id}${ext}`;
    const thumbKey = `${folder}/${id}_thumb${ext}`;

    // Upload both
    await Promise.all([
      this.putObject(fullKey, fullBuffer, 'image/jpeg'),
      this.putObject(thumbKey, thumbBuffer, 'image/jpeg'),
    ]);

    this.logger.log(`Image uploaded: ${fullKey}`);

    return {
      key: fullKey,
      url: this.getPublicUrl(fullKey),
      thumbnailKey: thumbKey,
      thumbnailUrl: this.getPublicUrl(thumbKey),
    };
  }

  // ─── Upload video (no resize) ───

  async uploadVideo(
    file: Express.Multer.File,
    folder: string,
  ): Promise<UploadResult> {
    this.validateFile(file, ALLOWED_VIDEO_TYPES, MAX_VIDEO_SIZE);

    const id = crypto.randomUUID();
    const ext = path.extname(file.originalname) || '.mp4';
    const key = `${folder}/${id}${ext}`;

    await this.putObject(key, file.buffer, file.mimetype);

    this.logger.log(`Video uploaded: ${key}`);

    return {
      key,
      url: this.getPublicUrl(key),
    };
  }

  // ─── Upload generic file (icons, banners) ───

  async uploadFile(
    file: Express.Multer.File,
    folder: string,
  ): Promise<UploadResult> {
    this.validateFile(file, [...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES], MAX_IMAGE_SIZE);

    const id = crypto.randomUUID();
    const ext = path.extname(file.originalname) || '.png';
    const key = `${folder}/${id}${ext}`;

    await this.putObject(key, file.buffer, file.mimetype);

    return {
      key,
      url: this.getPublicUrl(key),
    };
  }

  // ─── Delete file ───

  async deleteFile(key: string): Promise<void> {
    await this.s3.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    this.logger.log(`File deleted: ${key}`);
  }

  // ─── Pre-signed URL for private access ───

  async getPresignedUrl(key: string): Promise<string> {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });
    return getSignedUrl(this.s3, command, { expiresIn: PRESIGNED_URL_EXPIRY });
  }

  // ─── Public URL ───

  getPublicUrl(key: string): string {
    return `${this.publicBase}/${key}`;
  }

  /**
   * The object key behind one of this bucket's public URLs, or null for any
   * other URL — so a stored link to somewhere else can never delete an object.
   */
  keyFromUrl(url: string): string | null {
    const prefix = `${this.publicBase}/`;
    if (!url.startsWith(prefix)) return null;
    const key = decodeURIComponent(url.slice(prefix.length).split(/[?#]/)[0]);
    return key || null;
  }

  // ─── Private helpers ───

  private async putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  private validateFile(
    file: Express.Multer.File,
    allowedTypes: string[],
    maxSize: number,
  ): void {
    if (!allowedTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        `Invalid file type: ${file.mimetype}. Allowed: ${allowedTypes.join(', ')}`,
      );
    }
    if (file.size > maxSize) {
      throw new BadRequestException(
        `File too large: ${(file.size / 1024 / 1024).toFixed(1)} MB. Max: ${maxSize / 1024 / 1024} MB`,
      );
    }
  }
}
