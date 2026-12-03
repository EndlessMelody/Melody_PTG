import type { AdminOverview } from '../../lib/portal/types';
import { dateTime, money, statusLabels } from '../../lib/portal/types';
const groups = [
  { title: 'Trao đổi & cọc', statuses: ['discussion', 'awaiting_deposit'] },
  { title: 'Đã giữ lịch', statuses: ['confirmed', 'shot'] },
  { title: 'Chọn ảnh', statuses: ['selecting'] },
  { title: 'Hậu kỳ', statuses: ['retouching'] },
  { title: 'Bàn giao', statuses: ['delivered', 'completed'] },
  { title: 'Đã hủy', statuses: ['cancelled'] },
];
export default function BookingBoard({ bookings }: { bookings: AdminOverview['bookings'] }) {
  return (
    <div className="p-board">
      {groups.map((g) => (
        <section key={g.title}>
          <h3>
            {g.title} <span>{bookings.filter((b) => g.statuses.includes(b.status)).length}</span>
          </h3>
          {bookings
            .filter((b) => g.statuses.includes(b.status))
            .map((b) => (
              <a
                key={b.id}
                data-booking-link={b.id}
                className="p-board-card"
                href={`/admin/?view=bookings&booking=${b.id}`}
              >
                <span className="p-badge">{statusLabels[b.status]}</span>
                <h4>{b.name}</h4>
                <p>{b.concept || b.quote.label}</p>
                <small>
                  {b.code}
                  <br />
                  {dateTime(b.starts_at)}
                </small>
                <p>Còn thu {money(Math.max(0, b.total - b.paid))}</p>
              </a>
            ))}
        </section>
      ))}
    </div>
  );
}
