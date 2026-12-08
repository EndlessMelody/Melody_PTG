/**
 * Size, colour and responsive sources for public CMS photos.
 *
 * Every public photo is served by one of two same-origin endpoints, which accept `?w=` for a
 * resized copy. The stored size (`content.photoMeta`, filled on save) lets pages reserve the
 * right space before the image loads.
 */
export interface PhotoMeta {
  /** Width in pixels of the served (largest) version. */
  w: number;
  /** Height in pixels of the served (largest) version. */
  h: number;
  /** Dominant colour, `#rrggbb`. */
  c: string;
}

/** Widths the media endpoints will produce. Anything else snaps up to the next one. */
export const VARIANT_WIDTHS = [640, 1280, 2048] as const;
export type VariantWidth = (typeof VARIANT_WIDTHS)[number];

const PUBLIC_PHOTO = /^\/api\/public\/(?:drive\/)?media\/[\w-]+\.webp$/;

export const isPublicPhotoUrl = (url: string) => PUBLIC_PHOTO.test(url);

/** Snaps a requested width to a supported one; `undefined` means "the full-size file". */
export function variantWidth(raw: string | null | undefined): VariantWidth | undefined {
  if (!raw) return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return VARIANT_WIDTHS.find((w) => w >= n) ?? undefined;
}

export const variantUrl = (url: string, width: VariantWidth) =>
  isPublicPhotoUrl(url) ? `${url}?w=${width}` : url;

/** `srcset` for a public photo, never listing a width larger than the photo itself. */
export function photoSrcset(url: string, meta?: PhotoMeta): string | undefined {
  if (!isPublicPhotoUrl(url)) return undefined;
  const widths = VARIANT_WIDTHS.filter((w) => !meta || w < meta.w);
  const entries = widths.map((w) => `${url}?w=${w} ${w}w`);
  if (meta) entries.push(`${url} ${meta.w}w`);
  return entries.length ? entries.join(', ') : undefined;
}

/**
 * The `<img>` attributes for a CMS photo: its true width/height when known (so the browser
 * reserves the right box), otherwise the caller's fallback ratio.
 */
export function photoAttrs(
  photoMeta: Record<string, PhotoMeta> | undefined,
  url: string,
  fallback: { width: number; height: number },
  sizes?: string,
) {
  const meta = photoMeta?.[url];
  const srcset = photoSrcset(url, meta);
  return {
    src: url,
    width: meta?.w ?? fallback.width,
    height: meta?.h ?? fallback.height,
    ...(srcset ? { srcset, sizes: sizes ?? '100vw' } : {}),
    ...(meta ? { 'data-dominant': meta.c } : {}),
  };
}

/** Every public photo URL referenced by promotion content, in a stable order. */
export function contentPhotoUrls(content: {
  heroImage?: string;
  about?: { portrait?: string };
  projects?: {
    cover: string;
    photos: { url: string }[];
    comparisons?: { before: string; after: string }[];
  }[];
  portfolio?: { url: string }[];
}): string[] {
  const urls = new Set<string>();
  const add = (url?: string) => {
    if (url && isPublicPhotoUrl(url)) urls.add(url);
  };
  add(content.heroImage);
  add(content.about?.portrait);
  for (const project of content.projects ?? []) {
    add(project.cover);
    for (const photo of project.photos) add(photo.url);
    for (const pair of project.comparisons ?? []) {
      add(pair.before);
      add(pair.after);
    }
  }
  for (const photo of content.portfolio ?? []) add(photo.url);
  return [...urls];
}
