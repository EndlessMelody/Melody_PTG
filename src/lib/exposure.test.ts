import { describe, expect, it } from 'vitest';
import { exposureParts, fillExposure, fromDrive, toExposure } from './exposure';

describe('exposure', () => {
  it('keeps only real capture settings', () => {
    expect(toExposure({})).toBeUndefined();
    expect(toExposure({ make: 'Sony', model: 'ILCE-7CM2' })).toBeUndefined();
    expect(toExposure({ aperture: 1.8, iso: -5, focal_length: 85, model: ' ILCE-7CM2 ' })).toEqual({
      aperture: 1.8,
      focal_length: 85,
      model: 'ILCE-7CM2',
    });
  });

  it('reads Google Drive metadata', () => {
    expect(
      fromDrive({ aperture: 2.8, exposureTime: 0.004, isoSpeed: 200, focalLength: 50 }),
    ).toEqual({ aperture: 2.8, exposure_time: 0.004, iso: 200, focal_length: 50 });
    expect(fromDrive({ cameraModel: 'X' })).toBeUndefined();
  });

  it('formats like a camera', () => {
    expect(
      exposureParts({ aperture: 2.8, exposure_time: 0.005, iso: 400, focal_length: 85.4 }).map(
        (p) => p.text,
      ),
    ).toEqual(['ƒ/2.8', '1/200 s', 'ISO 400', '85 mm']);
    expect(exposureParts({ exposure_time: 2 }).map((p) => p.text)).toEqual(['2 s']);
    expect(exposureParts(undefined)).toEqual([]);
  });

  it('drops unused photos and fills Drive photos', () => {
    const up = '/api/public/media/a.webp';
    const gone = '/api/public/media/b.webp';
    const drive = '/api/public/drive/media/abcdefghijkl.webp';
    const result = fillExposure(
      [up, drive],
      { [up]: { aperture: 2 }, [gone]: { iso: 100 } },
      (id) => (id === 'abcdefghijkl' ? { isoSpeed: 800 } : undefined),
    );
    expect(result).toEqual({ [up]: { aperture: 2 }, [drive]: { iso: 800 } });
  });
});
