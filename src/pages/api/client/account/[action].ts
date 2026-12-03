import { z } from 'zod';
import { endpoint, body, json, limit, sameOrigin } from '../../../../lib/server/http';
import {
  requestEmailCode,
  verifyEmailCode,
  requireAccount,
  accountOwns,
} from '../../../../lib/server/account';
import { verifyAccess } from '../../../../lib/server/auth';
import { store } from '../../../../lib/server/store';
import { AppError } from '../../../../lib/server/config';
import { preferencesSchema, emailCategories } from '../../../../lib/portal/client-upgrade';

export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  const action = ctx.params.action;
  await limit(ctx, `account-${action}`, action === 'request' ? 6 : 20, 900);
  const input = await body(ctx, 16000);
  if (action === 'request' || action === 'verify') {
    const data = z
      .object({
        email: z
          .email()
          .trim()
          .max(254)
          .transform((v) => v.toLowerCase()),
        code: z
          .string()
          .regex(/^\d{6,10}$/)
          .optional(),
      })
      .parse(input);
    if (action === 'request') await requestEmailCode(data.email);
    else {
      if (!data.code) throw new AppError(400, 'INVALID_INPUT');
      await verifyEmailCode(ctx, data.email, data.code);
    }
    return json({ ok: true });
  }
  const account = await requireAccount(ctx),
    db = await store();
  if (action === 'claim') {
    const data = z
      .object({ code: z.string().trim().min(1).max(40), access: z.string().min(1).max(100) })
      .parse(input);
    const credential = await db.credential(data.code.toUpperCase());
    const valid = await verifyAccess(
      data.access,
      credential?.access_hash ||
        '00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000',
    );
    if (!credential || !valid) throw new AppError(401, 'LOGIN_FAILED');
    await db.rpc('melody_account', {
      p_action: 'claim',
      p_account_id: account.id,
      p_data: { booking_id: credential.id },
    });
    ctx.cookies.set('melody_booking', credential.id, {
      path: '/',
      httpOnly: true,
      secure: import.meta.env.PROD,
      sameSite: 'lax',
      maxAge: 7 * 86400,
    });
    return json({ ok: true, bookingId: credential.id });
  }
  if (action === 'select') {
    const data = z.object({ bookingId: z.uuid() }).parse(input);
    if (!(await accountOwns(account.id, data.bookingId))) throw new AppError(403, 'FORBIDDEN');
    ctx.cookies.set('melody_booking', data.bookingId, {
      path: '/',
      httpOnly: true,
      secure: import.meta.env.PROD,
      sameSite: 'lax',
      maxAge: 7 * 86400,
    });
    return json({ ok: true });
  }
  if (action === 'save') {
    const data = z
      .object({
        expected_version: z.number().int().nonnegative(),
        preferences: preferencesSchema,
        notifications: z.partialRecord(
          z.enum(Object.keys(emailCategories) as [string, ...string[]]),
          z.boolean(),
        ),
      })
      .parse(input);
    return json(
      await db.rpc('melody_account', { p_action: 'save', p_account_id: account.id, p_data: data }),
    );
  }
  throw new AppError(404, 'NOT_FOUND');
});
