import { randomUUID, createHash } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { endpoint, json, limit, sameOrigin } from '../../../lib/server/http';
import { requireAdmin } from '../../../lib/server/auth';
import { AppError } from '../../../lib/server/config';
import { store } from '../../../lib/server/store';
import { photoMeta, type StoredPhotoMeta } from '../../../lib/server/photo-meta';
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  const actor = await requireAdmin(ctx);
  await limit(ctx, 'upload', 120, 60);
  if (Number(ctx.request.headers.get('content-length') || 0) > 3500000)
    throw new AppError(413, 'TOO_LARGE', 'Ảnh preview cần nhỏ hơn 3 MB.');
  // Count streamed bytes as well: Content-Length is optional and cannot be trusted.
  const reader = ctx.request.body?.getReader();
  if (!reader) throw new AppError(400, 'INVALID_INPUT');
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const r = await reader.read();
    if (r.done) break;
    size += r.value.length;
    if (size > 3500000) {
      await reader.cancel();
      throw new AppError(413, 'TOO_LARGE', 'Ảnh preview cần nhỏ hơn 3 MB.');
    }
    chunks.push(r.value);
  }
  const form = await new Request(ctx.url, {
    method: 'POST',
    headers: { 'content-type': ctx.request.headers.get('content-type') || '' },
    body: Buffer.concat(chunks),
  }).formData();
  const file = form.get('file');
  if (!(file instanceof File) || file.size > 3000000)
    throw new AppError(400, 'INVALID_INPUT', 'Chọn ảnh JPG, PNG hoặc WebP dưới 3 MB.');
  const bookingId = form.get('bookingId');
  const db = await store();
  if (bookingId)
    await db.rpc('melody_read', {
      p_scope: 'booking',
      p_booking_id: z.uuid().parse(bookingId),
      p_admin: true,
    });
  let bytes: Buffer;
  let meta: StoredPhotoMeta | undefined;
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 40000000,
      animated: false,
    });
    const metadata = await image.metadata();
    if (
      !['jpeg', 'png', 'webp', 'avif'].includes(metadata.format || '') &&
      !(metadata.format === 'heif' && metadata.compression === 'av1')
    )
      throw new Error();
    const output = await image
      .rotate()
      .resize(2200, 2200, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer({ resolveWithObject: true });
    bytes = output.data;
    if (bookingId && !form.get('proofPhotoId')) {
      const { dominant } = await sharp(bytes).resize(64, 64, { fit: 'inside' }).stats();
      meta = photoMeta(form.get('meta'), output.info, dominant);
    }
  } catch {
    throw new AppError(400, 'INVALID_IMAGE', 'Ảnh không hợp lệ hoặc vượt kích thước cho phép.');
  }
  const name = `${randomUUID()}.webp`;
  const proofPhotoId = form.get('proofPhotoId')
    ? z.uuid().parse(form.get('proofPhotoId'))
    : undefined;
  const requestKey = form.get('request_key') ? z.uuid().parse(form.get('request_key')) : undefined;
  const fingerprint = createHash('sha256').update(bytes).digest('hex');
  if (proofPhotoId && bookingId && requestKey) {
    const previous = await db.rpc('melody_upload_retry', {
      p_booking_id: bookingId,
      p_key: requestKey,
      p_photo_id: proofPhotoId,
      p_fingerprint: fingerprint,
    });
    if (previous) return json(previous);
  }
  const path = bookingId ? `private/${bookingId}/${name}` : `public/${name}`;
  await db.upload(path, bytes);
  if (bookingId) {
    const filename = z
      .string()
      .trim()
      .min(1)
      .max(255)
      .parse(form.get('filename') || file.name);
    const kind = z.enum(['solo', 'couple']).parse(form.get('kind') || 'solo');
    const result = await db.rpc('melody_command', {
      p_action: proofPhotoId ? 'proof_add' : 'photo_add',
      p_data: proofPhotoId
        ? {
            photo_id: proofPhotoId,
            path,
            request_key: requestKey || null,
            fingerprint,
            change_note: z
              .string()
              .trim()
              .max(2000)
              .parse(form.get('change_note') || ''),
          }
        : { filename, path, kind, sort_order: 0, meta },
      p_actor: actor,
      p_booking_id: bookingId,
    });
    return json(result);
  }
  return json({ url: `/api/public/media/${name}` });
});
