import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as sharp from 'sharp';
import * as crypto from 'crypto';
import * as path from 'path';
import {
  BANNER_IMAGE_MAX_BYTES,
  BANNER_IMAGE_TYPES,
  PRODUCT_PHOTO_TYPES,
  PRODUCT_VIDEO_TYPES,
  productMediaMaxBytes,
} from '@zarify/shared-types';
import { forcePathStyle, publicBaseUrl } from '../../common/storage/public-url';

export interface UploadResult {
  key: string;
  url: string;
  thumbnailKey?: string;
  thumbnailUrl?: string;
}

// The product gallery's rules (shared-types/product-media.ts) — the only
// callers of uploadImage/uploadVideo are product media.
const ALLOWED_IMAGE_TYPES = [...PRODUCT_PHOTO_TYPES];
const ALLOWED_VIDEO_TYPES = [...PRODUCT_VIDEO_TYPES];
const MAX_IMAGE_SIZE = productMediaMaxBytes('photo'); // 10 MB
const MAX_VIDEO_SIZE = productMediaMaxBytes('video'); // 100 MB
const THUMBNAIL_WIDTH = 300;
const FULL_WIDTH = 1200;
const PICTURE_MAX_WIDTH = 1920;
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

  // ─── Upload a store picture (banners, the WeChat QR; re-encoded to WebP) ───

  /**
   * Banners are drawn up to 1920 px wide on desktop (twice that on a retina
   * screen would cost every visitor megabytes), so pictures are capped at
   * PICTURE_MAX_WIDTH, not product photos' 1200. Re-encoding also drops
   * metadata and refuses a file that only claims to be an image. `lossless`
   * keeps hard edges exact — a QR code blurred by compression may not scan.
   */
  async uploadPicture(
    file: Express.Multer.File,
    folder: string,
    { lossless = false }: { lossless?: boolean } = {},
  ): Promise<UploadResult> {
    this.validateFile(file, [...BANNER_IMAGE_TYPES], BANNER_IMAGE_MAX_BYTES);

    let buffer: Buffer;
    try {
      buffer = await sharp(file.buffer)
        .rotate()
        .resize(PICTURE_MAX_WIDTH, null, { withoutEnlargement: true })
        .webp(lossless ? { lossless: true } : { quality: 85 })
        .toBuffer();
    } catch {
      throw new BadRequestException('The file is not a readable image');
    }

    const key = `${folder}/${crypto.randomUUID()}.webp`;
    await this.putObject(key, buffer, 'image/webp');
    this.logger.log(`Picture uploaded: ${key}`);

    return { key, url: this.getPublicUrl(key) };
  }

  // ─── Upload generic file (icons) ───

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

  /**
   * Every object under `prefix` (paged). Used by orphan cleanups that need
   * LastModified to apply a TTL before deleting unreferenced keys.
   */
  async listObjectsByPrefix(
    prefix: string,
  ): Promise<Array<{ key: string; lastModified: Date | undefined }>> {
    const out: Array<{ key: string; lastModified: Date | undefined }> = [];
    let token: string | undefined;
    do {
      const page = await this.s3.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          ContinuationToken: token,
        }),
      );
      for (const object of page.Contents ?? []) {
        if (!object.Key) continue;
        out.push({ key: object.Key, lastModified: object.LastModified });
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    return out;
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
