import { catalogPhotosFromKeys } from './catalog-photos';

describe('catalogPhotosFromKeys', () => {
  const photos = catalogPhotosFromKeys(
    ['catalog/01-01_x.jpg', 'catalog/nested/02.jpg', 'icons/categories/01-02_y.jpg'],
    'https://storage.yandexcloud.net/',
    'zarify-media',
  );

  it('gives the public URL of a photo that is in the catalog folder', () => {
    expect(photos.urlFor('01-01_x.jpg')).toBe('https://storage.yandexcloud.net/zarify-media/catalog/01-01_x.jpg');
  });

  it('knows nothing of files outside the catalog folder or not uploaded yet', () => {
    expect(photos.urlFor('01-02_y.jpg')).toBeNull();
    expect(photos.urlFor('missing.jpg')).toBeNull();
  });

  it('recognises only its own folder as replaceable', () => {
    expect(photos.isCatalogUrl('https://storage.yandexcloud.net/zarify-media/catalog/old.jpg')).toBe(true);
    expect(photos.isCatalogUrl('https://storage.yandexcloud.net/zarify-media/icons/categories/a.png')).toBe(false);
    expect(photos.isCatalogUrl('https://elsewhere.example/zarify-media/catalog/old.jpg')).toBe(false);
  });
});
