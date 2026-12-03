import type { AdminOverview, BookingStatus, InboxItem } from './types';

export type StudioBooking = AdminOverview['bookings'][number];
export type StudioInbox = { total: number; counts: Record<string, number>; items: InboxItem[] };
export type StudioTask = {
  id: string;
  bookingId?: string;
  name: string;
  code?: string;
  title: string;
  action: string;
  href: string;
  due: string | null;
  rank: number;
  overdue: boolean;
  kind: string;
};
export const bookingLink = (id: string, tab = 'overview') =>
  `/admin/?view=bookings&booking=${encodeURIComponent(id)}&tab=${tab}`;
export const studioDay = (time: number) => new Date(time + 7 * 3600000).toISOString().slice(0, 10);
const timestamp = (value?: string | null) =>
  value && Number.isFinite(Date.parse(value)) ? Date.parse(value) : null;
export function isOverdue(booking: StudioBooking, now: number) {
  const due =
    booking.status === 'retouching'
      ? booking.retouch_due
      : booking.status === 'selecting' && !booking.selection_locked
        ? booking.selection_due
        : null;
  const time = timestamp(due);
  return time !== null && time < now;
}
export function bookingMatchesQueue(booking: StudioBooking, queue: string, now: number) {
  if (queue === 'overdue') return isOverdue(booking, now);
  if (queue === 'today')
    return (
      booking.status === 'confirmed' &&
      !!booking.starts_at &&
      studioDay(Date.parse(booking.starts_at)) === studioDay(now)
    );
  if (queue === 'retouch-week') {
    const due = timestamp(booking.retouch_due);
    return (
      booking.status === 'retouching' && due !== null && due >= now && due <= now + 7 * 86400000
    );
  }
  return true;
}
export const queueLabels: Record<string, string> = {
  overdue: 'Việc quá hạn',
  today: 'Buổi chụp hôm nay',
  'retouch-week': 'Hạn hậu kỳ trong 7 ngày',
};
export function bookingNextAction(booking: Pick<StudioBooking, 'status' | 'selection_locked'>): {
  label: string;
  tab: string;
} {
  const actions: Record<BookingStatus, { label: string; tab: string }> = {
    discussion: { label: 'Chốt thông tin buổi chụp', tab: 'overview' },
    awaiting_deposit: { label: 'Kiểm tra cọc & thanh toán', tab: 'payments' },
    confirmed: { label: 'Chuẩn bị buổi chụp', tab: 'prepare' },
    shot: { label: 'Chuẩn bị JPG cho khách', tab: 'photos' },
    selecting: booking.selection_locked
      ? { label: 'Mở bàn hậu kỳ', tab: 'retouch' }
      : { label: 'Theo dõi chọn ảnh', tab: 'photos' },
    retouching: { label: 'Mở bàn hậu kỳ', tab: 'retouch' },
    delivered: { label: 'Kiểm tra bàn giao', tab: 'delivery' },
    completed: { label: 'Xem hồ sơ hoàn tất', tab: 'overview' },
    cancelled: { label: 'Xem hồ sơ đã hủy', tab: 'overview' },
  };
  return actions[booking.status];
}
export function studioQueues(overview: AdminOverview, inbox: StudioInbox | null, now: number) {
  const own: StudioTask[] = [],
    waiting: StudioTask[] = [];
  const task = (
    b: StudioBooking,
    title: string,
    tab: string,
    due: string | null,
    kind: string,
  ): StudioTask => {
    const time = timestamp(due);
    const overdue = kind !== 'shoot' && time !== null && time < now;
    return {
      id: `booking:${b.id}`,
      bookingId: b.id,
      name: b.name,
      code: b.code,
      title,
      action: bookingNextAction(b).label,
      href: bookingLink(b.id, tab),
      due,
      kind,
      overdue,
      rank: overdue
        ? 0
        : time !== null && studioDay(time) === studioDay(now)
          ? 1
          : time !== null && time <= now + 7 * 86400000
            ? 3
            : 4,
    };
  };
  for (const b of overview.bookings) {
    if (b.status === 'cancelled' || b.status === 'completed') continue;
    switch (b.status) {
      case 'discussion':
        own.push({
          ...task(b, 'Chốt concept, thời gian và báo giá', 'overview', null, 'discussion'),
          rank: 2,
        });
        break;
      case 'awaiting_deposit':
        waiting.push(task(b, 'Chờ khách đặt cọc', 'payments', null, 'payment'));
        break;
      case 'confirmed':
        if (
          b.starts_at &&
          Date.parse(b.starts_at) <= now + 7 * 86400000 &&
          studioDay(Date.parse(b.starts_at)) >= studioDay(now)
        )
          own.push(
            task(
              b,
              studioDay(Date.parse(b.starts_at)) === studioDay(now)
                ? 'Buổi chụp hôm nay'
                : 'Chuẩn bị buổi chụp sắp tới',
              'prepare',
              b.starts_at,
              'shoot',
            ),
          );
        break;
      case 'shot':
        own.push({
          ...task(b, 'Chuẩn bị và công bố JPG preview', 'photos', null, 'photos'),
          rank: 2,
        });
        break;
      case 'selecting':
        if (b.selection_locked)
          own.push({
            ...task(b, 'Khách đã chốt ảnh — bắt đầu hậu kỳ', 'retouch', null, 'retouch'),
            rank: 2,
          });
        else
          waiting.push(
            task(b, 'Chờ khách chốt danh sách ảnh', 'photos', b.selection_due, 'selection'),
          );
        break;
      case 'retouching':
        own.push(task(b, 'Hoàn thiện ảnh hậu kỳ', 'retouch', b.retouch_due, 'retouch'));
        break;
      case 'delivered':
        waiting.push(
          task(
            b,
            b.paid < b.total ? 'Chờ thanh toán phần còn lại' : 'Chờ khách xem ảnh đã bàn giao',
            b.paid < b.total ? 'payments' : 'delivery',
            null,
            'delivery',
          ),
        );
        break;
    }
  }
  for (const inquiry of overview.inquiries.filter((r) => r.status === 'new'))
    own.push({
      id: `inquiry:${inquiry.id}`,
      name: inquiry.name,
      title: 'Khách mới đang chờ tư vấn',
      action: 'Tiếp nhận yêu cầu',
      href: `/admin/?view=inquiries&inquiry=${inquiry.id}&q=${encodeURIComponent(inquiry.name)}&requestStatus=new`,
      due: null,
      rank: 2,
      overdue: false,
      kind: 'inquiry',
    });
  for (const item of inbox?.items || []) {
    if (item.kind === 'inquiry') continue;
    own.push({
      id: `inbox:${item.kind}:${item.id}`,
      bookingId: item.booking_id || undefined,
      name: item.name,
      title: item.kind === 'payment' ? 'Khách báo chuyển khoản — cần kiểm tra' : item.title,
      action: item.kind === 'payment' ? 'Kiểm tra giao dịch' : 'Mở để xử lý',
      href: item.href,
      due: null,
      rank: 2,
      overdue: false,
      kind: item.kind,
    });
  }
  const kindPriority: Record<string, number> = {
    payment: 0,
    change: 0,
    revision: 0,
    message: 1,
    consent: 1,
    feedback: 1,
    inquiry: 1,
    photos: 2,
    retouch: 2,
    discussion: 3,
  };
  const sort = (a: StudioTask, b: StudioTask) =>
    a.rank - b.rank ||
    ((timestamp(a.due) ?? Infinity) === (timestamp(b.due) ?? Infinity)
      ? 0
      : (timestamp(a.due) ?? Infinity) - (timestamp(b.due) ?? Infinity)) ||
    (a.rank === 2 ? (kindPriority[a.kind] ?? 3) - (kindPriority[b.kind] ?? 3) : 0) ||
    a.name.localeCompare(b.name, 'vi');
  return {
    own: own.sort(sort),
    waiting: waiting.sort(sort),
    stats: {
      today: overview.bookings.filter((b) => bookingMatchesQueue(b, 'today', now)).length,
      overdue: overview.bookings.filter((b) => isOverdue(b, now)).length,
      pending: inbox?.total ?? overview.inquiries.filter((r) => r.status === 'new').length,
      retouchWeek: overview.bookings.filter((b) => bookingMatchesQueue(b, 'retouch-week', now))
        .length,
    },
  };
}
