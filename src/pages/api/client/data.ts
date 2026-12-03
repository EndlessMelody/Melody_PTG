import { endpoint, json } from '../../../lib/server/http';
import { requireClient } from '../../../lib/server/auth';
import { store } from '../../../lib/server/store';
import { publishedContent } from '../../../lib/server/content';
import { clientActor } from '../../../lib/server/account';
export const GET = endpoint(async (ctx) => {
  const id = await requireClient(ctx);
  const db = await store();
  await db.rpc('melody_reminders');
  const [detail, content] = await Promise.all([
    db.rpc<Record<string, unknown>>('melody_read', {
      p_scope: 'booking',
      p_booking_id: id,
      p_admin: false,
    }),
    publishedContent(),
  ]);
  const actor = await clientActor(ctx, id);
  const extra = await db.rpc<Record<string, unknown>>('melody_client_extras', {
    p_booking_id: id,
    p_actor: actor === 'client' ? `legacy:${id}` : actor,
  });
  return json({
    ...detail,
    draft_scope: `${detail.draft_scope}:${actor}`,
    upgrade: { ...(detail.upgrade as object), ...extra },
    preparation: content.preparation,
    payment: content.settings,
  });
});
