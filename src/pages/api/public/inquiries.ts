import { endpoint, body, json, limit, sameOrigin } from '../../../lib/server/http';
import { inquirySchema } from '../../../lib/portal/validation';
import { store } from '../../../lib/server/store';
import { publishedContent } from '../../../lib/server/content';
import { resolveMoodboard, currentDrivePhotos } from '../../../lib/server/public-photos';
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  const input = inquirySchema.parse(await body(ctx, 32000));
  if (input.website) return json({ ok: true });
  await limit(ctx, 'inquiry', 5, 3600);
  const { website: _, ...data } = input;
  const content = await publishedContent(true);
  const resolved = {
    ...data,
    moodboard: resolveMoodboard(
      content,
      data.moodboard,
      data.moodboard.items.some((p) => p.key.startsWith('drive:'))
        ? await currentDrivePhotos(content)
        : [],
    ),
  };
  await (
    await store()
  ).rpc('melody_command', { p_action: 'request_create', p_data: resolved, p_actor: 'public' });
  return json({ ok: true });
});
