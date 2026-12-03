import type { APIContext } from 'astro';
import { requireAdmin } from '../../../../lib/server/auth';
import { limit } from '../../../../lib/server/http';
import { AppError } from '../../../../lib/server/config';
import {
  authorizationUrl,
  googleConfigured,
  pkce,
  redirectUri,
} from '../../../../lib/server/storage/google';
import {
  OAUTH_COOKIE,
  OAUTH_COOKIE_PATH,
  settingsRedirect,
} from '../../../../lib/server/storage/oauth-route';

export async function GET(ctx: APIContext) {
  try {
    await requireAdmin(ctx);
    await limit(ctx, 'drive-connect', 10, 600);
    if (!googleConfigured()) throw new AppError(503, 'DRIVE_NOT_CONFIGURED');
    const redirect = redirectUri(ctx.url.origin);
    // The state cookie must live on the origin Google returns to.
    const target = new URL(redirect).origin;
    if (target !== ctx.url.origin)
      return ctx.redirect(new URL('/api/admin/drive-storage/connect', target).href, 303);
    const { state, verifier, challenge } = pkce();
    ctx.cookies.set(OAUTH_COOKIE, `${state}.${verifier}`, {
      path: OAUTH_COOKIE_PATH,
      httpOnly: true,
      secure: import.meta.env.PROD,
      sameSite: 'lax',
      maxAge: 600,
    });
    return ctx.redirect(authorizationUrl({ state, challenge, redirect }), 303);
  } catch (e) {
    return settingsRedirect(ctx, 'error', e instanceof AppError ? e.code : 'SERVER_ERROR');
  }
}
