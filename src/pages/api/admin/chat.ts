import { z } from 'zod';
import { requireAdmin } from '../../../lib/server/auth';
import { endpoint, body, json, limit, sameOrigin } from '../../../lib/server/http';
import { chat, chatMessage } from '../../../lib/server/chat';

// GET → thread list (?archived=1 for archived), ?id= → one thread (marks it read), ?unread=1 → count.
export const GET = endpoint(async (ctx) => {
  await requireAdmin(ctx);
  const params = ctx.url.searchParams;
  if (params.get('unread') === '1') return json({ unread: await chat<number>('admin_unread') });
  const id = params.get('id');
  if (id) return json(await chat('admin_thread', { id: z.uuid().parse(id) }));
  return json({ threads: await chat('admin_list', { archived: params.get('archived') === '1' }) });
});

const command = z.discriminatedUnion('action', [
  z.object({ action: z.literal('send'), id: z.uuid(), body: chatMessage }),
  z.object({ action: z.literal('archive'), id: z.uuid(), archived: z.boolean() }),
  z.object({ action: z.literal('delete'), id: z.uuid() }),
]);

export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  await requireAdmin(ctx);
  await limit(ctx, 'admin-chat', 120, 60);
  const input = command.parse(await body(ctx, 8000));
  if (input.action === 'send')
    return json(await chat('admin_send', { id: input.id, body: input.body }));
  if (input.action === 'archive')
    return json(await chat('admin_archive', { id: input.id, archived: input.archived }));
  return json(await chat('admin_delete', { id: input.id }));
});
