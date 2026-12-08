import type { APIContext } from 'astro';
import { z } from 'zod';
import {
  commandSchemas,
  contentSchema,
  clientActions,
  globalActions,
  type Action,
} from '../portal/validation';
import type { AdminOverview } from '../portal/types';
import { endpoint, body, json, limit, sameOrigin } from './http';
import { requireAdmin, clientIdentity, newAccessCode, hashAccess } from './auth';
import { fillPhotoMeta } from './photo-variants';
import { AppError } from './config';
import { store } from './store';
import { publishedContent, normalizeContent, forgetPublishedContent } from './content';
import { makeQuote } from '../portal/defaults';
import { randomBytes } from 'node:crypto';
import { pruneGearLinks } from '../promotion';
import type { PromotionContent } from '../portal/types';
import { driveSnapshot, validateDriveReferences } from './drive';
import { preflightContent } from './preflight';
import { clientActor, accountIdentity } from './account';
import { digest } from './auth';
import { publicPhotos, currentDrivePhotos } from './public-photos';
import { fillExposure, type DriveImageMetadata } from '../exposure';
import { contentPhotoUrls } from '../photo-size';

/** Capture settings for the saved content: kept for photos still used, filled from Drive. */
async function savedExposure(content: PromotionContent) {
  const urls = contentPhotoUrls(content);
  let drive: (id: string) => DriveImageMetadata | undefined = () => undefined;
  if (urls.some((u) => u.includes('/drive/media/')))
    try {
      const snapshot = await driveSnapshot();
      const byId = new Map(snapshot.sample.map((f) => [f.id, f.imageMediaMetadata]));
      drive = (id) => byId.get(id);
    } catch {
      // Drive not configured or unreachable: Drive photos simply show no settings.
    }
  return fillExposure(urls, content.photoExposure, drive);
}
import { drainEmails } from './email';
const envelope = z.object({
  action: z.string(),
  bookingId: z.uuid().optional(),
  data: z.unknown(),
});
export const commandEndpoint = (admin: boolean) =>
  endpoint(async (ctx: APIContext) => {
    sameOrigin(ctx);
    let actor = admin ? await requireAdmin(ctx) : 'client';
    if (
      !admin &&
      !(await accountIdentity(ctx)) &&
      !(await clientIdentity({ cookies: ctx.cookies }))
    )
      throw new AppError(401, 'UNAUTHORIZED');
    await limit(ctx, `${admin ? 'admin' : 'client'}-mutation`, 180, 60);
    const input = envelope.parse(await body(ctx, 3000000));
    const bookingUrl = new URL(ctx.url);
    if (input.bookingId) bookingUrl.searchParams.set('booking', input.bookingId);
    const clientId = admin
      ? undefined
      : await clientIdentity({ cookies: ctx.cookies, url: bookingUrl });
    if (!admin && !clientId) {
      if ((await clientIdentity(ctx)) || (await accountIdentity(ctx)))
        throw new AppError(403, 'FORBIDDEN');
      throw new AppError(401, 'UNAUTHORIZED');
    }
    if (!Object.hasOwn(commandSchemas, input.action)) throw new AppError(400, 'UNKNOWN_ACTION');
    const action = input.action as Action;
    if (
      !admin &&
      (!clientActions.includes(action) || (input.bookingId && input.bookingId !== clientId))
    )
      throw new AppError(403, 'FORBIDDEN');
    if (action === 'photo_add' || action === 'attachment_add') throw new AppError(403, 'FORBIDDEN'); // Only server-validated uploads can register storage objects.
    const bookingId = admin ? input.bookingId : clientId;
    if (!admin && bookingId) actor = await clientActor(ctx, bookingId);
    if (!bookingId && !globalActions.includes(action)) throw new AppError(400, 'INVALID_INPUT');
    let data = commandSchemas[action].parse(input.data) as Record<string, unknown>;
    let access: string | undefined;
    let invitation: string | undefined;
    if (action === 'owner_transfer') {
      access = newAccessCode();
      data = { ...data, _access_hash: await hashAccess(access) };
    }
    if (action === 'companion_create') {
      invitation = randomBytes(32).toString('base64url');
      data = { ...data, _token_hash: digest(invitation) };
    }
    if (action === 'brief_save') {
      const content = await publishedContent(true);
      const requested = data.items as { key: string }[];
      const drive = requested.some((p) => p.key.startsWith('drive:'))
        ? await currentDrivePhotos(content)
        : [];
      data = {
        ...data,
        _library: [...publicPhotos(content), ...drive].filter((p) =>
          requested.some((r) => r.key === p.key),
        ),
      };
    }
    if (action === 'campaign_publish') {
      const db = await store();
      const current = await db.rpc<AdminOverview>('melody_read', {
        p_scope: 'overview',
        p_admin: true,
      });
      const campaign = current.studio?.campaigns.find((c) => c.id === data.id);
      if (!campaign) throw new AppError(404, 'NOT_FOUND');
      const content = await publishedContent(true),
        cfg = campaign.draft;
      for (const mode of cfg.modes)
        for (const people of [1, 2])
          if (!cfg.people || cfg.people === people) {
            const item = content.catalog[mode][people === 2 ? 1 : 0];
            const discount =
              cfg.discountKind === 'percent'
                ? Math.round((item.amount * cfg.discount) / 100)
                : cfg.discount;
            if (
              discount >= item.amount ||
              item.solo + cfg.bonusSolo > 2000 ||
              item.couple + cfg.bonusCouple > 2000
            )
              throw new AppError(
                409,
                'INVALID_INPUT',
                'Ưu đãi phải giữ giá gói còn ít nhất 1 VNĐ và tối đa 2000 ảnh mỗi loại.',
              );
          }
    }
    if (action === 'booking_create') {
      const d = commandSchemas.booking_create.parse(data);
      if (
        (d.mode === 'fes' && d.depositPercent !== 50) ||
        (d.mode !== 'fes' && d.depositPercent === 50)
      )
        throw new AppError(400, 'INVALID_INPUT', 'Mức cọc: FES 50%; Studio/Outdoor 25% hoặc 60%.');
      const content = await publishedContent(true);
      const quote = makeQuote(content, d.mode, d.people);
      quote.deposit = Math.round((quote.amount * d.depositPercent) / 100);
      access = newAccessCode();
      data = {
        ...data,
        quote,
        access_hash: await hashAccess(access),
        code: `MEL-${randomBytes(5).toString('hex').toUpperCase()}`,
      };
    }
    if (action === 'access_rotate') {
      access = newAccessCode();
      data = { access_hash: await hashAccess(access) };
    }
    if (action === 'content_save') {
      const content = pruneGearLinks(data.content as PromotionContent);
      data = {
        ...data,
        content: {
          ...content,
          photoMeta: await fillPhotoMeta(content),
          photoExposure: await savedExposure(content),
        },
      };
    }
    if (action === 'content_publish') {
      const current = await (
        await store()
      ).rpc<AdminOverview>('melody_read', { p_scope: 'overview', p_admin: true });
      if (current.draft_revision !== data.expected_version)
        throw new AppError(
          409,
          'VERSION_CONFLICT',
          'Bản nháp đã thay đổi ở nơi khác. Hãy tải bản mới để đối chiếu.',
        );
      data = { ...data, content: normalizeContent(contentSchema.parse(current.draft)) };
      const issues = await preflightContent(current.draft);
      if (issues.some((issue) => issue.severity === 'error'))
        throw new AppError(
          409,
          'PREFLIGHT_FAILED',
          issues
            .filter((issue) => issue.severity === 'error')
            .map((issue) => issue.message)
            .join('; '),
        );
      await validateDriveReferences(data.content as PromotionContent);
    }
    const result = await (
      await store()
    ).rpc<Record<string, unknown>>('melody_command', {
      p_action: action,
      p_data: data,
      p_actor: actor,
      p_booking_id: bookingId || null,
    });
    if (/^(content|campaign)_/.test(action)) forgetPublishedContent();
    await drainEmails().catch(() => {});
    return json({
      ...result,
      ok: true,
      ...(access ? { access } : {}),
      ...(invitation ? { invitation } : {}),
    });
  });
