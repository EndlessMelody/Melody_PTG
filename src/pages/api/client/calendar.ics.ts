import { endpoint } from '../../../lib/server/http';
import { requireClient } from '../../../lib/server/auth';
import { store } from '../../../lib/server/store';
import { AppError } from '../../../lib/server/config';
import type { BookingDetail } from '../../../lib/portal/types';
import { bookingCalendar } from '../../../lib/portal/calendar';
export const GET = endpoint(async (ctx) => {
  const id = await requireClient(ctx);
  const { booking: b } = await (
    await store()
  ).rpc<BookingDetail>('melody_read', { p_scope: 'booking', p_booking_id: id, p_admin: false });
  if (
    !b.starts_at ||
    !b.ends_at ||
    ['discussion', 'awaiting_deposit', 'cancelled'].includes(b.status)
  )
    throw new AppError(409, 'DATES_REQUIRED');
  return new Response(bookingCalendar(b), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="melody-session.ics"',
      'Cache-Control': 'private, no-store',
    },
  });
});
