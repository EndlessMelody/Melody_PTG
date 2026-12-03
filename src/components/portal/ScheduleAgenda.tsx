import type { AdminOverview } from '../../lib/portal/types';
import { dateTime, statusLabels } from '../../lib/portal/types';
import { Empty } from './ui';
export default function ScheduleAgenda({
  overview,
  month,
}: {
  overview: AdminOverview;
  month: string;
}) {
  const inMonth = (date: string) =>
    new Date(Date.parse(date) + 7 * 3600000).toISOString().startsWith(month);
  const [year, number] = month.split('-').map(Number);
  const monthStart = Date.UTC(year!, number! - 1, 1, -7),
    monthEnd = Date.UTC(year!, number!, 1, -7);
  const entries = [
    ...overview.bookings
      .filter((b) => b.starts_at && inMonth(b.starts_at) && b.status !== 'cancelled')
      .map((b) => ({
        id: b.id,
        start: b.starts_at!,
        end: b.ends_at,
        title: b.name,
        description: b.concept || b.quote.label,
        location: b.location,
        status: statusLabels[b.status],
        href: `/admin/?view=bookings&booking=${b.id}`,
      })),
    ...overview.blocks
      .filter((b) => Date.parse(b.starts_at) < monthEnd && Date.parse(b.ends_at) > monthStart)
      .map((b) => ({
        id: b.id,
        start: b.starts_at,
        end: b.ends_at,
        title: b.title,
        description: 'Khoảng bận / di chuyển',
        location: '',
        status: 'Đã chặn',
        href: '',
      })),
  ].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  return entries.length ? (
    <div className="p-agenda">
      {entries.map((e) => (
        <article key={e.id}>
          <div className="p-agenda-date">
            <time dateTime={e.start}>{dateTime(e.start)}</time>
            <small>Đến {dateTime(e.end)}</small>
          </div>
          <div>
            <span className="p-badge">{e.status}</span>
            <h4>{e.href ? <a href={e.href}>{e.title}</a> : e.title}</h4>
            <p>{e.description}</p>
            {e.location ? <p>{e.location}</p> : null}
            {e.href ? (
              <a className="p-button p-button--quiet" href={e.href}>
                Mở buổi chụp
              </a>
            ) : null}
          </div>
        </article>
      ))}
    </div>
  ) : (
    <Empty title="Chưa có lịch chụp hoặc khoảng bận trong tháng này.">
      Chọn tháng khác hoặc thêm khoảng bận bên dưới.
    </Empty>
  );
}
