import { z } from 'zod';
import { endpoint, json, body, sameOrigin, limit } from '../../../../lib/server/http';
import { requireAdmin } from '../../../../lib/server/auth';
import { finishWebsiteUpload } from '../../../../lib/server/storage/website-slots';
import { studioDrive, target, fileId } from './_drive';

const input = z.object({ target, token: z.uuid(), fileId });
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  await requireAdmin(ctx);
  await limit(ctx, 'website-image-finish', 120, 60);
  return json(await finishWebsiteUpload(await studioDrive(), input.parse(await body(ctx, 2000))));
});
