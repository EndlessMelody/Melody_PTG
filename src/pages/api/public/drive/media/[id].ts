import sharp from 'sharp';
import { endpoint } from '../../../../../lib/server/http';
import {
  driveSnapshot,
  driveEngine,
  drivePhotoUrl,
  driveSlotFiles,
} from '../../../../../lib/server/drive';
import { publishedContent } from '../../../../../lib/server/content';
import { requireAdmin } from '../../../../../lib/server/auth';
import { AppError } from '../../../../../lib/server/config';
export const GET = endpoint(async (ctx) => {
  const match = /^([\w-]{10,200})\.webp$/.exec(ctx.params.id || '');
  if (!match) throw new AppError(404, 'NOT_FOUND');
  const id = match[1]!;
  const snapshot = await driveSnapshot();
  const file = [...snapshot.sample, ...snapshot.promotion].find((f) => f.id === id);
  if (!file) throw new AppError(404, 'NOT_FOUND');
  // Public: every Sample photo, promotion files named after a website spot, and promotion
  // files the published content links to. Anything else stays visible to Studio only.
  let isPublic =
    snapshot.sample.some((f) => f.id === id) ||
    Object.values(driveSlotFiles(snapshot)).some((f) => f.id === id);
  if (!isPublic)
    isPublic = JSON.stringify(await publishedContent(true)).includes(drivePhotoUrl(id));
  if (!isPublic) await requireAdmin(ctx);
  const size = ctx.url.searchParams.get('size') === 'thumb' ? 640 : 2200;
  let bytes: Buffer;
  try {
    const image = sharp(await driveEngine().bytes(id, file.resourceKey), {
      limitInputPixels: 40000000,
      animated: false,
    });
    const info = await image.metadata();
    if (!['jpeg', 'png', 'webp', 'avif'].includes(info.format || ''))
      throw new Error('Unsupported image');
    bytes = await image
      .rotate()
      .resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: size === 640 ? 78 : 84 })
      .toBuffer();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(422, 'INVALID_IMAGE', 'Ảnh không hợp lệ hoặc vượt kích thước cho phép.');
  }
  if (bytes.length > 4000000) throw new AppError(413, 'DRIVE_IMAGE_TOO_LARGE');
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': isPublic ? 'public, max-age=0, s-maxage=300' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
