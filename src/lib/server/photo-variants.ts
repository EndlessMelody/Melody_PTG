import sharp from 'sharp';
import { AppError } from './config';
import { store } from './store';
import { driveEngine, driveSnapshot } from './drive';
import { contentPhotoUrls, type PhotoMeta } from '../photo-size';

/** Longest edge of the full-size public file; matches what the upload endpoint stores. */
export const FULL_EDGE = 2200;
export type VariantFormat = 'webp' | 'avif';

const open = (bytes: Uint8Array) =>
  sharp(bytes, { limitInputPixels: 40000000, animated: false, failOn: 'error' });

/**
 * Resizes an image to `width` pixels wide (never enlarging), auto-rotated, as WebP or
 * AVIF. Colour stays in sRGB with its profile, so a resized copy matches the full-size file.
 */
export async function resizeVariant(
  bytes: Uint8Array,
  width: number,
  format: VariantFormat = 'webp',
): Promise<Buffer> {
  const image = open(bytes);
  const info = await image.metadata();
  if (!['jpeg', 'png', 'webp', 'avif', 'heif'].includes(info.format || ''))
    throw new AppError(422, 'INVALID_IMAGE');
  const resized = image
    .rotate()
    // `w` descriptors in srcset are image widths, so limit the width, not the longest edge.
    .resize({ width, withoutEnlargement: true })
    .keepIccProfile();
  return format === 'avif'
    ? resized.avif({ quality: width <= 640 ? 55 : 62, effort: 4 }).toBuffer()
    : resized.webp({ quality: width <= 640 ? 78 : 84 }).toBuffer();
}

/** Size of the full-size served version and its dominant colour. */
export async function measurePhoto(bytes: Uint8Array): Promise<PhotoMeta> {
  const { data, info } = await open(bytes)
    .rotate()
    .resize(FULL_EDGE, FULL_EDGE, { fit: 'inside', withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });
  const { dominant } = await sharp(data).resize(64, 64, { fit: 'inside' }).stats();
  const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
  return {
    w: info.width,
    h: info.height,
    c: `#${hex(dominant.r)}${hex(dominant.g)}${hex(dominant.b)}`,
  };
}

/** Bytes of a file in the public media bucket (`public/<uuid>.webp`). */
export async function publicMediaBytes(path: string): Promise<Uint8Array> {
  const asset = await (await store()).media(path);
  if ('bytes' in asset && asset.bytes) return asset.bytes;
  if ('url' in asset && asset.url) {
    const response = await fetch(asset.url);
    if (!response.ok) throw new AppError(404, 'NOT_FOUND');
    return new Uint8Array(await response.arrayBuffer());
  }
  throw new AppError(404, 'NOT_FOUND');
}

/** Bytes of a public CMS photo, from either the media bucket or the owner's Drive. */
export async function publicPhotoBytes(url: string): Promise<Uint8Array> {
  const media = /^\/api\/public\/media\/([a-f0-9-]{36}\.webp)$/.exec(url);
  if (media) return publicMediaBytes(`public/${media[1]}`);
  const drive = /^\/api\/public\/drive\/media\/([\w-]{10,200})\.webp$/.exec(url);
  if (drive) {
    const snapshot = await driveSnapshot();
    const file = [...snapshot.sample, ...snapshot.promotion].find((f) => f.id === drive[1]);
    if (!file) throw new AppError(404, 'NOT_FOUND');
    return driveEngine().bytes(file.id, file.resourceKey);
  }
  throw new AppError(404, 'NOT_FOUND');
}

// The editor autosaves without taking the server's copy back, so the same new photo can arrive
// several times before a reload. Public photo URLs name immutable files, so remember results.
const measured = new Map<string, PhotoMeta>();
async function measureCached(url: string) {
  const hit = measured.get(url);
  if (hit) return hit;
  const meta = await measurePhoto(await publicPhotoBytes(url));
  if (measured.size >= 2000) measured.delete(measured.keys().next().value!);
  measured.set(url, meta);
  return meta;
}

/**
 * Returns the size/colour map for every photo the content uses. Entries already present are
 * kept, unused ones are dropped, and only new photos are measured (four at a time). A photo
 * that cannot be read is left out: pages then fall back to their default ratio, as before.
 */
export async function fillPhotoMeta(
  content: Parameters<typeof contentPhotoUrls>[0] & { photoMeta?: Record<string, PhotoMeta> },
  measure: (url: string) => Promise<PhotoMeta> = measureCached,
): Promise<Record<string, PhotoMeta>> {
  const previous = content.photoMeta ?? {};
  const urls = contentPhotoUrls(content);
  const result: Record<string, PhotoMeta> = {};
  const missing: string[] = [];
  for (const url of urls) {
    if (previous[url]) result[url] = previous[url];
    else missing.push(url);
  }
  let next = 0;
  const worker = async () => {
    while (next < missing.length) {
      const url = missing[next++]!;
      try {
        result[url] = await measure(url);
      } catch {
        // Unreadable or no longer available: leave it unmeasured.
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, missing.length) }, worker));
  // Keep the map in content order so saved drafts diff cleanly.
  return Object.fromEntries(urls.filter((u) => result[u]).map((u) => [u, result[u]!]));
}
