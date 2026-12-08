import { dateTime, money, statusLabels, type Booking } from '../../lib/portal/types';
import { bookingNextAction } from '../../lib/portal/studio';
import StudioIcon from './StudioIcon';
const stages = [
  ['discussion', 'Trao đổi', 'overview'],
  ['awaiting_deposit', 'Chờ cọc', 'payments'],
  ['confirmed', 'Đã chốt', 'prepare'],
  ['shot', 'Đã chụp', 'photos'],
  ['selecting', 'Chọn ảnh', 'photos'],
  ['retouching', 'Hậu kỳ', 'retouch'],
  ['delivered', 'Bàn giao', 'delivery'],
  ['completed', 'Hoàn tất', 'overview'],
];
export function StudioBookingHeader({
  booking: b,
  nextStep,
  onTab,
}: {
  booking: Booking;
  nextStep: string;
  onTab: (tab: string) => void;
}) {
  const next = bookingNextAction(b);
  const current = stages.findIndex(([id]) => id === b.status);
  return (
    <div className="studio-booking-summary">
      <header className="p-booking-header">
        <div>
          <p className="p-eyebrow">
            {b.code} <span> / </span> {b.quote.label}
          </p>
          <h1>{b.concept || b.name}</h1>
          <p>
            {b.name} <span>·</span> {b.contact}
          </p>
        </div>
        <span className={`p-badge p-status--${b.status}`}>
          <StudioIcon
            name={b.status === 'completed' ? 'check' : b.status === 'cancelled' ? 'close' : 'clock'}
            size={15}
          />
          {statusLabels[b.status]}
        </span>
      </header>
      <div className="studio-booking-facts">
        <div>
          <StudioIcon name="calendar" />
          <span>
            <small>Thời gian chụp</small>
            <strong>{dateTime(b.starts_at)}</strong>
          </span>
        </div>
        <div>
          <StudioIcon name="bookings" />
          <span>
            <small>Địa điểm</small>
            <strong>{b.location || 'Chưa thống nhất'}</strong>
          </span>
        </div>
        <div>
          <StudioIcon name="reports" />
          <span>
            <small>Còn phải thu</small>
            <strong>{money(Math.max(0, b.total - b.paid))}</strong>
          </span>
        </div>
      </div>
      {b.status !== 'cancelled' ? (
        <ol className="studio-booking-timeline" aria-label="Tiến độ booking">
          {stages.map(([id, label, tab], index) => (
            <li
              key={id}
              className={index < current ? 'is-done' : index === current ? 'is-current' : ''}
              aria-current={b.status === id ? 'step' : undefined}
            >
              <button type="button" onClick={() => onTab(tab!)} aria-label={`Xem bước ${label}`}>
                <span>{index < current ? <StudioIcon name="check" size={13} /> : index + 1}</span>
                {label}
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="studio-cancelled">
          Booking đã hủy. Lịch sử và các khoản thanh toán vẫn được giữ để đối soát.
        </p>
      )}
      <div className="studio-next-action">
        <div>
          <span className="p-eyebrow">BƯỚC TIẾP THEO</span>
          <p>{nextStep}</p>
        </div>
        <button className="p-button" type="button" onClick={() => onTab(next.tab)}>
          {next.label}
          <StudioIcon name="arrow" size={18} />
        </button>
      </div>
    </div>
  );
}
export function StudioBookingTabs({
  tab,
  onTab,
  selectionCount,
  messageCount,
}: {
  tab: string;
  onTab: (tab: string) => void;
  selectionCount: number;
  messageCount: number;
}) {
  const photos = ['cull', 'photos', 'retouch', 'delivery'].includes(tab);
  const items = [
    ['overview', 'Tổng quan', 'bookings'],
    ['prepare', 'Chuẩn bị', 'calendar'],
    ['photos', 'Ảnh & hậu kỳ', 'content'],
    ['payments', 'Thu chi', 'reports'],
    ['messages', 'Trao đổi', 'inbox'],
    ['activity', 'Nhật ký', 'clock'],
  ];
  return (
    <div className="studio-booking-tabs">
      <nav className="p-tabs" aria-label="Các mục booking">
        {items.map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            aria-current={(id === 'photos' ? photos : tab === id) ? 'page' : undefined}
            onClick={() => onTab(id === 'photos' && photos ? tab : id!)}
          >
            <StudioIcon name={icon!} size={18} />
            {label}
            {id === 'messages' && messageCount > 0 ? <span>{messageCount}</span> : null}
          </button>
        ))}
      </nav>
      {photos ? (
        <nav className="studio-photo-subtabs p-filter" aria-label="Ảnh và hậu kỳ">
          <button type="button" aria-pressed={tab === 'cull'} onClick={() => onTab('cull')}>
            Lọc ảnh
          </button>
          <button type="button" aria-pressed={tab === 'photos'} onClick={() => onTab('photos')}>
            Chọn ảnh <span>{selectionCount}</span>
          </button>
          <button type="button" aria-pressed={tab === 'retouch'} onClick={() => onTab('retouch')}>
            Bàn hậu kỳ
          </button>
          <button type="button" aria-pressed={tab === 'delivery'} onClick={() => onTab('delivery')}>
            Bàn giao & chỉnh sửa
          </button>
        </nav>
      ) : null}
    </div>
  );
}
