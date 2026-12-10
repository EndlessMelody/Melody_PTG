import { defineMiddleware } from 'astro:middleware';
import { publishedContent, normalizeContent } from './lib/server/content';
import { contentDraftSchema, safeUrl } from './lib/portal/validation';
import { requireAdmin } from './lib/server/auth';
import { defaultContent } from './lib/portal/defaults';
import type { AdminOverview } from './lib/portal/types';
import { store } from './lib/server/store';
import { env, localEnabled } from './lib/server/config';
import { z } from 'zod';
import type { ContentHistory } from './lib/portal/types';
import { languageFromPath, publicPath } from './lib/i18n';
import { localizeHtml } from './lib/server/localize-html';
import { withDriveSlots } from './lib/server/drive';

export const onRequest = defineMiddleware(async (ctx, next) => {
  ctx.locals.language = languageFromPath(ctx.url.pathname);
  const path = publicPath(ctx.url.pathname);
  let publicContentPage = false;
  const embeddedPreview = /^\/admin\/preview(?:\/about|\/sample|\/work\/[^/]+)?\/?$/.test(path);
  if (embeddedPreview && ctx.url.searchParams.get('lang') === 'en') ctx.locals.language = 'en';
  if (
    path === '/' ||
    path === '/guide/' ||
    path === '/guide' ||
    path === '/demo/' ||
    /^\/(about|sample)\/?$/.test(path) ||
    path.startsWith('/work/') ||
    embeddedPreview
  ) {
    if (ctx.url.searchParams.get('preview') === 'draft' || embeddedPreview) {
      try {
        await requireAdmin(ctx);
        const data = await (
          await store()
        ).rpc<AdminOverview>('melody_read', { p_scope: 'overview', p_admin: true });
        const revision = ctx.url.searchParams.get('revision');
        const snapshot = revision
          ? await (
              await store()
            ).rpc<ContentHistory | null>('melody_history', {
              p_id: z.uuid().parse(revision),
              p_offset: 0,
            })
          : null;
        if (revision && !snapshot)
          return new Response('Bản lịch sử không còn được lưu.', {
            status: 404,
            headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' },
          });
        ctx.locals.content = normalizeContent(
          contentDraftSchema.parse({ ...defaultContent(), ...(snapshot?.content || data.draft) }),
        );
        for (const key of ['facebook', 'instagram', 'zalo'] as const)
          if (!safeUrl.safeParse(ctx.locals.content.settings[key]).success)
            ctx.locals.content.settings[key] = '';
        for (const quote of ctx.locals.content.quotes)
          if (!safeUrl.safeParse(quote.sourceUrl || '').success) quote.sourceUrl = '';
        ctx.locals.preview = true;
      } catch {
        return new Response('Bạn cần đăng nhập quản trị để xem bản nháp.', {
          status: 403,
          headers: {
            'Cache-Control': 'private, no-store',
            'X-Robots-Tag': 'noindex, nofollow',
            'X-Frame-Options': embeddedPreview ? 'SAMEORIGIN' : 'DENY',
            'Content-Security-Policy': `default-src 'none'; frame-ancestors ${embeddedPreview ? "'self'" : "'none'"}`,
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
    } else {
      ctx.locals.content = await publishedContent();
      publicContentPage = true;
    }
    // Photos named after their spot in Drive promotion/ (hero, about-portrait, behind-N, …).
    if (
      /^\/(en\/)?((about|demo)\/?)?$/.test(path) ||
      /^\/admin\/preview(\/(about|demo))?\/?$/.test(path)
    )
      ctx.locals.content = await withDriveSlots(ctx.locals.content);
  }
  const response = await next();
  if (localEnabled()) response.headers.set('X-Melody-Development', 'local');
  const privatePage =
    /^\/(admin|client)(\/|$)/.test(path) ||
    /^\/api\/(admin|client|internal)\//.test(path) ||
    !!ctx.locals.preview;
  if (privatePage) {
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  // Published pages are the same for every visitor (no cookies are read), so the CDN may share
  // them briefly; a publish shows up within about a minute.
  if (
    publicContentPage &&
    ctx.request.method === 'GET' &&
    response.status === 200 &&
    !response.headers.has('Cache-Control')
  )
    response.headers.set(
      'Cache-Control',
      'public, max-age=0, s-maxage=30, stale-while-revalidate=60',
    );
  if (path === '/demo/' || path === '/demo')
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  let storage = '';
  try {
    storage = new URL(env('SUPABASE_URL')).origin;
  } catch {
    /* Local setup has no external image origin. */
  }
  response.headers.set(
    'Content-Security-Policy',
    `default-src 'self'; base-uri 'self'; connect-src 'self'${path.startsWith('/admin') ? ' https://www.googleapis.com' : ''}${import.meta.env.DEV ? ' ws: wss:' : ''}; font-src 'self' data:; form-action 'self'; frame-src 'self'; frame-ancestors ${embeddedPreview ? "'self'" : "'none'"}; img-src 'self' data: blob:${storage ? ` ${storage}` : ''}; media-src 'self'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; worker-src ${import.meta.env.DEV ? "'self' blob:" : "'none'"}`,
  );
  response.headers.set('X-Frame-Options', embeddedPreview ? 'SAMEORIGIN' : 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (
    ctx.locals.language === 'en' &&
    response.headers.get('content-type')?.includes('text/html') &&
    (!privatePage || ctx.locals.preview)
  ) {
    const headers = new Headers(response.headers);
    headers.delete('content-length');
    return new Response(localizeHtml(await response.text(), ctx.locals.content?.english), {
      status: response.status,
      headers,
    });
  }
  return response;
});
