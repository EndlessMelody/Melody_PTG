import type { APIContext } from 'astro';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { requireAdmin, requireClient } from './auth';
import { clientActor } from './account';
import { store } from './store';
import { endpoint, json, sameOrigin, limit } from './http';
import { AppError } from './config';
import type { Attachment } from '../portal/client-upgrade';

async function access(ctx: APIContext, admin: boolean, requested?: unknown) {
  if (admin)
    return {
      actor: await requireAdmin(ctx),
      booking: z.uuid().parse(requested || ctx.url.searchParams.get('booking')),
    };
  const booking = await requireClient(ctx);
  if (requested && requested !== booking) throw new AppError(403, 'FORBIDDEN');
  return { booking, actor: await clientActor(ctx, booking) };
}
export const uploadAttachment = (admin: boolean) =>
  endpoint(async (ctx) => {
    sameOrigin(ctx);
    if (admin) await requireAdmin(ctx);
    else await requireClient(ctx);
    await limit(ctx, 'attachment-upload', 40, 60);
    const reader = ctx.request.body?.getReader();
    if (!reader) throw new AppError(400, 'INVALID_INPUT');
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > 3500000) {
        await reader.cancel();
        throw new AppError(413, 'TOO_LARGE', 'Mỗi tệp cần nhỏ hơn 3 MB.');
      }
      chunks.push(part.value);
    }
    const form = await new Request(ctx.url, {
      method: 'POST',
      headers: { 'Content-Type': ctx.request.headers.get('content-type') || '' },
      body: Buffer.concat(chunks),
    }).formData();
    const file = form.get('file');
    if (!(file instanceof File) || !file.size || file.size > 3000000)
      throw new AppError(400, 'INVALID_INPUT', 'Chọn ảnh hoặc PDF dưới 3 MB.');
    const purpose = z.enum(['moodboard', 'message']).parse(form.get('purpose'));
    const { booking, actor } = await access(ctx, admin, form.get('bookingId'));
    let bytes = Buffer.from(await file.arrayBuffer()),
      contentType = 'image/webp',
      extension = 'webp';
    if (file.type === 'application/pdf' && purpose === 'message') {
      if (
        !bytes.subarray(0, 5).equals(Buffer.from('%PDF-')) ||
        !bytes.subarray(-2048).includes(Buffer.from('%%EOF'))
      )
        throw new AppError(400, 'INVALID_FILE', 'Tệp PDF không hợp lệ.');
      contentType = 'application/pdf';
      extension = 'pdf';
    } else {
      try {
        const image = sharp(bytes, { limitInputPixels: 40000000, animated: false });
        const meta = await image.metadata();
        if (
          !['jpeg', 'png', 'webp', 'avif'].includes(meta.format || '') &&
          !(meta.format === 'heif' && meta.compression === 'av1')
        )
          throw new Error();
        bytes = await image
          .rotate()
          .resize(1800, 1800, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 84 })
          .toBuffer();
      } catch {
        throw new AppError(400, 'INVALID_IMAGE', 'Chọn ảnh JPG, PNG, WebP, AVIF hoặc PDF hợp lệ.');
      }
    }
    if (bytes.length > 3000000) throw new AppError(413, 'TOO_LARGE', 'Tệp vượt 3 MB sau xử lý.');
    const id = randomUUID(),
      path = `private/${booking}/attachments/${id}.${extension}`;
    const filename =
      file.name.replace(/[\r\n\x00-\x1f]/g, '').slice(0, 255) || `attachment.${extension}`;
    const db = await store();
    await db.upload(path, bytes, contentType);
    await db.rpc('melody_command', {
      p_action: 'attachment_add',
      p_booking_id: booking,
      p_actor: actor,
      p_data: { id, path, filename, content_type: contentType, size: bytes.length, purpose },
    });
    return json({
      id,
      filename,
      content_type: contentType,
      size: bytes.length,
      purpose,
      message_id: null,
    });
  });
export const readAttachment = (admin: boolean) =>
  endpoint(async (ctx) => {
    const { booking, actor } = await access(ctx, admin);
    const db = await store();
    const item = await db.rpc<(Attachment & { path: string }) | null>('melody_attachment', {
      p_id: z.uuid().parse(ctx.params.id),
      p_booking_id: booking,
      p_actor: actor === 'client' ? `legacy:${booking}` : actor,
    });
    if (!item) throw new AppError(404, 'NOT_FOUND');
    const asset = await db.media(item.path);
    const response = 'url' in asset ? await fetch(asset.url!) : null;
    if (response && !response.ok) throw new AppError(404, 'NOT_FOUND');
    const downloadName = `${item.filename.replace(/\.[^.]*$/, '')}.${item.content_type === 'application/pdf' ? 'pdf' : 'webp'}`;
    return new Response(
      response ? response.body : new Uint8Array('bytes' in asset ? asset.bytes : []),
      {
        headers: {
          'Content-Type': item.content_type,
          'Content-Disposition': `${item.content_type === 'application/pdf' ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(downloadName)}`,
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
          'Referrer-Policy': 'no-referrer',
        },
      },
    );
  });
