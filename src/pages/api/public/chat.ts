import { AppError } from '../../../lib/server/config';
import { endpoint, body, json, limit, sameOrigin } from '../../../lib/server/http';
import { chat, ensureGuestKey, guestKey, guestSendSchema } from '../../../lib/server/chat';

// GET ?peek=1 → { started, unread } for the bubble badge; otherwise the messages after ?after=.
export const GET = endpoint(async (ctx) => {
  const key = guestKey(ctx);
  const peek = ctx.url.searchParams.get('peek') === '1';
  if (!key) return json({ started: false, unread: false, messages: [] });
  await limit(ctx, 'chat-read', 240, 600);
  if (peek) return json(await chat('guest_unread', { token_hash: key }));
  const after = Math.max(
    0,
    Math.min(Number.MAX_SAFE_INTEGER, Number(ctx.url.searchParams.get('after')) || 0),
  );
  return json(await chat('guest_state', { token_hash: key, after }));
});

export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  const input = guestSendSchema.parse(await body(ctx, 8000));
  if (input.website) return json({ ok: true });
  await limit(ctx, 'chat-send', 30, 600);
  const existing = guestKey(ctx);
  if (!existing) {
    if (!input.name) throw new AppError(400, 'INVALID_INPUT', 'Hãy cho Melody biết tên của bạn.');
    await limit(ctx, 'chat-start', 5, 3600);
  }
  const key = existing || ensureGuestKey(ctx);
  try {
    return json(
      await chat('guest_send', {
        token_hash: key,
        body: input.body,
        name: input.name,
        contact: input.contact || '',
        page: input.page || '',
      }),
    );
  } catch (error) {
    if (error instanceof AppError && error.code === 'POST_LIMIT')
      throw new AppError(
        409,
        'CHAT_FULL',
        'Cuộc trò chuyện đã quá dài. Hãy gửi yêu cầu chụp để Melody liên hệ lại nhé.',
      );
    throw error;
  }
});
