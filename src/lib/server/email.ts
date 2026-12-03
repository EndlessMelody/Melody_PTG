import nodemailer from 'nodemailer';
import { env, localEnabled } from './config';
import { store } from './store';
export const emailConfigured = () =>
  !!(
    env('MELODY_SMTP_HOST') &&
    env('MELODY_SMTP_USER') &&
    env('MELODY_SMTP_PASSWORD') &&
    env('MELODY_EMAIL_FROM') &&
    /^https:\/\//.test(env('MELODY_PORTAL_ORIGIN'))
  );
type EmailJob = { id: string; email: string; title: string; booking_id: string; category: string };
let running: Promise<void> | undefined;
export async function drainEmails() {
  // Local verification never contacts real recipients. The real SMTP transport is configuration gated.
  if (localEnabled() || !emailConfigured()) return;
  if (running) return running;
  running = (async () => {
    const db = await store();
    const jobs = await db.rpc<EmailJob[]>('melody_email', { p_action: 'claim' });
    const transport = nodemailer.createTransport({
      host: env('MELODY_SMTP_HOST'),
      port: Number(env('MELODY_SMTP_PORT') || 465),
      secure: (env('MELODY_SMTP_PORT') || '465') === '465',
      requireTLS: true,
      auth: { user: env('MELODY_SMTP_USER'), pass: env('MELODY_SMTP_PASSWORD') },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 8000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    try {
      await Promise.all(
        jobs.map(async (job) => {
          let status = 'accepted',
            error = '';
          try {
            const tab = (
              {
                proofs: 'delivery',
                delivery: 'delivery',
                selection: 'photos',
                messages: 'messages',
                schedule: 'overview',
                agreement: /chi phí|khoản.*bổ sung/.test(job.title) ? 'payments' : 'prepare',
              } as Record<string, string>
            )[job.category];
            const url = new URL('/client/', env('MELODY_PORTAL_ORIGIN'));
            url.searchParams.set('booking', job.booking_id);
            url.searchParams.set('tab', tab || 'overview');
            const sent = await transport.sendMail({
              from: env('MELODY_EMAIL_FROM'),
              to: job.email,
              subject: 'Melody · Cập nhật buổi chụp',
              messageId: `<${job.id}@${url.hostname}>`,
              text: `${job.title}\n\nXem cập nhật: ${url}\n\nBạn có thể đổi lựa chọn nhận email trong Hồ sơ của tôi trên portal.`,
            });
            if (!sent.accepted?.length) {
              status = 'error';
              error = 'Máy chủ email từ chối người nhận.';
            }
          } catch (e) {
            const smtp = e as { responseCode?: number; code?: string; command?: string };
            // An ambiguous SMTP disconnect must be reviewed instead of blindly sending a duplicate.
            status =
              smtp.responseCode || ['EAUTH', 'EDNS', 'ECONNECTION'].includes(smtp.code || '')
                ? 'error'
                : 'unknown';
            error =
              status === 'error'
                ? 'Máy chủ email chưa chấp nhận lần gửi. Hệ thống sẽ thử lại.'
                : 'Chưa rõ máy chủ đã nhận email hay chưa. Kiểm tra trước khi gửi lại.';
          }
          await db.rpc('melody_email', {
            p_action: 'finish',
            p_data: { id: job.id, status, error },
          });
        }),
      );
    } finally {
      transport.close();
    }
  })().finally(() => {
    running = undefined;
  });
  return running;
}
