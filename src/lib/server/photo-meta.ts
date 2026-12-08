import { photoUploadMetaSchema } from '../portal/validation';

export interface StoredPhotoMeta {
  width: number;
  height: number;
  taken_at?: string;
  exif: Record<string, unknown>;
  dominant_color: string;
}

const hex = (n: number) =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');

/**
 * Combines the browser's reading of the original (size, EXIF) with what the server measured on
 * the preview it stores. The browser's size is kept only when its ratio matches the preview's,
 * otherwise the preview size stands in, so a layout never gets a wrong ratio.
 */
export function photoMeta(
  raw: unknown,
  preview: { width: number; height: number },
  dominant: { r: number; g: number; b: number },
): StoredPhotoMeta {
  const dominant_color = `#${hex(dominant.r)}${hex(dominant.g)}${hex(dominant.b)}`;
  const fallback = { width: preview.width, height: preview.height, exif: {}, dominant_color };
  let value: unknown;
  try {
    value = typeof raw === 'string' && raw ? JSON.parse(raw) : undefined;
  } catch {
    return fallback;
  }
  const parsed = photoUploadMetaSchema.safeParse(value);
  if (!parsed.success) return fallback;
  const { width, height, taken_at, exif } = parsed.data;
  const ratio = width / height;
  const previewRatio = preview.width / preview.height;
  // The preview is rounded to whole pixels, so allow a little more than one pixel of drift.
  const tolerance = 2 / Math.min(preview.width, preview.height) + 0.005;
  if (Math.abs(ratio - previewRatio) / previewRatio > tolerance)
    return { ...fallback, exif, ...(taken_at ? { taken_at } : {}) };
  return { width, height, exif, dominant_color, ...(taken_at ? { taken_at } : {}) };
}
