import { z } from 'zod';
import { endpoint, json, body, sameOrigin, limit } from '../../../../lib/server/http';
import { requireAdmin } from '../../../../lib/server/auth';
import { store } from '../../../../lib/server/store';
import { finishOriginal } from '../../../../lib/server/storage/originals';

const input = z.object({
  bookingId: z.uuid(),
  uploadId: z.uuid(),
  fileId: z.string().regex(/^[\w-]{10,200}$/),
});
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  const actor = await requireAdmin(ctx);
  await limit(ctx, 'original-finish', 240, 60);
  const data = input.parse(await body(ctx, 2000));
  return json(await finishOriginal((await store()).rpc, { ...data, actor }));
});
