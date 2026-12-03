import { endpoint, json, sameOrigin } from '../../../lib/server/http';
import { digest } from '../../../lib/server/auth';
import { store } from '../../../lib/server/store';
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  const token = ctx.cookies.get('melody_client')?.value;
  if (token) await (await store()).deleteSession(digest(token));
  ctx.cookies.delete('melody_client', { path: '/' });
  const account = ctx.cookies.get('melody_account')?.value;
  if (account)
    await (
      await store()
    ).rpc('melody_account', { p_action: 'session_delete', p_data: { hash: digest(account) } });
  ctx.cookies.delete('melody_account', { path: '/' });
  ctx.cookies.delete('melody_booking', { path: '/' });
  return json({ ok: true });
});
