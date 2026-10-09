import { ConfigService } from '@nestjs/config';
import { StorageService } from './storage.service';

function storageWith(env: Record<string, string>) {
  return new StorageService(new ConfigService(env));
}

describe('StorageService — public URLs and keys', () => {
  const yandex = storageWith({
    S3_ENDPOINT: 'https://storage.yandexcloud.net',
    S3_BUCKET: 'zarify-prod-media',
    S3_ACCESS_KEY: 'k',
    S3_SECRET_KEY: 's',
  });

  test('builds a path-style public URL from the endpoint and bucket', () => {
    expect(yandex.getPublicUrl('products/p1/a.jpg')).toBe(
      'https://storage.yandexcloud.net/zarify-prod-media/products/p1/a.jpg',
    );
  });

  test('turns its own public URL back into the object key, whatever the bucket is called', () => {
    expect(yandex.keyFromUrl('https://storage.yandexcloud.net/zarify-prod-media/products/p1/a.jpg')).toBe(
      'products/p1/a.jpg',
    );
  });

  test('refuses URLs that are not in its bucket, so nothing else gets deleted', () => {
    expect(yandex.keyFromUrl('https://storage.yandexcloud.net/other-bucket/products/p1/a.jpg')).toBeNull();
    expect(yandex.keyFromUrl('https://picsum.photos/200')).toBeNull();
    expect(yandex.keyFromUrl('not a url')).toBeNull();
  });

  test('works with the local MinIO bucket too', () => {
    const minio = storageWith({ S3_ENDPOINT: 'http://localhost:9000', S3_BUCKET: 'zarify-media' });
    expect(minio.keyFromUrl('http://localhost:9000/zarify-media/products/p1/a.jpg')).toBe('products/p1/a.jpg');
  });
});
