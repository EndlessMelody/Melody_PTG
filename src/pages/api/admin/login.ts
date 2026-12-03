import { z } from 'zod';
import { endpoint, body, json, limit, sameOrigin } from '../../../lib/server/http';
import { authClient, localAdminLogin } from '../../../lib/server/auth';
import { AppError, env, localEnabled } from '../../../lib/server/config';
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  await limit(ctx, 'admin-login', 10, 900);
  const data = z
    .object({ email: z.email().max(254), password: z.string().min(1).max(200) })
    .parse(await body(ctx, 4000));
  if (localEnabled()) localAdminLogin(ctx, data.email, data.password);
  else {
    if (data.email.toLowerCase() !== env('MELODY_ADMIN_EMAIL').toLowerCase())
      throw new AppError(401, 'LOGIN_FAILED');
    const { error } = await authClient(ctx).auth.signInWithPassword(data);
    if (error) throw new AppError(401, 'LOGIN_FAILED');
  }
  return json({ ok: true });
});
