import type { APIContext } from 'astro';
import { timingSafeEqual } from 'node:crypto';
import { requireAdmin } from '../../../../lib/server/auth';
import { AppError } from '../../../../lib/server/config';
import { store } from '../../../../lib/server/store';
import { completeConnection } from '../../../../lib/server/storage/connection';
import { redirectUri } from '../../../../lib/server/storage/google';
import {
  OAUTH_COOKIE,
  OAUTH_COOKIE_PATH,
  settingsRedirect,
} from '../../../../lib/server/storage/oauth-route';

const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function GET(ctx: APIContext) {
  const saved = ctx.cookies.get(OAUTH_COOKIE)?.value || '';
  ctx.cookies.delete(OAUTH_COOKIE, { path: OAUTH_COOKIE_PATH });
  try {
    await requireAdmin(ctx);
    const params = ctx.url.searchParams;
    if (params.get('error')) return settingsRedirect(ctx, 'cancelled');
    const [state = '', verifier = ''] = saved.split('.');
    const given = params.get('state') || '';
    const code = params.get('code') || '';
    // State ties the callback to the admin who started it (no login-CSRF with another account).
    if (!state || !verifier || !same(state, given) || !code || code.length > 2048)
      throw new AppError(400, 'DRIVE_STATE_INVALID');
    await completeConnection((await store()).rpc, {
      code,
      verifier,
      redirect: redirectUri(ctx.url.origin),
    });
    return settingsRedirect(ctx, 'connected');
  } catch (e) {
    if (!(e instanceof AppError))
      console.error('Drive connect failed:', e instanceof Error ? e.name : 'unknown');
    return settingsRedirect(ctx, 'error', e instanceof AppError ? e.code : 'SERVER_ERROR');
  }
}
