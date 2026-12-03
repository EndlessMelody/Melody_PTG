import type { APIContext } from 'astro';

export const OAUTH_COOKIE = 'melody_drive_oauth';
export const OAUTH_COOKIE_PATH = '/api/admin/drive-storage';

/** Top-level navigation from Studio Desk: results go back to Settings rather than showing JSON. */
export const settingsRedirect = (ctx: APIContext, result: string, reason?: string) =>
  ctx.redirect(
    `/admin/?view=settings&drive=${result}${reason ? `&reason=${encodeURIComponent(reason)}` : ''}`,
    303,
  );
