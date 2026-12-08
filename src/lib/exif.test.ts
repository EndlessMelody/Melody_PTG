import { describe, expect, it } from 'vitest';
import { formatExposure, readExif } from './exif';

type Tag = { tag: number; type: 2 | 3 | 5; value: string | number | [number, number] };

/** Builds a minimal JPEG: SOI, APP1 Exif with IFD0 + Exif sub-IFD, then SOS. */
function jpeg(ifd0: Tag[], sub: Tag[], little = true) {
  const bytes: number[] = [];
  const w16 = (a: number[], v: number) =>
    little ? a.push(v & 255, v >> 8) : a.push(v >> 8, v & 255);
  const w32 = (a: number[], v: number) =>
    little
      ? a.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24)
      : a.push(v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255);
  const tiff: number[] = [];
  little ? tiff.push(0x49, 0x49) : tiff.push(0x4d, 0x4d);
  w16(tiff, 42);
  w32(tiff, 8);
  const ifdSize = (n: number) => 2 + n * 12 + 4;
  const ifd0Tags = [...ifd0, { tag: 0x8769, type: 3 as const, value: 0 }];
  const subStart = 8 + ifdSize(ifd0Tags.length);
  let dataStart = subStart + ifdSize(sub.length);
  const data: number[] = [];
  const writeIfd = (tags: Tag[]) => {
    w16(tiff, tags.length);
    for (const t of [...tags].sort((a, b) => a.tag - b.tag)) {
      w16(tiff, t.tag);
      if (t.tag === 0x8769) {
        w16(tiff, 4);
        w32(tiff, 1);
        w32(tiff, subStart);
        continue;
      }
      w16(tiff, t.type);
      if (t.type === 3) {
        w32(tiff, 1);
        w16(tiff, t.value as number);
        w16(tiff, 0);
      } else if (t.type === 5) {
        w32(tiff, 1);
        w32(tiff, dataStart + data.length);
        const [n, d] = t.value as [number, number];
        w32(data, n);
        w32(data, d);
      } else {
        const text = `${t.value}\0`;
        w32(tiff, text.length);
        if (text.length <= 4) {
          const chars = [...text].map((c) => c.charCodeAt(0));
          tiff.push(...chars, ...Array(4 - chars.length).fill(0));
        } else {
          w32(tiff, dataStart + data.length);
          data.push(...[...text].map((c) => c.charCodeAt(0)));
        }
      }
    }
    w32(tiff, 0);
  };
  writeIfd(ifd0Tags);
  writeIfd(sub);
  tiff.push(...data);
  dataStart = 0;
  const segment = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const length = segment.length + 2;
  bytes.push(0xff, 0xd8, 0xff, 0xe1, length >> 8, length & 255, ...segment, 0xff, 0xda, 0, 2);
  return new Uint8Array(bytes).buffer;
}

const camera: Tag[] = [
  { tag: 0x010f, type: 2, value: 'Sony' },
  { tag: 0x0110, type: 2, value: 'ILCE-7M4' },
];
const shot: Tag[] = [
  { tag: 0x829a, type: 5, value: [1, 200] },
  { tag: 0x829d, type: 5, value: [28, 10] },
  { tag: 0x8827, type: 3, value: 400 },
  { tag: 0x9003, type: 2, value: '2026:11:14 15:30:05' },
  { tag: 0x920a, type: 5, value: [85, 1] },
  { tag: 0xa434, type: 2, value: 'FE 85mm F1.8' },
];

describe('readExif', () => {
  it('reads camera, lens and exposure from a little-endian JPEG', () => {
    expect(readExif(jpeg(camera, shot))).toEqual({
      make: 'Sony',
      model: 'ILCE-7M4',
      lens: 'FE 85mm F1.8',
      focal_length: 85,
      aperture: 2.8,
      exposure_time: 0.005,
      iso: 400,
      taken_at: '2026-11-14T15:30:05+07:00',
    });
  });

  it('reads big-endian files and keeps a recorded time offset', () => {
    const result = readExif(
      jpeg(camera, [...shot, { tag: 0x9011, type: 2, value: '+09:00' }], false),
    );
    expect(result.model).toBe('ILCE-7M4');
    expect(result.iso).toBe(400);
    expect(result.taken_at).toBe('2026-11-14T15:30:05+09:00');
  });

  it('returns nothing for files without EXIF or that are not JPEG', () => {
    expect(readExif(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]).buffer)).toEqual({});
    expect(readExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toEqual({});
    expect(readExif(new ArrayBuffer(0))).toEqual({});
  });

  it('survives truncated EXIF data', () => {
    const full = new Uint8Array(jpeg(camera, shot));
    expect(() => readExif(full.slice(0, 40).buffer)).not.toThrow();
  });
});

describe('formatExposure', () => {
  it('formats fast and slow shutter speeds', () => {
    expect(formatExposure(0.005)).toBe('1/200');
    expect(formatExposure(2)).toBe('2s');
  });
});
