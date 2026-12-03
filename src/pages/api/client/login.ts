import { z } from 'zod';
import { endpoint, body, json, limit, sameOrigin } from '../../../lib/server/http';
import { loginClient } from '../../../lib/server/auth';
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  await limit(ctx, 'client-login', 12, 900);
  const data = z
    .object({ code: z.string().trim().min(1).max(40), access: z.string().min(1).max(100) })
    .parse(await body(ctx, 4000));
  await loginClient(ctx, data.code, data.access);
  return json({ ok: true });
});
