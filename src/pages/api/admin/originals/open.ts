import type { APIContext } from 'astro';
import { z } from 'zod';
import { requireAdmin } from '../../../../lib/server/auth';
import { AppError } from '../../../../lib/server/config';
import { store } from '../../../../lib/server/store';
import { originalFile } from '../../../../lib/server/storage/originals';

/** Opens the original in Google Drive; the owner is signed in to Google there. */
export async function GET(ctx: APIContext) {
  try {
    await requireAdmin(ctx);
    const q = ctx.url.searchParams;
    const input = z
      .object({ bookingId: z.uuid(), target: z.enum(['photo', 'proof']), targetId: z.uuid() })
      .parse({ bookingId: q.get('booking'), target: q.get('target'), targetId: q.get('id') });
    const file = await originalFile((await store()).rpc, input);
    return ctx.redirect(`https://drive.google.com/file/d/${file.file_id}/view`, 303);
  } catch (e) {
    const status = e instanceof AppError ? e.status : 400;
    return new Response(
      status === 401 ? 'Phiên đăng nhập đã hết hạn.' : 'Không tìm thấy bản gốc.',
      {
        status: status === 401 ? 401 : 404,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      },
    );
  }
}
