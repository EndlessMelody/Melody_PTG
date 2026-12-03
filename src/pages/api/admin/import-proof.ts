import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { endpoint, json, body, sameOrigin, limit } from '../../../lib/server/http';
import { requireAdmin } from '../../../lib/server/auth';
import { store } from '../../../lib/server/store';
import { AppError } from '../../../lib/server/config';
import type { BookingDetail } from '../../../lib/portal/types';
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  const actor = await requireAdmin(ctx);
  await limit(ctx, 'import-proof', 30, 60);
  const input = z.object({ bookingId: z.uuid(), consentId: z.uuid() }).parse(await body(ctx));
  const db = await store();
  const detail = await db.rpc<BookingDetail>('melody_read', {
    p_scope: 'booking',
    p_booking_id: input.bookingId,
    p_admin: true,
  });
  const consent = detail.consents.find((c) => c.id === input.consentId && c.status === 'approved');
  if (!consent) throw new AppError(409, 'CONSENT_REQUIRED');
  const proof = detail.proofs.find((p) => p.id === consent.proof_id)!;
  const path = await db.rpc<string>('melody_proof_path', {
    p_id: proof.id,
    p_booking_id: input.bookingId,
    p_admin: true,
  });
  const source = await db.media(path);
  let bytes: Uint8Array;
  if ('bytes' in source) bytes = new Uint8Array(source.bytes!);
  else {
    const r = await fetch(source.url!);
    if (!r.ok) throw new AppError(503, 'DATABASE_ERROR');
    bytes = new Uint8Array(await r.arrayBuffer());
  }
  const id = randomUUID(),
    url = `/api/public/media/${id}.webp`;
  await db.upload(`public/${id}.webp`, bytes);
  const filename = detail.photos.find((p) => p.id === proof.photo_id)?.filename || 'Ảnh retouch';
  await db.rpc('melody_command', {
    p_action: 'public_asset_register',
    p_booking_id: input.bookingId,
    p_actor: actor,
    p_data: { id, url, filename, consent_id: consent.id, consent_version: consent.version },
  });
  return json({ url, filename, credit: consent.credit });
});
