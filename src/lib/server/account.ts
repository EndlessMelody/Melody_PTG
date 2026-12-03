import { randomBytes, randomInt } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { APIContext } from 'astro';
import type { ClientAccount } from '../portal/client-upgrade';
import { AppError, env, localEnabled } from './config';
import { digest } from './auth';
import { store } from './store';

type Context = Pick<APIContext, 'cookies'>;
const localCodes = new Map<string, { code: string; expires: number; attempts: number }>();
export const emailLoginEnabled = () =>
  localEnabled() || env('MELODY_EMAIL_LOGIN_ENABLED') === 'true';
export async function accountIdentity(ctx: Context): Promise<ClientAccount | null> {
  const token = ctx.cookies.get('melody_account')?.value;
  if (!token || token.length > 100) return null;
  const account = await (
    await store()
  ).rpc<ClientAccount | null>('melody_account', {
    p_action: 'session',
    p_data: { hash: digest(token) },
  });
  return account?.id && account.email ? account : null;
}
export async function requireAccount(ctx: Context) {
  const account = await accountIdentity(ctx);
  if (!account) throw new AppError(401, 'UNAUTHORIZED');
  return account;
}
function provider() {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_PUBLISHABLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export async function requestEmailCode(email: string) {
  if (!emailLoginEnabled())
    throw new AppError(
      503,
      'EMAIL_NOT_READY',
      'Đăng nhập email chưa được bật. Bạn vẫn có thể dùng mã booking.',
    );
  if (localEnabled()) {
    const previous = localCodes.get(email);
    if (previous && previous.expires - 9 * 60000 > Date.now())
      throw new AppError(429, 'RATE_LIMIT');
    localCodes.set(email, {
      code: String(randomInt(100000, 1000000)),
      expires: Date.now() + 10 * 60000,
      attempts: 0,
    });
  } else {
    const { error } = await provider().auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });
    if (error)
      throw new AppError(
        error.status === 429 ? 429 : 503,
        error.status === 429 ? 'RATE_LIMIT' : 'EMAIL_ERROR',
        'Chưa gửi được mã email. Vui lòng thử lại hoặc dùng mã booking.',
      );
  }
}
export async function verifyEmailCode(ctx: Context, email: string, code: string) {
  if (!emailLoginEnabled()) throw new AppError(503, 'NOT_CONFIGURED');
  let id: string | null = null;
  if (localEnabled()) {
    const saved = localCodes.get(email);
    if (
      !saved ||
      saved.expires < Date.now() ||
      saved.attempts++ >= 5 ||
      digest(saved.code) !== digest(code)
    )
      throw new AppError(401, 'LOGIN_FAILED');
    localCodes.delete(email);
  } else {
    const { data, error } = await provider().auth.verifyOtp({ email, token: code, type: 'email' });
    if (error || !data.user?.email_confirmed_at || data.user.email?.toLowerCase() !== email)
      throw new AppError(401, 'LOGIN_FAILED');
    id = data.user.id;
  }
  const db = await store();
  const account = await db.rpc<ClientAccount>('melody_account', {
    p_action: 'upsert',
    p_account_id: id,
    p_data: { email },
  });
  const token = randomBytes(32).toString('base64url');
  // Application sessions are separate from the admin Supabase cookie namespace.
  const previous = ctx.cookies.get('melody_account')?.value;
  if (previous)
    await db.rpc('melody_account', {
      p_action: 'session_delete',
      p_data: { hash: digest(previous) },
    });
  await db.rpc('melody_account', {
    p_action: 'session_create',
    p_account_id: account.id,
    p_data: { hash: digest(token) },
  });
  ctx.cookies.set('melody_account', token, {
    path: '/',
    httpOnly: true,
    secure: import.meta.env.PROD,
    sameSite: 'lax',
    maxAge: 7 * 86400,
  });
  return account;
}
export const localEmailInbox = () =>
  localEnabled()
    ? [...localCodes].map(([email, value]) => ({ email, code: value.code, expires: value.expires }))
    : [];
export async function accountOwns(accountId: string, bookingId: string) {
  return (await store()).rpc<boolean>('melody_account', {
    p_action: 'owns',
    p_account_id: accountId,
    p_data: { booking_id: bookingId },
  });
}
export async function clientActor(ctx: Context, bookingId: string) {
  const account = await accountIdentity(ctx);
  return account && (await accountOwns(account.id, bookingId)) ? `client:${account.id}` : 'client';
}
