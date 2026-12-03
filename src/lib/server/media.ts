import type { APIContext } from 'astro';
import { z } from 'zod';
import { requireAdmin, requireClient } from './auth';
import { store } from './store';
import { AppError } from './config';
import { endpoint } from './http';
export const mediaEndpoint = (scope: 'public' | 'admin' | 'client') =>
  endpoint(async (ctx: APIContext) => {
    const db = await store();
    let path: string;
    if (scope === 'public') {
      if (!/^[a-f0-9-]{36}\.webp$/.test(ctx.params.id || '')) throw new AppError(404, 'NOT_FOUND');
      path = `public/${ctx.params.id}`;
    } else {
      const bookingId =
        scope === 'admin'
          ? (await requireAdmin(ctx), z.uuid().parse(ctx.url.searchParams.get('booking')))
          : await requireClient(ctx);
      const id = z.uuid().parse(ctx.params.id);
      const photoPath =
        ctx.url.searchParams.get('proof') === '1'
          ? await db.rpc<string | null>('melody_proof_path', {
              p_id: id,
              p_booking_id: bookingId,
              p_admin: scope === 'admin',
            })
          : await db.photoPath(id, bookingId, scope === 'admin');
      if (!photoPath) throw new AppError(404, 'NOT_FOUND');
      path = photoPath;
    }
    const asset = await db.media(path);
    const headers = {
      'Cache-Control':
        // Public names are random UUIDs that never change content, so the CDN may keep them:
        // Drive-backed photos are then fetched from Drive once per region, not per visitor.
        scope === 'public'
          ? 'public, max-age=86400, s-maxage=31536000, immutable'
          : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    };
    if ('url' in asset)
      return new Response(null, { status: 302, headers: { ...headers, Location: asset.url! } });
    return new Response(new Uint8Array(asset.bytes!), {
      headers: { ...headers, 'Content-Type': 'image/webp' },
    });
  });
