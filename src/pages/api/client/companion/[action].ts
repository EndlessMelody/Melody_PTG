import { z } from 'zod';
import { endpoint, body, json, sameOrigin, limit } from '../../../../lib/server/http';
import { digest } from '../../../../lib/server/auth';
import { store } from '../../../../lib/server/store';
import { AppError } from '../../../../lib/server/config';
export const GET = endpoint(async (ctx) => {
  if (ctx.params.action !== 'data') throw new AppError(404, 'NOT_FOUND');
  const token = ctx.cookies.get('melody_companion')?.value;
  if (!token || token.length > 100) throw new AppError(401, 'UNAUTHORIZED');
  return json(await (await store()).rpc('melody_companion', { p_hash: digest(token) }));
});
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  await limit(ctx, 'companion', 120, 60);
  const input = await body(ctx, 4000),
    db = await store();
  if (ctx.params.action === 'session') {
    const { token } = z.object({ token: z.string().min(40).max(100) }).parse(input);
    await db.rpc('melody_companion', { p_hash: digest(token) });
    ctx.cookies.set('melody_companion', token, {
      path: '/',
      httpOnly: true,
      secure: import.meta.env.PROD,
      sameSite: 'lax',
      maxAge: 7 * 86400,
    });
    return json({ ok: true });
  }
  if (ctx.params.action !== 'vote') throw new AppError(404, 'NOT_FOUND');
  const token = ctx.cookies.get('melody_companion')?.value;
  if (!token || token.length > 100) throw new AppError(401, 'UNAUTHORIZED');
  const data = z.object({ photo_id: z.uuid(), vote: z.boolean() }).parse(input);
  return json(
    await db.rpc('melody_companion', {
      p_hash: digest(token),
      p_action: 'vote',
      p_photo_id: data.photo_id,
      p_vote: data.vote,
    }),
  );
});
