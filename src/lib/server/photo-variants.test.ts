import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { fillPhotoMeta, measurePhoto, resizeVariant } from './photo-variants';

const a = '/api/public/media/0b5c2a0e-1111-4222-8333-944445555666.webp';
const b = '/api/public/media/1b5c2a0e-1111-4222-8333-944445555666.webp';
const c = '/api/public/drive/media/AbCdEfGhIjKl.webp';

const image = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 200, g: 40, b: 60 } } })
    .webp()
    .toBuffer();

describe('resizeVariant', () => {
  it('limits the width, also for portraits, and never enlarges', async () => {
    const portrait = await resizeVariant(await image(1600, 2000), 1280);
    expect(await sharp(portrait).metadata()).toMatchObject({ width: 1280, height: 1600 });
    const big = await resizeVariant(await image(3000, 2000), 1280);
    expect(await sharp(big).metadata()).toMatchObject({ width: 1280, height: 853, format: 'webp' });
    const small = await resizeVariant(await image(400, 600), 1280);
    expect(await sharp(small).metadata()).toMatchObject({ width: 400, height: 600 });
  });
  it('produces AVIF on request', async () => {
    const out = await resizeVariant(await image(800, 800), 640, 'avif');
    expect((await sharp(out).metadata()).format).toBe('heif');
  });
});

describe('measurePhoto', () => {
  it('reports the served size and the dominant colour', async () => {
    const meta = await measurePhoto(await image(4400, 2200));
    expect(meta.w).toBe(2200);
    expect(meta.h).toBe(1100);
    expect(meta.c).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('fillPhotoMeta', () => {
  it('keeps known entries, measures new ones, drops unused ones and skips failures', async () => {
    const measure = vi.fn(async (url: string) => {
      if (url === c) throw new Error('gone');
      return { w: 10, h: 20, c: '#abcdef' };
    });
    const result = await fillPhotoMeta(
      {
        heroImage: a,
        projects: [{ cover: b, photos: [{ url: c }] }],
        photoMeta: {
          [a]: { w: 1, h: 2, c: '#000000' },
          '/api/public/media/ffffffff-1111-4222-8333-944445555666.webp': {
            w: 1,
            h: 1,
            c: '#ffffff',
          },
        },
      },
      measure,
    );
    expect(result).toEqual({
      [a]: { w: 1, h: 2, c: '#000000' },
      [b]: { w: 10, h: 20, c: '#abcdef' },
    });
    expect(measure).toHaveBeenCalledTimes(2);
  });
});
