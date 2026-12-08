/**
 * Minimal EXIF reader for JPEG files, run in the browser before the preview is re-encoded
 * (canvas output carries no EXIF). Reads only the camera fields the Darkroom and the loupe show.
 * Returns {} for anything it cannot read; a photo without EXIF is still a valid upload.
 */
export interface PhotoExif {
  make?: string;
  model?: string;
  lens?: string;
  /** Millimetres. */
  focal_length?: number;
  focal_length_35mm?: number;
  /** f-number, e.g. 2.8. */
  aperture?: number;
  /** Seconds, e.g. 0.005 for 1/200. */
  exposure_time?: number;
  iso?: number;
  /** ISO 8601 with offset. Without an offset in the file, the studio's +07:00 is assumed. */
  taken_at?: string;
}

const STUDIO_OFFSET = '+07:00';
const TAGS = {
  make: 0x010f,
  model: 0x0110,
  exifPointer: 0x8769,
  exposureTime: 0x829a,
  fNumber: 0x829d,
  iso: 0x8827,
  dateTimeOriginal: 0x9003,
  offsetTimeOriginal: 0x9011,
  focalLength: 0x920a,
  focalLength35: 0xa405,
  lensModel: 0xa434,
} as const;

type Entry = { type: number; count: number; valueOffset: number };

export function readExif(buffer: ArrayBuffer): PhotoExif {
  try {
    const tiff = findTiff(new DataView(buffer));
    return tiff ? parseTiff(tiff) : {};
  } catch {
    return {};
  }
}

/** Locates the TIFF header inside the JPEG APP1 "Exif" segment. */
function findTiff(view: DataView): DataView | undefined {
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return;
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) return;
    const marker = view.getUint8(offset + 1);
    if (marker === 0xda || marker === 0xd9) return; // image data starts: no EXIF before it
    const length = view.getUint16(offset + 2);
    if (length < 2) return;
    if (
      marker === 0xe1 &&
      offset + 10 <= view.byteLength &&
      view.getUint32(offset + 4) === 0x45786966 && // "Exif"
      view.getUint16(offset + 8) === 0
    ) {
      const start = offset + 10;
      const end = Math.min(offset + 2 + length, view.byteLength);
      return new DataView(view.buffer, view.byteOffset + start, end - start);
    }
    offset += 2 + length;
  }
}

function parseTiff(tiff: DataView): PhotoExif {
  const order = tiff.getUint16(0);
  if (order !== 0x4949 && order !== 0x4d4d) return {};
  const little = order === 0x4949;
  const u16 = (o: number) => tiff.getUint16(o, little);
  const u32 = (o: number) => tiff.getUint32(o, little);
  if (u16(2) !== 42) return {};

  const readIfd = (start: number) => {
    const entries = new Map<number, Entry>();
    if (start + 2 > tiff.byteLength) return entries;
    const count = Math.min(u16(start), 500);
    for (let i = 0; i < count; i++) {
      const at = start + 2 + i * 12;
      if (at + 12 > tiff.byteLength) break;
      entries.set(u16(at), { type: u16(at + 2), count: u32(at + 4), valueOffset: at + 8 });
    }
    return entries;
  };
  // Values longer than 4 bytes live elsewhere; the entry then holds their offset.
  const dataAt = (e: Entry, size: number) =>
    e.count * size > 4 ? u32(e.valueOffset) : e.valueOffset;
  const ascii = (e?: Entry) => {
    if (!e || e.type !== 2) return undefined;
    const at = dataAt(e, 1);
    const length = Math.min(e.count, 128);
    if (at + length > tiff.byteLength) return undefined;
    let text = '';
    for (let i = 0; i < length; i++) {
      const c = tiff.getUint8(at + i);
      if (c === 0) break;
      text += String.fromCharCode(c);
    }
    return text.trim() || undefined;
  };
  const rational = (e?: Entry) => {
    if (!e || (e.type !== 5 && e.type !== 10)) return undefined;
    const at = dataAt(e, 8);
    if (at + 8 > tiff.byteLength) return undefined;
    const signed = e.type === 10;
    const n = signed ? tiff.getInt32(at, little) : u32(at);
    const d = signed ? tiff.getInt32(at + 4, little) : u32(at + 4);
    return d ? n / d : undefined;
  };
  const integer = (e?: Entry) => {
    if (!e) return undefined;
    if (e.type === 3) return u16(e.valueOffset);
    if (e.type === 4) return u32(e.valueOffset);
    return undefined;
  };

  const ifd0 = readIfd(u32(4));
  const pointer = integer(ifd0.get(TAGS.exifPointer));
  const sub = pointer ? readIfd(pointer) : new Map<number, Entry>();

  const result: PhotoExif = {
    make: ascii(ifd0.get(TAGS.make)),
    model: ascii(ifd0.get(TAGS.model)),
    lens: ascii(sub.get(TAGS.lensModel)),
    focal_length: round(rational(sub.get(TAGS.focalLength)), 1),
    focal_length_35mm: integer(sub.get(TAGS.focalLength35)) || undefined,
    aperture: round(rational(sub.get(TAGS.fNumber)), 1),
    exposure_time: round(rational(sub.get(TAGS.exposureTime)), 6),
    iso: integer(sub.get(TAGS.iso)) || undefined,
    taken_at: takenAt(
      ascii(sub.get(TAGS.dateTimeOriginal)),
      ascii(sub.get(TAGS.offsetTimeOriginal)),
    ),
  };
  return Object.fromEntries(Object.entries(result).filter(([, v]) => v !== undefined)) as PhotoExif;
}

const round = (value: number | undefined, digits: number) =>
  value === undefined || !Number.isFinite(value) || value <= 0
    ? undefined
    : Number(value.toFixed(digits));

function takenAt(date?: string, offset?: string) {
  const m = date?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
  if (!m || m[1] === '0000') return undefined;
  const zone = offset && /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : STUDIO_OFFSET;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${zone}`;
  return Number.isNaN(Date.parse(iso)) ? undefined : iso;
}

/** Display string for a shutter speed: 0.005 → "1/200", 2 → "2s". */
export function formatExposure(seconds: number) {
  if (seconds >= 0.3) return `${Number(seconds.toFixed(1))}s`;
  return `1/${Math.round(1 / seconds)}`;
}
