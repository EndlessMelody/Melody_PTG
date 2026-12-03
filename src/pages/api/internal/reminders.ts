import { timingSafeEqual } from 'node:crypto';
import { digest } from '../../../lib/server/auth';
import { env, AppError } from '../../../lib/server/config';
import { endpoint, json } from '../../../lib/server/http';
import { store } from '../../../lib/server/store';
import { drainEmails } from '../../../lib/server/email';
export const GET = endpoint(async (ctx) => {
  const secret = env('CRON_SECRET');
  if (
    !secret ||
    !timingSafeEqual(
      Buffer.from(digest(ctx.request.headers.get('authorization') || '')),
      Buffer.from(digest(`Bearer ${secret}`)),
    )
  )
    throw new AppError(401, 'UNAUTHORIZED');
  await (await store()).rpc('melody_reminders');
  await drainEmails();
  return json({ ok: true });
});
