import { z } from 'zod';
import { endpoint } from '../../../../../lib/server/http';
import { digest } from '../../../../../lib/server/auth';
import { store } from '../../../../../lib/server/store';
import { AppError } from '../../../../../lib/server/config';
export const GET = endpoint(async (ctx) => {
  const token = ctx.cookies.get('melody_companion')?.value;
  if (!token || token.length > 100) throw new AppError(401, 'UNAUTHORIZED');
  const db = await store();
  const photo = await db.rpc<{ path: string }>('melody_companion', {
    p_hash: digest(token),
    p_action: 'media',
    p_photo_id: z.uuid().parse(ctx.params.id),
  });
  if (!photo) throw new AppError(404, 'NOT_FOUND');
  const asset = await db.media(photo.path),
    response = 'url' in asset ? await fetch(asset.url!) : null;
  if (response && !response.ok) throw new AppError(404, 'NOT_FOUND');
  return new Response(
    response ? response.body : new Uint8Array('bytes' in asset ? asset.bytes : []),
    {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      },
    },
  );
});
