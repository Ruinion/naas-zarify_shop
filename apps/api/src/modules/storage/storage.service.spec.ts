import { ConfigService } from '@nestjs/config';
import { StorageService } from './storage.service';
import { forcePathStyle, publicBaseUrl } from '../../common/storage/public-url';

function storageWith(env: Record<string, string>) {
  return new StorageService(new ConfigService(env));
}

describe('StorageService — public URLs and keys', () => {
  // Selectel: virtual-hosted bucket, anonymous reads only on its public domain.
  const selectel = storageWith({
    S3_ENDPOINT: 'https://s3.ru-7.storage.selcloud.ru',
    S3_BUCKET: 'zarify-prod-media',
    S3_PUBLIC_URL: 'https://media-id.selstorage.ru/',
    S3_FORCE_PATH_STYLE: 'false',
    S3_ACCESS_KEY: 'k',
    S3_SECRET_KEY: 's',
  });

  test('builds public URLs on S3_PUBLIC_URL when it is set', () => {
    expect(selectel.getPublicUrl('products/p1/a.jpg')).toBe('https://media-id.selstorage.ru/products/p1/a.jpg');
  });

  test('turns its own public URL back into the object key', () => {
    expect(selectel.keyFromUrl('https://media-id.selstorage.ru/products/p1/a.jpg')).toBe('products/p1/a.jpg');
  });

  test('refuses URLs that are not its public ones, so nothing else gets deleted', () => {
    expect(selectel.keyFromUrl('https://s3.ru-7.storage.selcloud.ru/zarify-prod-media/products/p1/a.jpg')).toBeNull();
    expect(selectel.keyFromUrl('https://other.selstorage.ru/products/p1/a.jpg')).toBeNull();
    expect(selectel.keyFromUrl('https://picsum.photos/200')).toBeNull();
    expect(selectel.keyFromUrl('not a url')).toBeNull();
  });

  test('falls back to a path-style URL on the endpoint without S3_PUBLIC_URL (local MinIO)', () => {
    const minio = storageWith({ S3_ENDPOINT: 'http://localhost:9000', S3_BUCKET: 'zarify-media' });
    expect(minio.getPublicUrl('products/p1/a.jpg')).toBe('http://localhost:9000/zarify-media/products/p1/a.jpg');
    expect(minio.keyFromUrl('http://localhost:9000/zarify-media/products/p1/a.jpg')).toBe('products/p1/a.jpg');
    expect(minio.keyFromUrl('http://localhost:9000/other-bucket/products/p1/a.jpg')).toBeNull();
  });
});

describe('public-url helpers', () => {
  test('publicBaseUrl prefers S3_PUBLIC_URL and trims trailing slashes', () => {
    expect(publicBaseUrl('https://s3.example', 'b', 'https://cdn.example//')).toBe('https://cdn.example');
    expect(publicBaseUrl('https://s3.example/', 'b')).toBe('https://s3.example/b');
    expect(publicBaseUrl('https://s3.example', 'b', '  ')).toBe('https://s3.example/b');
  });

  test('forcePathStyle stays on unless explicitly turned off', () => {
    expect(forcePathStyle(undefined)).toBe(true);
    expect(forcePathStyle('true')).toBe(true);
    expect(forcePathStyle('false')).toBe(false);
  });
});
