import { z } from 'zod';
import { endpoint, json, body, sameOrigin, limit } from '../../../../lib/server/http';
import { requireAdmin } from '../../../../lib/server/auth';
import { store } from '../../../../lib/server/store';
import { forgetDriveConnection } from '../../../../lib/server/storage';
import {
  checkDrive,
  disconnectDrive,
  driveStatus,
} from '../../../../lib/server/storage/connection';

export const GET = endpoint(async (ctx) => {
  await requireAdmin(ctx);
  return json(await driveStatus((await store()).rpc, ctx.url.origin));
});

const action = z.discriminatedUnion('action', [
  z.object({ action: z.literal('check') }),
  z.object({ action: z.literal('disconnect') }),
  z.object({ action: z.literal('write'), enabled: z.boolean() }),
]);
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  await requireAdmin(ctx);
  await limit(ctx, 'drive-storage', 20, 60);
  const input = action.parse(await body(ctx, 2000));
  const { rpc } = await store();
  if (input.action === 'check') await checkDrive(rpc);
  if (input.action === 'disconnect') await disconnectDrive(rpc);
  if (input.action === 'write') {
    await rpc('melody_storage', { p_action: 'set_write', p_data: { enabled: input.enabled } });
    forgetDriveConnection();
  }
  return json(await driveStatus(rpc, ctx.url.origin));
});
