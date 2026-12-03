import { endpoint, json, sameOrigin } from '../../../lib/server/http';
import { authClient, localAdminLogout } from '../../../lib/server/auth';
import { localEnabled } from '../../../lib/server/config';
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  if (localEnabled()) localAdminLogout(ctx);
  else await authClient(ctx).auth.signOut();
  return json({ ok: true });
});
