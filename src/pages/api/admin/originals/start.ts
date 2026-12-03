import { z } from 'zod';
import { endpoint, json, body, sameOrigin, limit } from '../../../../lib/server/http';
import { requireAdmin } from '../../../../lib/server/auth';
import { store } from '../../../../lib/server/store';
import {
  MAX_ORIGINAL,
  originalTypes,
  startOriginal,
} from '../../../../lib/server/storage/originals';

const input = z.object({
  bookingId: z.uuid(),
  target: z.enum(['photo', 'proof']),
  targetId: z.uuid(),
  filename: z.string().trim().min(1).max(255),
  size: z.number().int().positive().max(MAX_ORIGINAL),
  contentType: z.enum(Object.keys(originalTypes) as [string, ...string[]]),
});
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  await requireAdmin(ctx);
  await limit(ctx, 'original-start', 240, 60);
  const data = input.parse(await body(ctx, 4000));
  return json(await startOriginal((await store()).rpc, { ...data, origin: ctx.url.origin }));
});
