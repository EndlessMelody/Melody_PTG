import { endpoint, json } from '../../../../lib/server/http';
import { accountIdentity, emailLoginEnabled } from '../../../../lib/server/account';
import { requireClient, clientIdentity } from '../../../../lib/server/auth';
import { store } from '../../../../lib/server/store';
export const GET = endpoint(async (ctx) => {
  const account = await accountIdentity(ctx);
  if (!account) {
    await requireClient(ctx);
    return json({
      account: null,
      bookings: [],
      active_booking: await clientIdentity(ctx),
      emailEnabled: emailLoginEnabled(),
    });
  }
  const data = await (
    await store()
  ).rpc<Record<string, unknown>>('melody_account', { p_action: 'list', p_account_id: account.id });
  return json({
    ...data,
    active_booking: await clientIdentity(ctx),
    emailEnabled: emailLoginEnabled(),
  });
});
