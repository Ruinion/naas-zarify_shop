import '../helpers/disable-expo-lazy-fetch';
import { galleryMedia } from '@/lib/gallery';

describe('galleryMedia', () => {
  it('shows the detail media, videos included, in their order', () => {
    const media = [
      { url: 'https://cdn/clip.mp4', type: 'video' as const },
      { url: 'https://cdn/1.jpg', type: 'photo' as const },
    ];

    expect(galleryMedia({ images: ['https://cdn/1.jpg'], media })).toBe(media);
  });

  it('falls back to the photos of a product cached before videos existed', () => {
    expect(galleryMedia({ images: ['https://cdn/1.jpg', 'https://cdn/2.jpg'] })).toEqual([
      { url: 'https://cdn/1.jpg', type: 'photo' },
      { url: 'https://cdn/2.jpg', type: 'photo' },
    ]);
  });

  it('falls back to the photos when the media list is empty', () => {
    expect(galleryMedia({ images: ['https://cdn/thumb.jpg'], media: [] })).toEqual([
      { url: 'https://cdn/thumb.jpg', type: 'photo' },
    ]);
  });

  it('is empty for a product with nothing to show', () => {
    expect(galleryMedia({ images: [] })).toEqual([]);
  });
});
