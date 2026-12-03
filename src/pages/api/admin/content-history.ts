import { z } from 'zod';
import { endpoint, json } from '../../../lib/server/http';
import { requireAdmin } from '../../../lib/server/auth';
import { store } from '../../../lib/server/store';
export const GET = endpoint(async (ctx) => {
  await requireAdmin(ctx);
  const id = ctx.url.searchParams.get('id');
  return json(
    await (
      await store()
    ).rpc('melody_history', {
      p_id: id ? z.uuid().parse(id) : null,
      p_offset: Math.max(0, Math.min(10000, Number(ctx.url.searchParams.get('offset')) || 0)),
    }),
  );
});
