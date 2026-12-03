import { endpoint, json, limit } from '../../../lib/server/http';
import { requireAdmin } from '../../../lib/server/auth';
import { store } from '../../../lib/server/store';
export const GET = endpoint(async (ctx) => {
  await requireAdmin(ctx);
  await limit(ctx, 'search', 120, 60);
  const q = (ctx.url.searchParams.get('q') || '').trim().slice(0, 150);
  return json(q.length < 2 ? [] : await (await store()).rpc('melody_search', { p_query: q }));
});
