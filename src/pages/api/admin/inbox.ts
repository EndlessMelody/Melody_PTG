import { endpoint, json } from '../../../lib/server/http';
import { requireAdmin } from '../../../lib/server/auth';
import { store } from '../../../lib/server/store';
export const GET = endpoint(async (ctx) => {
  await requireAdmin(ctx);
  return json(
    await (
      await store()
    ).rpc('melody_inbox', {
      p_kind: (ctx.url.searchParams.get('kind') || '').slice(0, 30),
      p_offset: Math.max(0, Math.min(100000, Number(ctx.url.searchParams.get('offset')) || 0)),
    }),
  );
});
