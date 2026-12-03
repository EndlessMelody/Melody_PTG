import { endpoint, json } from '../../../lib/server/http';
import { requireAdmin } from '../../../lib/server/auth';
import { localEnabled, AppError } from '../../../lib/server/config';
import { localEmailInbox } from '../../../lib/server/account';
export const GET = endpoint(async (ctx) => {
  if (!localEnabled()) throw new AppError(404, 'NOT_FOUND');
  await requireAdmin(ctx);
  return json({ messages: localEmailInbox() });
});
