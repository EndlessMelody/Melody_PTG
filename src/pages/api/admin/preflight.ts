import { endpoint, json } from '../../../lib/server/http';
import { requireAdmin } from '../../../lib/server/auth';
import { store } from '../../../lib/server/store';
import { preflightContent } from '../../../lib/server/preflight';
export const GET = endpoint(async (ctx) => {
  await requireAdmin(ctx);
  const current = await (
    await store()
  ).rpc<{ draft: unknown; draft_revision: number }>('melody_read', {
    p_scope: 'overview',
    p_admin: true,
  });
  return json({ revision: current.draft_revision, issues: await preflightContent(current.draft) });
});
