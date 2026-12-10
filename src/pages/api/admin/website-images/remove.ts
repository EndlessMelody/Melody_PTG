import { z } from 'zod';
import { endpoint, json, body, sameOrigin, limit } from '../../../../lib/server/http';
import { requireAdmin } from '../../../../lib/server/auth';
import { removeWebsiteImage } from '../../../../lib/server/storage/website-slots';
import { studioDrive, slotName, mode, fileId } from './_drive';

const input = z.union([z.object({ slot: slotName }), z.object({ sample: mode, fileId })]);
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  await requireAdmin(ctx);
  await limit(ctx, 'website-image-remove', 60, 60);
  return json(await removeWebsiteImage(await studioDrive(), input.parse(await body(ctx, 1000))));
});
