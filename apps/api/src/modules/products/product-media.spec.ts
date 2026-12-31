import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  PRODUCT_MEDIA_MAX,
  firstPhotoUrl,
  productMediaKind,
  productMediaMaxBytes,
} from '@zarify/shared-types';
import { ProductsService } from './products.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { WarehousesService } from '../delivery/warehouses.service';

const MB = 1024 * 1024;

function file(originalname: string, mimetype: string, size = MB): Express.Multer.File {
  return { originalname, mimetype, size, buffer: Buffer.alloc(0) } as Express.Multer.File;
}

describe('product media rules (shared-types/product-media.ts)', () => {
  test('photos and videos are told apart by MIME type; anything else is refused', () => {
    expect(productMediaKind('image/jpeg')).toBe('photo');
    expect(productMediaKind('image/webp')).toBe('photo');
    expect(productMediaKind('video/mp4')).toBe('video');
    expect(productMediaKind('video/webm')).toBe('video');
    expect(productMediaKind('video/quicktime')).toBe('video');
    expect(productMediaKind('application/pdf')).toBeNull();
  });

  test('a video may be ten times the size of a photo', () => {
    expect(productMediaMaxBytes('photo')).toBe(10 * MB);
    expect(productMediaMaxBytes('video')).toBe(100 * MB);
  });

  test('the thumbnail is the first photo by sortOrder, never a video', () => {
    expect(
      firstPhotoUrl([
        { url: 'clip.mp4', type: 'video', sortOrder: 0 },
        { url: 'back.jpg', type: 'photo', sortOrder: 2 },
        { url: 'front.jpg', type: 'photo', sortOrder: 1 },
      ]),
    ).toBe('front.jpg');
    expect(firstPhotoUrl([{ url: 'clip.mp4', type: 'video', sortOrder: 0 }])).toBeNull();
    expect(firstPhotoUrl([])).toBeNull();
  });
});

describe('ProductsService.uploadMedia — one gallery of photos and videos', () => {
  let service: ProductsService;
  /** The gallery before the upload, as the early check sees it. */
  let existing: { sortOrder: number }[];
  /** The gallery as the transaction sees it, under the lock (another upload may have landed). */
  let existingUnderLock: { sortOrder: number }[] | null;
  let created: { type: string; sortOrder: number }[];
  let storage: { uploadImage: jest.Mock; uploadVideo: jest.Mock; deleteFile: jest.Mock };
  let productFindUnique: jest.Mock;
  let queryRaw: jest.Mock;

  beforeEach(async () => {
    existing = [];
    existingUnderLock = null;
    created = [];
    storage = {
      uploadImage: jest.fn(async (f: Express.Multer.File) => ({
        key: f.originalname, thumbnailKey: `thumb-${f.originalname}`, url: `https://cdn/${f.originalname}`,
      })),
      uploadVideo: jest.fn(async (f: Express.Multer.File) => ({ key: f.originalname, url: `https://cdn/${f.originalname}` })),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    };
    productFindUnique = jest.fn().mockResolvedValue({ id: 'p1' });
    queryRaw = jest.fn().mockResolvedValue([{ '?column?': 1 }]);
    const tx = {
      $queryRaw: queryRaw,
      productMedia: {
        findMany: jest.fn(async () => existingUnderLock ?? existing),
        create: jest.fn(async ({ data }: { data: { url: string; type: string; sortOrder: number } }) => {
          created.push(data);
          return { id: `m${created.length}`, ...data };
        }),
      },
    };
    const prisma = {
      product: { findUnique: productFindUnique },
      productMedia: { count: jest.fn(async () => existing.length) },
      $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    };

    const module = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
        { provide: WarehousesService, useValue: {} },
      ],
    }).compile();
    service = module.get(ProductsService);
  });

  test('stores photos and videos from one batch, each as its own kind, after the last item', async () => {
    existing = [{ sortOrder: 0 }, { sortOrder: 4 }]; // a deleted item left a gap

    const result = await service.uploadMedia('p1', [
      file('front.jpg', 'image/jpeg'),
      file('clip.mp4', 'video/mp4', 80 * MB),
    ]);

    expect(storage.uploadImage).toHaveBeenCalledTimes(1);
    expect(storage.uploadVideo).toHaveBeenCalledTimes(1);
    expect(result).toEqual([
      { id: 'm1', url: 'https://cdn/front.jpg', type: 'photo', sortOrder: 5 },
      { id: 'm2', url: 'https://cdn/clip.mp4', type: 'video', sortOrder: 6 },
    ]);
    expect(storage.deleteFile).not.toHaveBeenCalled();
  });

  test('writes the rows under a row lock on the product', async () => {
    await service.uploadMedia('p1', [file('front.jpg', 'image/jpeg')]);

    const sql = (queryRaw.mock.calls[0][0] as TemplateStringsArray).join('?');
    expect(sql).toBe('SELECT 1 FROM "products" WHERE "id" = ? FOR UPDATE');
    expect(queryRaw.mock.calls[0][1]).toBe('p1');
  });

  test('an upload that lands meanwhile and fills the gallery: refused under the lock, stored files removed', async () => {
    existing = Array.from({ length: PRODUCT_MEDIA_MAX - 1 }, (_, i) => ({ sortOrder: i }));
    existingUnderLock = Array.from({ length: PRODUCT_MEDIA_MAX }, (_, i) => ({ sortOrder: i }));

    await expect(service.uploadMedia('p1', [file('late.jpg', 'image/jpeg')])).rejects.toThrow(
      BadRequestException,
    );
    expect(created).toHaveLength(0);
    expect(storage.deleteFile.mock.calls.map(([key]) => key).sort()).toEqual(['late.jpg', 'thumb-late.jpg']);
  });

  test('a storage failure mid-batch removes the files already stored', async () => {
    storage.uploadVideo.mockRejectedValueOnce(new Error('S3 down'));

    await expect(
      service.uploadMedia('p1', [file('front.jpg', 'image/jpeg'), file('clip.mp4', 'video/mp4')]),
    ).rejects.toThrow('S3 down');
    expect(created).toHaveLength(0);
    expect(storage.deleteFile.mock.calls.map(([key]) => key).sort()).toEqual(['front.jpg', 'thumb-front.jpg']);
  });

  test(`refuses a batch that would take the gallery past ${PRODUCT_MEDIA_MAX}, before storing anything`, async () => {
    existing = Array.from({ length: PRODUCT_MEDIA_MAX - 1 }, (_, i) => ({ sortOrder: i }));

    await expect(
      service.uploadMedia('p1', [file('a.jpg', 'image/jpeg'), file('b.mp4', 'video/mp4')]),
    ).rejects.toThrow(BadRequestException);
    expect(storage.uploadImage).not.toHaveBeenCalled();
    expect(created).toHaveLength(0);
  });

  test('videos count towards the same limit as photos', async () => {
    existing = Array.from({ length: PRODUCT_MEDIA_MAX }, (_, i) => ({ sortOrder: i }));

    await expect(service.uploadMedia('p1', [file('clip.mp4', 'video/mp4')])).rejects.toThrow(
      BadRequestException,
    );
  });

  test('one bad file refuses the whole batch: unknown type, or too large for its kind', async () => {
    await expect(
      service.uploadMedia('p1', [file('a.jpg', 'image/jpeg'), file('doc.pdf', 'application/pdf')]),
    ).rejects.toThrow(/doc\.pdf/);
    await expect(
      service.uploadMedia('p1', [file('huge.jpg', 'image/jpeg', 11 * MB)]),
    ).rejects.toThrow(/huge\.jpg is larger than 10 MB/);
    expect(storage.uploadImage).not.toHaveBeenCalled();
  });

  test('the single-kind endpoints refuse the other kind', async () => {
    await expect(service.uploadMedia('p1', [file('clip.mp4', 'video/mp4')], 'photo')).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.uploadMedia('p1', [file('a.jpg', 'image/jpeg')], 'video')).rejects.toThrow(
      BadRequestException,
    );
  });

  test('an empty request and an unknown product are errors', async () => {
    await expect(service.uploadMedia('p1', [])).rejects.toThrow(BadRequestException);
    productFindUnique.mockResolvedValue(null);
    await expect(service.uploadMedia('nope', [file('a.jpg', 'image/jpeg')])).rejects.toThrow(
      NotFoundException,
    );
    expect(storage.uploadImage).not.toHaveBeenCalled();
  });
});

describe('ProductsService.reorderMedia', () => {
  let service: ProductsService;
  let updates: Array<{ id: string; sortOrder: number }>;
  let existing: Array<{ id: string; url: string; type: string }>;
  let queryRaw: jest.Mock;

  beforeEach(async () => {
    updates = [];
    existing = [
      { id: 'a', url: 'https://cdn/a.jpg', type: 'photo' },
      { id: 'b', url: 'https://cdn/b.mp4', type: 'video' },
      { id: 'c', url: 'https://cdn/c.jpg', type: 'photo' },
    ];
    queryRaw = jest.fn().mockResolvedValue([{ '?column?': 1 }]);
    const tx = {
      $queryRaw: queryRaw,
      productMedia: {
        findMany: jest.fn(async () => existing),
        update: jest.fn(async ({ where, data }: { where: { id: string }; data: { sortOrder: number } }) => {
          updates.push({ id: where.id, sortOrder: data.sortOrder });
          const row = existing.find((m) => m.id === where.id)!;
          return { ...row, sortOrder: data.sortOrder };
        }),
      },
    };
    const prisma = {
      $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    };
    const module = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: {} },
        { provide: WarehousesService, useValue: {} },
      ],
    }).compile();
    service = module.get(ProductsService);
  });

  test('rewrites sortOrder to match the given id list', async () => {
    const result = await service.reorderMedia('p1', ['c', 'a', 'b']);

    expect(result.map((m) => m.id)).toEqual(['c', 'a', 'b']);
    expect(result.map((m) => m.sortOrder)).toEqual([0, 1, 2]);
    // Two passes: negatives first, then 0..n-1.
    expect(updates.filter((u) => u.sortOrder >= 0)).toEqual([
      { id: 'c', sortOrder: 0 },
      { id: 'a', sortOrder: 1 },
      { id: 'b', sortOrder: 2 },
    ]);
  });

  test('refuses a partial or foreign id list', async () => {
    await expect(service.reorderMedia('p1', ['a', 'b'])).rejects.toThrow(BadRequestException);
    await expect(service.reorderMedia('p1', ['a', 'b', 'x'])).rejects.toThrow(BadRequestException);
    await expect(service.reorderMedia('p1', ['a', 'a', 'b'])).rejects.toThrow(BadRequestException);
  });
});

describe('ProductsService.replaceMedia', () => {
  let service: ProductsService;
  let storage: {
    uploadImage: jest.Mock;
    uploadVideo: jest.Mock;
    deleteFile: jest.Mock;
    keyFromUrl: jest.Mock;
  };
  let findUnique: jest.Mock;
  let update: jest.Mock;

  const existingPhoto = {
    id: 'm-photo',
    productId: 'p1',
    url: 'https://cdn/old.jpg',
    type: 'photo',
    sortOrder: 3,
  };

  beforeEach(async () => {
    findUnique = jest.fn();
    update = jest.fn();
    storage = {
      uploadImage: jest.fn(async (f: Express.Multer.File) => ({
        key: `products/p1/${f.originalname}`,
        thumbnailKey: `products/p1/thumb-${f.originalname}`,
        url: `https://cdn/${f.originalname}`,
      })),
      uploadVideo: jest.fn(async (f: Express.Multer.File) => ({
        key: `products/p1/${f.originalname}`,
        url: `https://cdn/${f.originalname}`,
      })),
      deleteFile: jest.fn().mockResolvedValue(undefined),
      keyFromUrl: jest.fn((url: string) => {
        if (url === 'https://cdn/old.jpg') return 'products/p1/old.jpg';
        if (url === 'https://cdn/old.mp4') return 'products/p1/old.mp4';
        return null;
      }),
    };
    const prisma = {
      productMedia: { findUnique, update },
    };

    const module = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
        { provide: WarehousesService, useValue: {} },
      ],
    }).compile();
    service = module.get(ProductsService);
  });

  test('replaces the file, keeps id/type/sortOrder, uploads via Sharp path, deletes old S3 keys', async () => {
    findUnique.mockResolvedValue(existingPhoto);
    update.mockResolvedValue({
      ...existingPhoto,
      url: 'https://cdn/new.jpg',
    });

    const result = await service.replaceMedia('p1', 'm-photo', file('new.jpg', 'image/jpeg'));

    expect(result).toEqual({
      id: 'm-photo',
      url: 'https://cdn/new.jpg',
      type: 'photo',
      sortOrder: 3,
    });
    expect(storage.uploadImage).toHaveBeenCalledWith(
      expect.objectContaining({ originalname: 'new.jpg' }),
      'products/p1',
    );
    expect(update).toHaveBeenCalledWith({
      where: { id: 'm-photo' },
      data: { url: 'https://cdn/new.jpg' },
    });
    expect(storage.deleteFile.mock.calls.map(([key]) => key).sort()).toEqual([
      'products/p1/old.jpg',
      'products/p1/old_thumb.jpg',
    ]);
  });

  test('replaces a video, keeps id/type/sortOrder, uploads via video path, deletes old S3 key', async () => {
    const existingVideo = {
      id: 'm-video',
      productId: 'p1',
      url: 'https://cdn/old.mp4',
      type: 'video',
      sortOrder: 1,
    };
    findUnique.mockResolvedValue(existingVideo);
    update.mockResolvedValue({
      ...existingVideo,
      url: 'https://cdn/new.mp4',
    });

    const result = await service.replaceMedia('p1', 'm-video', file('new.mp4', 'video/mp4'));

    expect(result).toEqual({
      id: 'm-video',
      url: 'https://cdn/new.mp4',
      type: 'video',
      sortOrder: 1,
    });
    expect(storage.uploadVideo).toHaveBeenCalledWith(
      expect.objectContaining({ originalname: 'new.mp4' }),
      'products/p1',
    );
    expect(storage.uploadImage).not.toHaveBeenCalled();
    expect(storage.deleteFile).toHaveBeenCalledWith('products/p1/old.mp4');
  });

  test('refuses type mismatches, missing media, wrong product, and bad uploads', async () => {
    findUnique.mockResolvedValue({ ...existingPhoto, type: 'video', id: 'm-video', url: 'https://cdn/old.mp4' });
    await expect(service.replaceMedia('p1', 'm-video', file('new.jpg', 'image/jpeg'))).rejects.toThrow(
      BadRequestException,
    );
    expect(storage.uploadVideo).not.toHaveBeenCalled();
    expect(storage.uploadImage).not.toHaveBeenCalled();

    findUnique.mockResolvedValue(existingPhoto);
    await expect(service.replaceMedia('p1', 'm-photo', file('clip.mp4', 'video/mp4'))).rejects.toThrow(
      BadRequestException,
    );
    expect(storage.uploadImage).not.toHaveBeenCalled();

    findUnique.mockResolvedValue({ ...existingPhoto, productId: 'other' });
    await expect(service.replaceMedia('p1', 'm-photo', file('new.jpg', 'image/jpeg'))).rejects.toThrow(
      NotFoundException,
    );

    findUnique.mockResolvedValue(null);
    await expect(service.replaceMedia('p1', 'missing', file('new.jpg', 'image/jpeg'))).rejects.toThrow(
      NotFoundException,
    );

    findUnique.mockResolvedValue(existingPhoto);
    await expect(service.replaceMedia('p1', 'm-photo', undefined as unknown as Express.Multer.File)).rejects.toThrow(
      /No file uploaded/,
    );
  });

  test('a DB failure after upload removes the newly stored files', async () => {
    findUnique.mockResolvedValue(existingPhoto);
    update.mockRejectedValue(new Error('DB down'));

    await expect(service.replaceMedia('p1', 'm-photo', file('new.jpg', 'image/jpeg'))).rejects.toThrow('DB down');
    expect(storage.deleteFile.mock.calls.map(([key]) => key).sort()).toEqual([
      'products/p1/new.jpg',
      'products/p1/thumb-new.jpg',
    ]);
  });
});
