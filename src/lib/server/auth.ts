import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import type { APIContext } from 'astro';
import { AppError, env, localEnabled } from './config';
import { store } from './store';
import { accountIdentity, accountOwns } from './account';
const scrypt = promisify(scryptCallback);
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const newAccessCode = () => randomBytes(12).toString('base64url');
export async function hashAccess(value: string) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${((await scrypt(value, salt, 32)) as Buffer).toString('hex')}`;
}
export async function verifyAccess(value: string, hash: string) {
  const [salt, key] = hash.split(':');
  if (!salt || !key || !/^[a-f0-9]{64}$/.test(key)) return false;
  return timingSafeEqual((await scrypt(value, salt, 32)) as Buffer, Buffer.from(key, 'hex'));
}
export function authClient(ctx: Pick<APIContext, 'cookies' | 'request'>) {
  return createServerClient(env('SUPABASE_URL'), env('SUPABASE_PUBLISHABLE_KEY'), {
    cookies: {
      getAll: () =>
        parseCookieHeader(ctx.request.headers.get('cookie') || '').map((c) => ({
          name: c.name,
          value: c.value || '',
        })),
      setAll: (items) =>
        items.forEach(({ name, value, options }) =>
          ctx.cookies.set(name, value, {
            ...options,
            path: '/',
            httpOnly: true,
            secure: import.meta.env.PROD,
            sameSite: 'lax',
          }),
        ),
    },
  });
}
const localAdmins = new Map<string, number>();
export async function adminIdentity(ctx: Pick<APIContext, 'cookies' | 'request'>) {
  if (localEnabled()) {
    const token = ctx.cookies.get('melody_dev_admin')?.value;
    return token && (localAdmins.get(digest(token)) || 0) > Date.now() ? 'admin:local' : null;
  }
  if (!env('SUPABASE_URL') || !env('SUPABASE_PUBLISHABLE_KEY') || !env('MELODY_ADMIN_EMAIL'))
    return null;
  const { data, error } = await authClient(ctx).auth.getUser();
  return !error && data.user?.email?.toLowerCase() === env('MELODY_ADMIN_EMAIL').toLowerCase()
    ? `admin:${data.user.id}`
    : null;
}
export async function requireAdmin(ctx: Pick<APIContext, 'cookies' | 'request'>) {
  const actor = await adminIdentity(ctx);
  if (!actor) throw new AppError(401, 'UNAUTHORIZED');
  return actor;
}
export function localAdminLogin(ctx: Pick<APIContext, 'cookies'>, email: string, password: string) {
  if (
    !localEnabled() ||
    !env('MELODY_DEV_PASSWORD') ||
    email.toLowerCase() !== env('MELODY_ADMIN_EMAIL').toLowerCase() ||
    digest(password) !== digest(env('MELODY_DEV_PASSWORD'))
  )
    throw new AppError(401, 'LOGIN_FAILED');
  const token = randomBytes(32).toString('base64url');
  localAdmins.set(digest(token), Date.now() + 8 * 3600000);
  ctx.cookies.set('melody_dev_admin', token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: 8 * 3600,
  });
}
export function localAdminLogout(ctx: Pick<APIContext, 'cookies'>) {
  const token = ctx.cookies.get('melody_dev_admin')?.value;
  if (token) localAdmins.delete(digest(token));
  ctx.cookies.delete('melody_dev_admin', { path: '/' });
}
export async function clientIdentity(ctx: Pick<APIContext, 'cookies'> & { url?: URL }) {
  const requested = ctx.url?.searchParams.get('booking');
  const selected = requested || ctx.cookies.get('melody_booking')?.value;
  if (selected && /^[a-f0-9-]{36}$/i.test(selected)) {
    const account = await accountIdentity(ctx);
    if (account && (await accountOwns(account.id, selected))) return selected;
  }
  const token = ctx.cookies.get('melody_client')?.value;
  if (!token || token.length > 100) return null;
  const db = await store();
  const s = await db.session(digest(token));
  if (!s || new Date(s.expires_at).getTime() <= Date.now()) return null;
  const booking = await db.credentialById(s.booking_id);
  return booking &&
    booking.access_version === s.access_version &&
    (!requested || requested === s.booking_id)
    ? s.booking_id
    : null;
}
export async function requireClient(ctx: Pick<APIContext, 'cookies'> & { url?: URL }) {
  const id = await clientIdentity(ctx);
  if (!id) throw new AppError(401, 'UNAUTHORIZED');
  return id;
}
export async function loginClient(ctx: Pick<APIContext, 'cookies'>, code: string, access: string) {
  const db = await store();
  const b = await db.credential(code.toUpperCase());
  // A dummy scrypt keeps unknown booking codes on the same expensive verification path.
  const valid = await verifyAccess(
    access,
    b?.access_hash ||
      '00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000',
  );
  if (!b || !valid) throw new AppError(401, 'LOGIN_FAILED');
  const token = randomBytes(32).toString('base64url');
  await db.saveSession(digest(token), {
    booking_id: b.id,
    access_version: b.access_version,
    expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
  });
  ctx.cookies.set('melody_client', token, {
    path: '/',
    httpOnly: true,
    secure: import.meta.env.PROD,
    sameSite: 'lax',
    maxAge: 7 * 86400,
  });
  ctx.cookies.set('melody_booking', b.id, {
    path: '/',
    httpOnly: true,
    secure: import.meta.env.PROD,
    sameSite: 'lax',
    maxAge: 7 * 86400,
  });
}
