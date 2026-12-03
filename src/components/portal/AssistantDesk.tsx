import type { AdminOverview } from '../../lib/portal/types';
import type { Action } from '../../lib/portal/validation';
import { dateTime } from '../../lib/portal/types';
import { emptyStudio } from '../../lib/portal/operations';
import { ActionButton, Empty, Field, Form, iso } from './ui';
export default function AssistantDesk({
  overview,
  command,
}: {
  overview: AdminOverview;
  command: (action: Action, data: unknown, id?: string) => Promise<unknown>;
}) {
  const studio = overview.studio || emptyStudio();
  return (
    <section className="p-card p-stack studio-assistant-desk">
      <div className="p-section-head">
        <div>
          <p className="p-eyebrow">TRỢ LÝ VẬN HÀNH</p>
          <h2>Giữ nhịp cùng khách.</h2>
          <p>Nhắc tự động trong portal, tối đa một tin mỗi booking/ngày.</p>
        </div>
        <ActionButton
          aria-pressed={studio.settings.enabled}
          onClick={() =>
            command('reminder_settings', {
              enabled: !studio.settings.enabled,
              expected_version: studio.settings.version,
            })
          }
        >
          {studio.settings.enabled ? 'Tạm dừng toàn bộ nhắc' : 'Bật nhắc tự động'}
        </ActionButton>
      </div>
      <div className="studio-reminder-rules">
        <span>Cọc · sau 24 giờ chờ</span>
        <span>Chọn ảnh · trước và sau hạn 24 giờ</span>
        <span>Buổi chụp · trước 24 giờ</span>
        <span>Bàn giao · khi giao ảnh</span>
        <span>Sao lưu · sau 25 ngày</span>
      </div>
      <p className="p-muted">
        Lịch kiểm tra 08:00 (UTC+7). Điều kiện cũng được kiểm tra khi tải portal. Tin nhắc dừng khi
        công việc đã hoàn tất hoặc booking đã hủy.
      </p>
      <details>
        <summary>Điều chỉnh nhắc cho từng booking</summary>
        <div className="p-stack">
          {overview.bookings
            .filter((b) => !['completed', 'cancelled'].includes(b.status))
            .map((b) => (
              <article className="studio-reminder-booking" key={b.id}>
                <div>
                  <a href={`/admin/?view=bookings&booking=${b.id}&tab=messages`}>
                    {b.name} · {b.code}
                  </a>
                  <small>
                    {b.reminders_paused_until && Date.parse(b.reminders_paused_until) > Date.now()
                      ? `Tạm dừng đến ${dateTime(b.reminders_paused_until)}`
                      : !studio.settings.enabled
                        ? 'Đang tạm dừng toàn cục'
                        : b.status === 'awaiting_deposit'
                          ? `Điều kiện nhắc cọc: ${dateTime(new Date(Date.parse(b.created_at) + 86400000).toISOString())}`
                          : b.status === 'selecting' && !b.selection_locked
                            ? `Hạn chọn ảnh: ${dateTime(b.selection_due)}`
                            : b.status === 'confirmed'
                              ? `Lịch chụp: ${dateTime(b.starts_at)}`
                              : b.delivered_at
                                ? 'Theo lịch bàn giao / sao lưu'
                                : 'Chưa có nhắc khách cần gửi'}
                  </small>
                </div>
                <div className="p-actions">
                  <ActionButton
                    onClick={() =>
                      command(
                        'booking_reminders',
                        { paused_until: new Date(Date.now() + 3 * 86400000).toISOString() },
                        b.id,
                      )
                    }
                  >
                    Dừng 3 ngày
                  </ActionButton>
                  {b.reminders_paused_until ? (
                    <ActionButton
                      onClick={() => command('booking_reminders', { paused_until: null }, b.id)}
                    >
                      Tiếp tục
                    </ActionButton>
                  ) : null}
                </div>
                <details>
                  <summary>Chọn thời điểm tiếp tục</summary>
                  <Form
                    label="Lưu thời điểm nhắc lại"
                    onSave={(f) =>
                      command('booking_reminders', { paused_until: iso(f, 'until') }, b.id)
                    }
                  >
                    <Field label={`Tiếp tục nhắc ${b.name} (UTC+7)`}>
                      <input type="datetime-local" name="until" required />
                    </Field>
                  </Form>
                </details>
              </article>
            ))}
        </div>
      </details>
      <details>
        <summary>Lịch sử tin đã nhắc ({studio.reminders.length})</summary>
        {studio.reminders.length ? (
          studio.reminders.map((event) => (
            <article className="studio-ledger-row" key={event.id}>
              <div>
                <a href={`/admin/?view=bookings&booking=${event.booking_id}&tab=messages`}>
                  {event.name}
                </a>
                <p>{event.body}</p>
                <small>{dateTime(event.created_at)}</small>
              </div>
            </article>
          ))
        ) : (
          <Empty title="Chưa có tin nhắc tự động." />
        )}
      </details>
    </section>
  );
}
