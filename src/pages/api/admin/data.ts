import { z } from 'zod';
import { endpoint, json } from '../../../lib/server/http';
import { requireAdmin } from '../../../lib/server/auth';
import { store } from '../../../lib/server/store';
export const GET = endpoint(async (ctx) => {
  const actor = await requireAdmin(ctx);
  const db = await store();
  const id = ctx.url.searchParams.get('booking');
  if (id) {
    const detail = await db.rpc<Record<string, unknown>>('melody_read', {
      p_scope: 'booking',
      p_booking_id: z.uuid().parse(id),
      p_admin: true,
    });
    const extra = await db.rpc<Record<string, unknown>>('melody_client_extras', {
      p_booking_id: id,
      p_actor: actor,
    });
    return json({ ...detail, upgrade: { ...(detail.upgrade as object), ...extra } });
  }
  await db.rpc('melody_reminders');
  return json(await db.rpc('melody_read', { p_scope: 'overview', p_admin: true }));
});
