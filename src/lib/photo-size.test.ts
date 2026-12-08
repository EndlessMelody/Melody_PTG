import { describe, expect, it } from 'vitest';
import { contentPhotoUrls, photoAttrs, photoSrcset, variantWidth } from './photo-size';

const media = '/api/public/media/0b5c2a0e-1111-4222-8333-944445555666.webp';
const drive = '/api/public/drive/media/AbCdEfGhIjKl.webp';

describe('variantWidth', () => {
  it('snaps up to a supported width and ignores nonsense', () => {
    expect(variantWidth('640')).toBe(640);
    expect(variantWidth('700')).toBe(1280);
    expect(variantWidth('2048')).toBe(2048);
    expect(variantWidth('3000')).toBeUndefined();
    expect(variantWidth('-1')).toBeUndefined();
    expect(variantWidth('abc')).toBeUndefined();
    expect(variantWidth(null)).toBeUndefined();
  });
});

describe('photoSrcset', () => {
  it('lists only widths smaller than the photo, then the full file', () => {
    expect(photoSrcset(media, { w: 1500, h: 1000, c: '#000000' })).toBe(
      `${media}?w=640 640w, ${media}?w=1280 1280w, ${media} 1500w`,
    );
  });
  it('lists every width when the size is unknown', () => {
    expect(photoSrcset(drive)).toBe(
      `${drive}?w=640 640w, ${drive}?w=1280 1280w, ${drive}?w=2048 2048w`,
    );
  });
  it('leaves other images alone', () => {
    expect(photoSrcset('/_astro/hero.avif')).toBeUndefined();
  });
});

describe('photoAttrs', () => {
  it('uses the stored size over the fallback', () => {
    const attrs = photoAttrs(
      { [media]: { w: 2200, h: 1467, c: '#112233' } },
      media,
      { width: 1000, height: 1250 },
      '50vw',
    );
    expect(attrs).toMatchObject({
      src: media,
      width: 2200,
      height: 1467,
      sizes: '50vw',
      'data-dominant': '#112233',
    });
  });
  it('falls back to the given ratio when the photo is unmeasured', () => {
    expect(photoAttrs({}, media, { width: 1000, height: 1250 })).toMatchObject({
      width: 1000,
      height: 1250,
    });
  });
});

describe('contentPhotoUrls', () => {
  it('collects each public photo once, skipping empty and foreign URLs', () => {
    expect(
      contentPhotoUrls({
        heroImage: media,
        about: { portrait: '' },
        projects: [
          {
            cover: drive,
            photos: [{ url: drive }, { url: media }],
            comparisons: [{ before: media, after: 'https://example.com/x.jpg' }],
          },
        ],
        portfolio: [{ url: drive }],
      }),
    ).toEqual([media, drive]);
  });
});
