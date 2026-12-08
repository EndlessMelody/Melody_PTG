import { endpoint } from '../../../../../lib/server/http';
import { driveSnapshot, driveEngine, drivePhotoUrl } from '../../../../../lib/server/drive';
import { publishedContent } from '../../../../../lib/server/content';
import { requireAdmin } from '../../../../../lib/server/auth';
import { AppError } from '../../../../../lib/server/config';
import { FULL_EDGE, resizeVariant } from '../../../../../lib/server/photo-variants';
import { variantWidth } from '../../../../../lib/photo-size';
export const GET = endpoint(async (ctx) => {
  const match = /^([\w-]{10,200})\.webp$/.exec(ctx.params.id || '');
  if (!match) throw new AppError(404, 'NOT_FOUND');
  const id = match[1]!;
  const snapshot = await driveSnapshot();
  const file = [...snapshot.sample, ...snapshot.promotion].find((f) => f.id === id);
  if (!file) throw new AppError(404, 'NOT_FOUND');
  let isPublic = snapshot.sample.some((f) => f.id === id);
  if (!isPublic)
    isPublic = JSON.stringify(await publishedContent(true)).includes(drivePhotoUrl(id));
  if (!isPublic) await requireAdmin(ctx);
  // `?w=` (640/1280/2048) picks a resized copy; `size=thumb` is the older name for 640.
  const size =
    variantWidth(ctx.url.searchParams.get('w')) ??
    (ctx.url.searchParams.get('size') === 'thumb' ? 640 : FULL_EDGE);
  const format = ctx.url.searchParams.get('fm') === 'avif' ? 'avif' : 'webp';
  let bytes: Buffer;
  try {
    bytes = await resizeVariant(await driveEngine().bytes(id, file.resourceKey), size, format);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(422, 'INVALID_IMAGE', 'Ảnh không hợp lệ hoặc vượt kích thước cho phép.');
  }
  if (bytes.length > 4000000) throw new AppError(413, 'DRIVE_IMAGE_TOO_LARGE');
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': `image/${format}`,
      'Cache-Control': isPublic ? 'public, max-age=0, s-maxage=300' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
