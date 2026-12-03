import { useEffect, useState } from 'react';
import type { Action } from '../../lib/portal/validation';
import {
  dateTime,
  money,
  statusLabels,
  type AdminOverview,
  type Inquiry,
} from '../../lib/portal/types';
import { ActionButton, Empty, Field, Form, iso, number, value } from './ui';
import ScheduleAgenda from './ScheduleAgenda';
import { campaignEligible } from '../../lib/portal/operations';
const bookingHref = (id: string) => '/admin/?view=bookings&booking=' + id;
export function BookingTable({ bookings }: { bookings: AdminOverview['bookings'] }) {
  return bookings.length ? (
    <div className="p-table-scroll">
      <table>
        <thead>
          <tr>
            <th>Booking / khách</th>
            <th>Buổi chụp</th>
            <th>Thời gian</th>
            <th>Tiến độ</th>
            <th>Còn phải thu</th>
          </tr>
        </thead>
        <tbody>
          {bookings.map((b) => (
            <tr key={b.id}>
              <td>
                <a className="p-table-title" data-booking-link={b.id} href={bookingHref(b.id)}>
                  {b.name}
                </a>
                <small>{b.code}</small>
              </td>
              <td>
                {b.concept || b.quote.label}
                <small>{b.quote.label}</small>
              </td>
              <td>{dateTime(b.starts_at)}</td>
              <td>
                <span className={`p-badge p-status--${b.status}`}>{statusLabels[b.status]}</span>
              </td>
              <td>{money(Math.max(0, b.total - b.paid))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty title="Chưa có booking phù hợp." />
  );
}

export function CreateBooking({
  inquiry,
  overview,
  onCreate,
}: {
  inquiry?: Inquiry;
  overview: AdminOverview;
  onCreate: (data: unknown) => Promise<unknown>;
}) {
  const [mode, setMode] = useState(inquiry?.mode || 'studio');
  const [customerId, setCustomerId] = useState('');
  const [people, setPeople] = useState(inquiry?.people || 1);
  const existing = overview.customers.find((c) => c.id === customerId);
  return (
    <Form
      onSave={(f) =>
        onCreate({
          name: value(f, 'name'),
          contact: value(f, 'contact'),
          channel: value(f, 'channel'),
          mode: value(f, 'mode'),
          people: number(f, 'people'),
          concept: value(f, 'concept'),
          location: value(f, 'location'),
          reference: value(f, 'reference'),
          depositPercent: number(f, 'depositPercent'),
          ...(value(f, 'campaign_id') ? { campaign_id: value(f, 'campaign_id') } : {}),
          ...(value(f, 'source_post_id') ? { source_post_id: value(f, 'source_post_id') } : {}),
          ...(inquiry ? { request_id: inquiry.id } : {}),
          ...(value(f, 'customer_id') ? { customer_id: value(f, 'customer_id') } : {}),
        })
      }
      label="Tạo booking & cấp mã"
    >
      <div className="p-form-grid">
        <Field label="Tên khách">
          <input
            key={customerId}
            name="name"
            defaultValue={existing?.name || inquiry?.name}
            readOnly={!!existing}
            maxLength={180}
            required
          />
        </Field>
        <Field label="Thông tin liên hệ">
          <input
            key={customerId}
            name="contact"
            defaultValue={existing?.contact || inquiry?.contact}
            readOnly={!!existing}
            maxLength={300}
            required
          />
        </Field>
        <Field label="Kênh liên hệ">
          <select
            key={customerId}
            name="channel"
            defaultValue={existing?.channel || inquiry?.channel || 'facebook'}
          >
            {['facebook', 'instagram', 'zalo', 'email', 'phone'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Gắn vào hồ sơ khách cũ (tùy chọn)">
          <select
            name="customer_id"
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
          >
            <option value="">Tạo hồ sơ khách mới</option>
            {overview.customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.contact}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Không gian chụp">
          <select name="mode" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="fes">FES</option>
            <option value="studio">Studio</option>
            <option value="outdoor">Outdoor</option>
          </select>
        </Field>
        <Field label="Số người">
          <select name="people" value={people} onChange={(e) => setPeople(Number(e.target.value))}>
            <option value="1">Solo</option>
            <option value="2">Couple</option>
          </select>
        </Field>
        <Field label="Mức cọc đã trao đổi">
          <select name="depositPercent" key={mode} defaultValue={mode === 'fes' ? '50' : '25'}>
            {mode === 'fes' ? (
              <option value="50">50%</option>
            ) : (
              <>
                <option value="25">25%</option>
                <option value="60">60%</option>
              </>
            )}
          </select>
        </Field>
        <Field label="Địa điểm">
          <input name="location" defaultValue={inquiry?.location} maxLength={300} />
        </Field>
        <Field label="Campaign áp dụng">
          <select name="campaign_id" key={`${mode}:${people}`}>
            <option value="">Không áp dụng campaign</option>
            {(overview.studio?.campaigns || [])
              .filter((c) => campaignEligible(c, mode as 'fes' | 'studio' | 'outdoor', people))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.published!.name} · {c.used}/{c.published!.capacity || '∞'} suất
                </option>
              ))}
          </select>
        </Field>
        <Field label="Bài Facebook mang khách về">
          <select name="source_post_id" defaultValue={inquiry?.source_post_id || ''}>
            <option value="">Chưa gắn nguồn</option>
            {overview.studio?.posts
              .filter((p) => !p.archived)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
          </select>
        </Field>
      </div>
      <Field label="Concept">
        <textarea name="concept" rows={2} defaultValue={inquiry?.concept} maxLength={2000} />
      </Field>
      <Field label="Link reference">
        <input name="reference" type="url" defaultValue={inquiry?.reference} />
      </Field>
    </Form>
  );
}

export function Calendar({
  overview,
  command,
}: {
  overview: AdminOverview;
  command: (a: Action, d: unknown) => Promise<unknown>;
}) {
  const [period, setPeriod] = useState('month');
  useEffect(() => {
    if (window.matchMedia('(max-width: 700px)').matches) setPeriod('list');
  }, []);
  const [weekDate, setWeekDate] = useState(
    new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
  );
  const weekBase = new Date(`${weekDate || new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  weekBase.setUTCDate(weekBase.getUTCDate() - ((weekBase.getUTCDay() + 6) % 7));
  const weekDays = Array.from({ length: 7 }, (_, i) =>
    new Date(weekBase.getTime() + i * 86400000).toISOString().slice(0, 10),
  );
  const [month, setMonth] = useState(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
    })
      .format(new Date())
      .replace('/', '-'),
  );
  // Explicit numeric fields avoid locale-specific month formatting.
  const nowParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const fallback = `${nowParts.find((x) => x.type === 'year')!.value}-${nowParts.find((x) => x.type === 'month')!.value}`;
  const chosen = /^\d{4}-\d{2}$/.test(month) ? month : fallback;
  const [year, mon] = chosen.split('-').map(Number);
  const days = new Date(year!, mon!, 0).getDate();
  const offset = (new Date(year!, mon! - 1, 1).getDay() + 6) % 7;
  const dayKey = (v: string) => new Date(Date.parse(v) + 7 * 3600000).toISOString().slice(0, 10);
  return (
    <div className="p-stack">
      <section className="p-card">
        <div className="p-section-head">
          <div>
            <h1>Lịch chụp</h1>
            <p>Giờ Việt Nam · booking chờ cọc chưa giữ slot.</p>
          </div>
          <Field label="Chế độ xem">
            <select value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="month">Tháng</option>
              <option value="week">Tuần</option>
              <option value="list">Danh sách</option>
            </select>
          </Field>
          {period === 'week' ? (
            <Field label="Ngày trong tuần">
              <input type="date" value={weekDate} onChange={(e) => setWeekDate(e.target.value)} />
            </Field>
          ) : (
            <Field label="Tháng">
              <input type="month" value={chosen} onChange={(e) => setMonth(e.target.value)} />
            </Field>
          )}
        </div>
        {period === 'month' ? (
          <div className="p-calendar">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
              <strong key={d}>{d}</strong>
            ))}
            {Array.from({ length: offset }, (_, i) => (
              <div className="p-calendar-blank" key={`b${i}`} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const key = `${chosen}-${String(i + 1).padStart(2, '0')}`;
              return (
                <div className="p-calendar-day" key={key}>
                  <span>{i + 1}</span>
                  {overview.bookings
                    .filter(
                      (b) => b.starts_at && dayKey(b.starts_at) === key && b.status !== 'cancelled',
                    )
                    .map((b) => (
                      <a
                        className={`p-calendar-event p-status--${b.status}`}
                        key={b.id}
                        href={bookingHref(b.id)}
                      >
                        {b.name}
                        <small>
                          {new Date(b.starts_at!).toLocaleTimeString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </small>
                      </a>
                    ))}
                  {overview.blocks
                    .filter((b) => dayKey(b.starts_at) <= key && dayKey(b.ends_at) >= key)
                    .map((b) => (
                      <div className="p-calendar-block" key={b.id}>
                        {b.title}
                      </div>
                    ))}
                </div>
              );
            })}
          </div>
        ) : period === 'week' ? (
          <div className="p-week">
            {weekDays.map((key) => (
              <article key={key}>
                <h3>
                  {new Date(`${key}T12:00:00+07:00`).toLocaleDateString('vi-VN', {
                    weekday: 'short',
                    day: '2-digit',
                    month: '2-digit',
                    timeZone: 'Asia/Ho_Chi_Minh',
                  })}
                </h3>
                {overview.bookings
                  .filter(
                    (b) =>
                      b.starts_at &&
                      b.ends_at &&
                      Date.parse(b.starts_at) < Date.parse(`${key}T00:00:00+07:00`) + 86400000 &&
                      Date.parse(b.ends_at) > Date.parse(`${key}T00:00:00+07:00`) &&
                      b.status !== 'cancelled',
                  )
                  .map((b) => (
                    <a
                      className={`p-calendar-event p-status--${b.status}`}
                      href={bookingHref(b.id)}
                      key={b.id}
                    >
                      {b.name}
                      <small>{dateTime(b.starts_at)}</small>
                    </a>
                  ))}
                {overview.blocks
                  .filter(
                    (b) =>
                      Date.parse(b.starts_at) < Date.parse(`${key}T00:00:00+07:00`) + 86400000 &&
                      Date.parse(b.ends_at) > Date.parse(`${key}T00:00:00+07:00`),
                  )
                  .map((b) => (
                    <div key={b.id} className="p-calendar-block">
                      {b.title}
                    </div>
                  ))}
              </article>
            ))}
          </div>
        ) : null}
      </section>
      <section className="p-card">
        <h3>{period === 'week' ? 'Danh sách lịch trong tuần' : 'Danh sách lịch trong tháng'}</h3>
        {period === 'list' ? (
          <ScheduleAgenda overview={overview} month={chosen} />
        ) : (
          <BookingTable
            bookings={overview.bookings.filter(
              (b) =>
                b.starts_at &&
                (period === 'week'
                  ? weekDays.includes(dayKey(b.starts_at))
                  : dayKey(b.starts_at).startsWith(chosen)),
            )}
          />
        )}
      </section>
      <section className="p-card">
        <h3>Chặn thời gian bận / di chuyển</h3>
        <Form
          reset
          onSave={(f) =>
            command('block_create', {
              title: value(f, 'title'),
              starts_at: iso(f, 'starts_at'),
              ends_at: iso(f, 'ends_at'),
            })
          }
          label="Thêm khoảng bận"
        >
          <div className="p-form-grid">
            <Field label="Nội dung">
              <input name="title" maxLength={300} required />
            </Field>
            <Field label="Từ">
              <input name="starts_at" type="datetime-local" required />
            </Field>
            <Field label="Đến">
              <input name="ends_at" type="datetime-local" required />
            </Field>
          </div>
        </Form>
        {overview.blocks.map((b) => (
          <div className="p-thread-item p-row" key={b.id}>
            <div>
              <strong>{b.title}</strong>
              <p>
                {dateTime(b.starts_at)} — {dateTime(b.ends_at)}
              </p>
            </div>
            <ActionButton danger onClick={() => command('block_remove', { id: b.id })}>
              Gỡ khoảng bận
            </ActionButton>
          </div>
        ))}
      </section>
    </div>
  );
}

export function Reports({ overview }: { overview: AdminOverview }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const range = (d: string) => {
    const day = new Date(Date.parse(d) + 7 * 3600000).toISOString().slice(0, 10);
    return (!from || day >= from) && (!to || day <= to);
  };
  const payments = overview.payments.filter((p) => range(p.created_at));
  const inquiries = overview.inquiries.filter((r) => range(r.created_at));
  const bookings = overview.bookings.filter((b) => range(b.created_at));
  const received = payments.filter((p) => p.kind === 'payment').reduce((s, p) => s + p.amount, 0);
  const refunded = payments.filter((p) => p.kind === 'refund').reduce((s, p) => s + p.amount, 0);
  function exportCsv() {
    const rows = [
      ['Thời điểm', 'Booking', 'Loại', 'VNĐ', 'Ghi chú'],
      ...payments.map((p) => [
        dateTime(p.created_at),
        overview.bookings.find((b) => b.id === p.booking_id)?.code || '',
        p.kind,
        String(p.amount),
        p.note,
      ]),
    ];
    const csv =
      '\uFEFF' +
      rows
        .map((row) =>
          row
            .map((v) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`)
            .join(','),
        )
        .join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'melody-giao-dich.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="p-stack">
      <div className="p-section-head">
        <div>
          <h1>Khoản thu & báo cáo</h1>
          <p>Số tiền thực tế dựa trên giao dịch Melody đã xác nhận.</p>
        </div>
        <button className="p-button p-button--quiet" type="button" onClick={exportCsv}>
          Xuất CSV giao dịch
        </button>
      </div>
      <section className="p-card">
        <div className="p-form-grid">
          <Field label="Từ ngày">
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="Đến ngày">
            <input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
      </section>
      <div className="p-stats">
        <div className="p-stat">
          <span>Đã thu</span>
          <strong>{money(received)}</strong>
        </div>
        <div className="p-stat">
          <span>Đã hoàn</span>
          <strong>{money(refunded)}</strong>
        </div>
        <div className="p-stat">
          <span>Thực thu sau hoàn</span>
          <strong>{money(received - refunded)}</strong>
        </div>
      </div>
      <div className="p-stats">
        <div className="p-stat">
          <span>Yêu cầu trong kỳ</span>
          <strong>{inquiries.length}</strong>
        </div>
        <div className="p-stat">
          <span>Booking tạo trong kỳ</span>
          <strong>{bookings.length}</strong>
        </div>
        <div className="p-stat">
          <span>Yêu cầu đã chuyển booking</span>
          <strong>
            {inquiries.length
              ? `${Math.round((inquiries.filter((r) => r.status === 'converted').length / inquiries.length) * 100)}%`
              : '—'}
          </strong>
        </div>
      </div>
      <section className="p-card">
        <h3>Theo gói chụp</h3>
        <div className="p-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Gói</th>
                <th>Booking tạo trong kỳ</th>
                <th>Thực thu trong kỳ</th>
                <th>Còn phải thu hiện tại</th>
              </tr>
            </thead>
            <tbody>
              {(['fes', 'studio', 'outdoor'] as const).map((mode) => (
                <tr key={mode}>
                  <td>{mode.toUpperCase()}</td>
                  <td>{bookings.filter((b) => b.mode === mode).length}</td>
                  <td>
                    {money(
                      payments
                        .filter((p) =>
                          overview.bookings.some((b) => b.id === p.booking_id && b.mode === mode),
                        )
                        .reduce((s, p) => s + (p.kind === 'payment' ? p.amount : -p.amount), 0),
                    )}
                  </td>
                  <td>
                    {money(
                      overview.bookings
                        .filter(
                          (b) => b.mode === mode && !['cancelled', 'completed'].includes(b.status),
                        )
                        .reduce((s, b) => s + Math.max(0, b.total - b.paid), 0),
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="p-card">
        <h3>Giao dịch trong kỳ</h3>
        {payments.length ? (
          <div className="p-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Booking</th>
                  <th>Khoản thu / hoàn</th>
                  <th>Ghi chú</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{dateTime(p.created_at)}</td>
                    <td>
                      <a href={bookingHref(p.booking_id)}>
                        {overview.bookings.find((b) => b.id === p.booking_id)?.code}
                      </a>
                    </td>
                    <td>
                      {p.kind === 'refund' ? '−' : ''}
                      {money(p.amount)}
                    </td>
                    <td>{p.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Chưa có giao dịch trong khoảng này." />
        )}
      </section>
    </div>
  );
}
