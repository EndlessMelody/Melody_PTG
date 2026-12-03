import { dateTime, type Booking } from '../../lib/portal/types';
import { Button, Card } from '../system/ui';
export default function SessionCompanion({ booking: b }: { booking: Booking }) {
  if (b.status !== 'confirmed' || !b.starts_at || !b.ends_at) return null;
  const near =
    Date.now() >= Date.parse(b.starts_at) - 86400000 &&
    Date.now() <= Date.parse(b.ends_at) + 4 * 3600000;
  return near ? (
    <Card as="section" className="p-session-companion">
      <p className="p-eyebrow">BUỔI HẸN CỦA BẠN</p>
      <h2>Sẵn sàng cho câu chuyện hôm nay.</h2>
      <p className="p-session-time">
        {dateTime(b.starts_at)} · đến {dateTime(b.ends_at)}
      </p>
      <p>{b.location || 'Melody sẽ xác nhận địa điểm qua kênh liên hệ.'}</p>
      {b.session_note ? <p className="p-prewrap">{b.session_note}</p> : null}
      {b.session_checklist.length ? (
        <ul className="p-list">
          {b.session_checklist.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      ) : null}
      <div className="p-actions">
        {b.location ? (
          <Button
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.location)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Mở bản đồ
          </Button>
        ) : null}
        <Button variant="quiet" href={`/api/client/calendar.ics?booking=${b.id}`}>
          Thêm vào lịch điện thoại
        </Button>
      </div>
      <small>
        Khi đổi lịch, tải lại sự kiện để cập nhật giờ hẹn. Checklist được lưu trong mục Chuẩn bị.
      </small>
    </Card>
  ) : (
    <Button
      variant="quiet"
      className="p-calendar-download"
      href={`/api/client/calendar.ics?booking=${b.id}`}
    >
      Thêm buổi chụp vào lịch điện thoại
    </Button>
  );
}
