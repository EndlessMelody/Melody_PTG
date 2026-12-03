import type { APIContext } from 'astro';
import { ZodError } from 'zod';
import { AppError, errorMessages } from './config';
import { digest } from './auth';
import { store } from './store';
import { translate } from '../i18n-english';
export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
export function sameOrigin(ctx: APIContext) {
  if (ctx.request.headers.get('origin') !== ctx.url.origin) throw new AppError(403, 'FORBIDDEN');
  if (ctx.request.headers.get('sec-fetch-site') === 'cross-site')
    throw new AppError(403, 'FORBIDDEN');
}
export async function body(ctx: APIContext, max = 250000) {
  if (!ctx.request.headers.get('content-type')?.startsWith('application/json'))
    throw new AppError(415, 'JSON_REQUIRED', 'Định dạng yêu cầu không hợp lệ.');
  if (Number(ctx.request.headers.get('content-length') || 0) > max)
    throw new AppError(413, 'TOO_LARGE', 'Nội dung quá lớn.');
  const reader = ctx.request.body?.getReader();
  if (!reader) throw new AppError(400, 'INVALID_INPUT');
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await reader.cancel();
      throw new AppError(413, 'TOO_LARGE', 'Nội dung quá lớn.');
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new AppError(400, 'INVALID_INPUT', 'Nội dung yêu cầu không hợp lệ.');
  }
}
export async function limit(ctx: APIContext, scope: string, max: number, seconds: number) {
  let ip: string;
  try {
    ip = ctx.clientAddress;
  } catch {
    ip = 'local';
  }
  const key = digest(`${scope}:${ip}`);
  const ok = await (
    await store()
  ).rpc<boolean>('melody_rate_limit', { p_key: key, p_limit: max, p_seconds: seconds });
  if (!ok) throw new AppError(429, 'RATE_LIMIT');
}
export function endpoint(fn: (ctx: APIContext) => Promise<Response>) {
  return async (ctx: APIContext) => {
    const failure = (error: string, code: string, status: number) => {
      if (
        ctx.url.pathname.startsWith('/api/public/') &&
        ctx.request.headers.get('accept-language')?.startsWith('en')
      ) {
        const english = translate(error, 'en');
        error =
          english === error && /[à-ỹÀ-ỸđĐ]/.test(error)
            ? 'We could not process your request. Please check your details or contact Melody directly.'
            : english;
      }
      return json({ error, code }, status);
    };
    try {
      return await fn(ctx);
    } catch (e) {
      if (e instanceof ZodError)
        return failure(
          e.issues[0]?.code === 'custom'
            ? e.issues[0].message
            : 'Vui lòng kiểm tra các trường bắt buộc, số tiền và liên kết.',
          'INVALID_INPUT',
          400,
        );
      if (e instanceof AppError)
        return failure(errorMessages[e.code] || e.message, e.code, e.status);
      console.error('Melody request failed:', e instanceof Error ? e.name : 'unknown');
      return failure('Chưa thể xử lý yêu cầu. Vui lòng thử lại.', 'SERVER_ERROR', 500);
    }
  };
}
