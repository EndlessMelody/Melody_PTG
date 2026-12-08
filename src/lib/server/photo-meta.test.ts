import { describe, expect, it } from 'vitest';
import { photoMeta } from './photo-meta';

const preview = { width: 1467, height: 2200 }; // 4000×6000 portrait, scaled to 2200 high
const colour = { r: 18, g: 52.4, b: 255.6 };

describe('photoMeta', () => {
  it('keeps the original size and EXIF when the ratio matches the preview', () => {
    const meta = photoMeta(
      JSON.stringify({
        width: 4000,
        height: 6000,
        taken_at: '2026-11-14T15:30:05+07:00',
        exif: { model: 'ILCE-7M4', iso: 400, unknown: 'dropped' },
      }),
      preview,
      colour,
    );
    expect(meta).toEqual({
      width: 4000,
      height: 6000,
      taken_at: '2026-11-14T15:30:05+07:00',
      exif: { model: 'ILCE-7M4', iso: 400 },
      dominant_color: '#1234ff',
    });
  });

  it('falls back to the preview size when the claimed ratio is wrong', () => {
    const meta = photoMeta(JSON.stringify({ width: 6000, height: 4000 }), preview, colour);
    expect(meta.width).toBe(1467);
    expect(meta.height).toBe(2200);
  });

  it('falls back to the preview size for missing or malformed metadata', () => {
    for (const raw of [null, '', '{', JSON.stringify({ width: -1, height: 2 })])
      expect(photoMeta(raw, preview, colour)).toEqual({
        width: 1467,
        height: 2200,
        exif: {},
        dominant_color: '#1234ff',
      });
  });
});
