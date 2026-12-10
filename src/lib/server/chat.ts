// Guest chat (the round bubble on the public site). A guest is identified only by a random,
// HttpOnly cookie; the database stores its digest. Studio reads and replies through melody_chat.
import type { APIContext } from 'astro';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { digest } from './auth';
import { store } from './store';

export const CHAT_COOKIE = 'melody_chat';
const COOKIE_DAYS = 180;

export type ChatMessage = {
  id: number;
  sender: 'guest' | 'admin';
  body: string;
  created_at: string;
};

export const chatMessage = z.string().trim().min(1, 'Hãy nhập tin nhắn.').max(2000);
export const guestSendSchema = z.object({
  body: chatMessage,
  name: z.string().trim().max(80).optional(),
  contact: z.string().trim().max(200).optional(),
  page: z.string().max(300).optional(),
  /** Honeypot: real visitors never see or fill it. */
  website: z.string().max(200).optional(),
});

function readToken(ctx: APIContext) {
  const token = ctx.cookies.get(CHAT_COOKIE)?.value || '';
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : '';
}

function writeToken(ctx: APIContext, token: string) {
  ctx.cookies.set(CHAT_COOKIE, token, {
    path: '/',
    httpOnly: true,
    secure: import.meta.env.PROD,
    sameSite: 'lax',
    maxAge: COOKIE_DAYS * 86400,
  });
}

/** Digest of the guest's cookie, or '' when the guest has never written. */
export function guestKey(ctx: APIContext) {
  const token = readToken(ctx);
  if (token) writeToken(ctx, token); // keep an active conversation alive for another 180 days
  return token ? digest(token) : '';
}

/** Digest of the guest's cookie, creating the cookie on the first message. */
export function ensureGuestKey(ctx: APIContext) {
  let token = readToken(ctx);
  if (!token) token = randomBytes(32).toString('base64url');
  writeToken(ctx, token);
  return digest(token);
}

export async function chat<T>(action: string, data: Record<string, unknown> = {}) {
  return (await store()).rpc<T>('melody_chat', { p_action: action, p_data: data });
}
