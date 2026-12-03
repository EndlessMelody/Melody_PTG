import type { AdminOverview } from '../../lib/portal/types';
import { dateTime, money } from '../../lib/portal/types';
export default function Today({ overview }: { overview: AdminOverview }) {
  const now = Date.now();
  const day = (v: number) => new Date(v + 7 * 3600000).toISOString().slice(0, 10);
  const tasks = overview.bookings
    .flatMap((b) => {
      const due =
        b.status === 'retouching'
          ? b.retouch_due
          : b.status === 'selecting' && !b.selection_locked
            ? b.selection_due
            : null;
      if (due && Date.parse(due) < now)
        return [
          {
            b,
            rank: 0,
            label: b.status === 'retouching' ? 'Quá hạn hậu kỳ' : 'Quá hạn chọn ảnh',
            tab: b.status === 'retouching' ? 'delivery' : 'photos',
            time: Date.parse(due),
          },
        ];
      if (b.status === 'confirmed' && b.starts_at && day(Date.parse(b.starts_at)) === day(now))
        return [
          { b, rank: 1, label: 'Buổi chụp hôm nay', tab: 'prepare', time: Date.parse(b.starts_at) },
        ];
      if (due && day(Date.parse(due)) === day(now))
        return [
          {
            b,
            rank: 1,
            label: 'Đến hạn hôm nay',
            tab: b.status === 'retouching' ? 'delivery' : 'photos',
            time: Date.parse(due),
          },
        ];
      if (
        b.status === 'confirmed' &&
        b.starts_at &&
        Date.parse(b.starts_at) > now &&
        Date.parse(b.starts_at) < now + 7 * 86400000
      )
        return [
          {
            b,
            rank: 2,
            label: 'Buổi chụp trong 7 ngày tới',
            tab: 'overview',
            time: Date.parse(b.starts_at),
          },
        ];
      if (
        b.status === 'awaiting_deposit' ||
        (['delivered', 'completed'].includes(b.status) && b.total > b.paid)
      )
        return [
          {
            b,
            rank: 3,
            label:
              b.status === 'awaiting_deposit'
                ? 'Kiểm tra cọc'
                : `Còn phải thu ${money(b.total - b.paid)}`,
            tab: 'payments',
            time: Date.parse(b.created_at),
          },
        ];
      return [];
    })
    .sort((a, b) => a.rank - b.rank || a.time - b.time);
  return (
    <section className="p-card p-today">
      <div className="p-section-head">
        <div>
          <p className="p-eyebrow">HÔM NAY</p>
          <h2>Việc cần làm trước</h2>
        </div>
        <a href="/admin/?view=calendar">Mở lịch chụp</a>
      </div>
      {overview.inquiries.some((r) => r.status === 'new') ? (
        <a className="p-priority-task" href="/admin/?view=inquiries&requestStatus=new">
          <span className="p-task-label">Yêu cầu mới</span>
          <strong>
            {overview.inquiries.filter((r) => r.status === 'new').length} khách đang chờ liên hệ
          </strong>
          <span>Tiếp nhận & tư vấn</span>
        </a>
      ) : null}
      {tasks.slice(0, 12).map(({ b, label, rank, tab, time }) => (
        <a
          key={b.id}
          className={`p-priority-task ${rank === 0 ? 'is-overdue' : ''}`}
          href={`/admin/?view=bookings&booking=${b.id}&tab=${tab}`}
        >
          <span className="p-task-label">{label}</span>
          <strong>
            {b.name} <small>{b.code}</small>
          </strong>
          <span>{dateTime(new Date(time).toISOString())}</span>
        </a>
      ))}
      {!tasks.length ? (
        <p>Không có công việc đến hạn. Anh có thể xem lịch hoặc tiếp nhận yêu cầu mới.</p>
      ) : null}
    </section>
  );
}
