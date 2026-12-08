// Real capture settings of a public photo (ANATOMY-OF-A-FRAME.md Ch 04). Only values read from
// the photo itself are ever stored or shown: the camera's EXIF (read in the browser before the
// upload re-encodes it) or Google Drive's own reading of the file. Never typed, never guessed.
import type { PhotoExif } from './exif';

export interface Exposure {
  /** f-number, e.g. 2.8. */
  aperture?: number;
  /** Seconds, e.g. 0.005 for 1/200. */
  exposure_time?: number;
  iso?: number;
  /** Millimetres, as recorded (not the 35 mm equivalent). */
  focal_length?: number;
  lens?: string;
  model?: string;
}

const positive = (v: unknown, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= max ? v : undefined;
const label = (v: unknown) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : undefined;

/** Keeps the capture settings; undefined when the photo carries none of them. */
export function toExposure(exif: Partial<PhotoExif> | undefined): Exposure | undefined {
  if (!exif) return undefined;
  const e: Exposure = {
    aperture: positive(exif.aperture, 64),
    exposure_time: positive(exif.exposure_time, 3600),
    iso: positive(exif.iso, 409600),
    focal_length: positive(exif.focal_length, 2000),
    lens: label(exif.lens),
    model: label(exif.model),
  };
  for (const k of Object.keys(e) as (keyof Exposure)[]) if (e[k] === undefined) delete e[k];
  const settings = e.aperture ?? e.exposure_time ?? e.iso ?? e.focal_length;
  return settings === undefined ? undefined : e;
}

/** Google Drive's `imageMediaMetadata`, as the Drive API names it. */
export interface DriveImageMetadata {
  cameraModel?: string;
  exposureTime?: number;
  aperture?: number;
  focalLength?: number;
  isoSpeed?: number;
  lens?: string;
}
export const fromDrive = (m: DriveImageMetadata | undefined) =>
  m
    ? toExposure({
        aperture: m.aperture,
        exposure_time: m.exposureTime,
        iso: m.isoSpeed,
        focal_length: m.focalLength,
        lens: m.lens,
        model: m.cameraModel,
      })
    : undefined;

const trim = (n: number) => Number(n.toFixed(1)).toString();
/** "ƒ/2.8", "1/200 s", "ISO 400", "85 mm", in that order; only what is known. */
export function exposureParts(e: Exposure | undefined) {
  if (!e) return [];
  const parts: { key: keyof Exposure; text: string }[] = [];
  if (e.aperture) parts.push({ key: 'aperture', text: `ƒ/${trim(e.aperture)}` });
  if (e.exposure_time)
    parts.push({
      key: 'exposure_time',
      text:
        e.exposure_time >= 0.3
          ? `${trim(e.exposure_time)} s`
          : `1/${Math.round(1 / e.exposure_time)} s`,
    });
  if (e.iso) parts.push({ key: 'iso', text: `ISO ${Math.round(e.iso)}` });
  if (e.focal_length) parts.push({ key: 'focal_length', text: `${Math.round(e.focal_length)} mm` });
  return parts;
}

/**
 * The exposure map for saved content: entries for photos the content still uses, plus Drive's
 * reading for Drive photos that have none yet (`drive` maps a Drive file id to its metadata).
 */
export function fillExposure(
  urls: string[],
  previous: Record<string, Exposure> | undefined,
  drive: (id: string) => DriveImageMetadata | undefined = () => undefined,
): Record<string, Exposure> {
  const result: Record<string, Exposure> = {};
  for (const url of urls) {
    const kept = toExposure(previous?.[url]);
    const id = url.match(/^\/api\/public\/drive\/media\/([\w-]+)\.webp$/)?.[1];
    const found = kept ?? (id ? fromDrive(drive(id)) : undefined);
    if (found) result[url] = found;
  }
  return result;
}
