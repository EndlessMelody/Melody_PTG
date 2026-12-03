import { useState } from 'react';
import type { AdminOverview } from '../../lib/portal/types';
import type { Action } from '../../lib/portal/validation';
import { money, dateTime } from '../../lib/portal/types';
import { emptyStudio, type Expense } from '../../lib/portal/operations';
import { studioDay } from '../../lib/portal/studio';
import { Empty, Field, Form, value, number } from './ui';
import StudioChart from './StudioChart';
import { downloadCsv } from './operations-ui';

const categories = {
  studio: 'Studio / địa điểm',
  travel: 'Di chuyển',
  equipment: 'Thiết bị',
  retouch: 'Hậu kỳ',
  other: 'Khác',
};
type Command = (action: Action, data: unknown) => Promise<unknown>;
export default function FinanceDesk({
  overview,
  command,
}: {
  overview: AdminOverview;
  command: Command;
}) {
  const studio = overview.studio || emptyStudio();
  const [from, setFrom] = useState(studioDay(Date.now() - 29 * 86400000)),
    [to, setTo] = useState(studioDay(Date.now()));
  const [editor, setEditor] = useState<Expense | 'new' | null>(null);
  const payments = overview.payments.filter((p) => {
    const d = studioDay(Date.parse(p.created_at));
    return d >= from && d <= to;
  });
  const expenses = studio.expenses.filter((e) => e.paid_on >= from && e.paid_on <= to);
  const received = payments.reduce((sum, p) => sum + (p.kind === 'payment' ? p.amount : 0), 0),
    refunded = payments.reduce((sum, p) => sum + (p.kind === 'refund' ? p.amount : 0), 0),
    cost = expenses.filter((e) => e.status === 'active').reduce((s, e) => s + e.amount, 0);
  const days = Math.max(1, Math.ceil((Date.parse(to) - Date.parse(from)) / 86400000) + 1);
  const rows = Array.from({ length: Math.min(31, days) }, (_, index) => {
    const start = Date.parse(from) + Math.floor((index * days) / Math.min(31, days)) * 86400000,
      end = Date.parse(from) + Math.floor(((index + 1) * days) / Math.min(31, days)) * 86400000;
    const inBucket = (day: string) => Date.parse(day) >= start && Date.parse(day) < end;
    const income = payments
        .filter((p) => inBucket(studioDay(Date.parse(p.created_at))))
        .reduce((s, p) => s + (p.kind === 'payment' ? p.amount : -p.amount), 0),
      out = expenses
        .filter((e) => e.status === 'active' && inBucket(e.paid_on))
        .reduce((s, e) => s + e.amount, 0);
    return {
      label: new Date(start).toISOString().slice(0, 10),
      values: [income, out, income - out],
    };
  });
  const existing = editor && editor !== 'new' ? editor : null;
  return (
    <div className="p-stack">
      <div className="studio-page-heading">
        <div>
          <p className="p-eyebrow">ĐIỀU HÀNH / TÀI CHÍNH</p>
          <h1>Thu nhập & chi phí.</h1>
          <p>Tiền đã nhận, chi phí đã thanh toán và khoản còn phải thu.</p>
        </div>
        <div className="p-actions">
          <button
            className="p-button p-button--quiet"
            type="button"
            onClick={() =>
              downloadCsv('melody-thu-chi.csv', [
                ['Ngày', 'Booking', 'Nội dung', 'Thu', 'Chi'],
                ...payments.map((p) => [
                  studioDay(Date.parse(p.created_at)),
                  overview.bookings.find((b) => b.id === p.booking_id)?.code || '',
                  p.note,
                  p.kind === 'payment' ? p.amount : '',
                  p.kind === 'refund' ? p.amount : '',
                ]),
                ...expenses
                  .filter((e) => e.status === 'active')
                  .map((e) => [
                    e.paid_on,
                    overview.bookings.find((b) => b.id === e.booking_id)?.code || 'Chi phí chung',
                    e.title,
                    '',
                    e.amount,
                  ]),
              ])
            }
          >
            Xuất CSV
          </button>
          <button className="p-button" type="button" onClick={() => setEditor('new')}>
            + Ghi chi phí
          </button>
        </div>
      </div>
      <section className="p-card p-form-grid">
        <Field label="Từ ngày">
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) => {
              if (e.target.value) setFrom(e.target.value);
            }}
          />
        </Field>
        <Field label="Đến ngày">
          <input
            type="date"
            value={to}
            min={from}
            max={studioDay(Date.now())}
            onChange={(e) => {
              if (e.target.value) setTo(e.target.value);
            }}
          />
        </Field>
        <div className="p-actions">
          {[7, 30, 90].map((days) => (
            <button
              type="button"
              className="p-button p-button--quiet"
              key={days}
              onClick={() => {
                setFrom(studioDay(Date.now() - (days - 1) * 86400000));
                setTo(studioDay(Date.now()));
              }}
            >
              {days} ngày
            </button>
          ))}
        </div>
      </section>
      <div className="studio-finance-metrics">
        {[
          ['Tiền đã nhận', received],
          ['Đã hoàn', refunded],
          ['Chi phí đã trả', cost],
          ['Thu nhập ròng', received - refunded - cost],
        ].map(([label, amount]) => (
          <section className="p-card" key={label}>
            <p>{label}</p>
            <strong>{money(Number(amount))}</strong>
          </section>
        ))}
      </div>
      <section className="p-card">
        <div className="p-section-head">
          <h2>Dòng tiền theo thời gian</h2>
          <span className="p-muted">VNĐ</span>
        </div>
        <StudioChart
          title="Thực thu sau hoàn, chi phí và thu nhập ròng"
          rows={rows}
          series={[
            { label: 'Thực thu sau hoàn', color: '#c4b5fd' },
            { label: 'Chi phí', color: '#f3bf91' },
            { label: 'Thu nhập ròng', color: '#86d6bd' },
          ]}
        />
      </section>
      {editor ? (
        <section className="p-card">
          <div className="p-section-head">
            <h2>{existing ? 'Sửa chi phí' : 'Chi phí đã thanh toán'}</h2>
            <button
              type="button"
              className="p-button p-button--quiet"
              onClick={() => {
                if (
                  !document.querySelector('form[data-studio-dirty="true"]') ||
                  confirm('Bỏ thay đổi chi phí chưa lưu?')
                )
                  setEditor(null);
              }}
            >
              Đóng biểu mẫu
            </button>
          </div>
          <Form
            key={existing?.id || 'new'}
            label="Lưu chi phí"
            onSave={async (f) => {
              await command('expense_save', {
                ...(existing ? { id: existing.id } : {}),
                expected_version: existing?.version || 0,
                expense: {
                  booking_id: value(f, 'booking_id') || null,
                  title: value(f, 'title'),
                  category: value(f, 'category'),
                  amount: number(f, 'amount'),
                  paid_on: value(f, 'paid_on'),
                  note: value(f, 'note'),
                },
              });
              setEditor(null);
            }}
          >
            <div className="p-form-grid">
              <Field label="Tên chi phí">
                <input name="title" defaultValue={existing?.title} required maxLength={180} />
              </Field>
              <Field label="Nhóm chi phí">
                <select name="category" defaultValue={existing?.category || 'studio'}>
                  {Object.entries(categories).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Số tiền chi (VNĐ)">
                <input
                  name="amount"
                  type="number"
                  min="1"
                  max="1000000000"
                  required
                  defaultValue={existing?.amount}
                />
              </Field>
              <Field label="Ngày thanh toán chi phí">
                <input
                  name="paid_on"
                  type="date"
                  required
                  defaultValue={existing?.paid_on || studioDay(Date.now())}
                />
              </Field>
              <Field label="Chi phí thuộc booking">
                <select name="booking_id" defaultValue={existing?.booking_id || ''}>
                  <option value="">Chi phí chung studio</option>
                  {overview.bookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} · {b.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Ghi chú chi phí">
              <textarea name="note" maxLength={3000} defaultValue={existing?.note} />
            </Field>
          </Form>
        </section>
      ) : null}
      <section className="p-card">
        <h2>Chi phí trong kỳ</h2>
        {!expenses.length ? (
          <Empty title="Chưa ghi chi phí trong kỳ." />
        ) : (
          expenses.map((e) => (
            <article className="studio-ledger-row" key={e.id}>
              <div>
                <strong>{e.title}</strong>
                <small>
                  {e.paid_on} · {categories[e.category]} ·{' '}
                  {overview.bookings.find((b) => b.id === e.booking_id)?.name || 'Chi phí chung'}
                </small>
                {e.status === 'void' ? (
                  <p>Đã hủy: {e.reason}</p>
                ) : (
                  <>
                    <button
                      type="button"
                      className="studio-text-button"
                      onClick={() => setEditor(e)}
                    >
                      Sửa chi phí
                    </button>
                    <details>
                      <summary>Hủy chi phí</summary>
                      <Form
                        label="Ghi nhận hủy chi phí"
                        onSave={(f) =>
                          command('expense_void', {
                            id: e.id,
                            expected_version: e.version,
                            reason: value(f, 'reason'),
                          })
                        }
                      >
                        <Field label="Lý do hủy chi phí">
                          <input name="reason" required maxLength={1000} />
                        </Field>
                      </Form>
                    </details>
                  </>
                )}
              </div>
              <strong>{money(e.amount)}</strong>
            </article>
          ))
        )}
      </section>
      <section className="p-card">
        <h2>Kết quả từng booking</h2>
        <div className="p-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Khách / booking</th>
                <th>Giá trị booking</th>
                <th>Thực thu trong kỳ</th>
                <th>Chi phí trong kỳ</th>
                <th>Thu nhập ròng trong kỳ</th>
                <th>Công nợ hiện tại</th>
              </tr>
            </thead>
            <tbody>
              {overview.bookings.map((b) => {
                const income = payments
                    .filter((p) => p.booking_id === b.id)
                    .reduce((s, p) => s + (p.kind === 'payment' ? p.amount : -p.amount), 0),
                  out = expenses
                    .filter((e) => e.status === 'active' && e.booking_id === b.id)
                    .reduce((s, e) => s + e.amount, 0);
                return (
                  <tr key={b.id}>
                    <td>
                      <a href={`/admin/?view=bookings&booking=${b.id}&tab=payments`}>
                        {b.name}
                        <small>{b.code}</small>
                      </a>
                    </td>
                    <td>{money(b.total)}</td>
                    <td>{money(income)}</td>
                    <td>{money(out)}</td>
                    <td>{money(income - out)}</td>
                    <td>{money(Math.max(0, b.total - b.paid))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="p-muted">
          Chi phí chung studio được tính vào tổng thu nhập ròng, không phân bổ vào từng booking.
        </p>
      </section>
      <section className="p-card">
        <h2>Lịch sử chi phí</h2>
        {(studio.events || [])
          .filter((e) => e.action.startsWith('expense_'))
          .map((e) => (
            <div className="studio-ledger-row" key={e.id}>
              <span>
                {e.action === 'expense_void' ? 'Hủy chi phí' : 'Lưu / sửa chi phí'}
                <small>
                  {dateTime(e.created_at)} ·{' '}
                  {String(
                    (e.details.expense as Record<string, unknown> | undefined)?.title ||
                      e.details.reason ||
                      '',
                  )}
                </small>
              </span>
            </div>
          ))}
      </section>
    </div>
  );
}
