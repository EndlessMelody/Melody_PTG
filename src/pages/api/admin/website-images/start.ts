import { z } from 'zod';
import { endpoint, json, body, sameOrigin, limit } from '../../../../lib/server/http';
import { requireAdmin } from '../../../../lib/server/auth';
import { startWebsiteUpload } from '../../../../lib/server/storage/website-slots';
import { studioDrive, target, focus } from './_drive';

const input = z.object({
  target,
  filename: z.string().trim().min(1).max(255),
  size: z.number().int().positive(),
  contentType: z.string().max(40),
  focus: focus.optional(),
});
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  await requireAdmin(ctx);
  await limit(ctx, 'website-image-start', 120, 60);
  const data = input.parse(await body(ctx, 4000));
  return json(await startWebsiteUpload(await studioDrive(), { ...data, origin: ctx.url.origin }));
});
