import { z } from 'zod';
import { endpoint, json, body, sameOrigin, limit } from '../../../../lib/server/http';
import { requireAdmin } from '../../../../lib/server/auth';
import { setSlotFocus } from '../../../../lib/server/storage/website-slots';
import { studioDrive, slotName, focus } from './_drive';

const input = z.object({ slot: slotName, focus });
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  await requireAdmin(ctx);
  await limit(ctx, 'website-image-focus', 120, 60);
  const data = input.parse(await body(ctx, 1000));
  return json(await setSlotFocus(await studioDrive(), data.slot, data.focus));
});
