import { useState } from 'react';
import {
  emptyPreferences,
  emailCategories,
  type ClientAccount,
  type SessionPreferences,
} from '../../lib/portal/client-upgrade';
import { dateTime, statusLabels, type BookingStatus } from '../../lib/portal/types';
import { api, ActionButton, Field, Form, Notice, value } from './ui';
import { preferenceLabels } from './PreparationEditor';
import EmailLogin from './EmailLogin';
export type AccountData = {
  account: ClientAccount | null;
  emailEnabled: boolean;
  active_booking: string | null;
  bookings: {
    id: string;
    code: string;
    concept: string;
    status: BookingStatus;
    starts_at: string | null;
    name: string;
  }[];
};
export default function AccountPanel({
  data,
  onSelect,
  refresh,
}: {
  data: AccountData;
  onSelect: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
}) {
  const [page, setPage] = useState(0);
  if (!data.account)
    return (
      <section className="ui-card p-stack">
        <h1>Hồ sơ của tôi</h1>
        <p>Liên kết các booking và lưu sở thích cho lần chụp sau bằng tài khoản email.</p>
        {data.emailEnabled ? (
          <EmailLogin />
        ) : (
          <Notice>
            Đăng nhập email đang được chuẩn bị. Mã booking của bạn vẫn hoạt động bình thường.
          </Notice>
        )}
      </section>
    );
  const account = data.account;
  return (
    <div className="p-stack p-account-panel">
      <section className="ui-card">
        <p className="p-eyebrow">KHÔNG GIAN CỦA BẠN</p>
        <h1>Buổi chụp của tôi</h1>
        <p>{account.email}</p>
        <div className="p-account-bookings">
          {data.bookings.slice(page * 6, page * 6 + 6).map((b) => (
            <article className="p-thread-item" key={b.id}>
              <div>
                <strong>{b.concept || b.code}</strong>
                <p>
                  {b.code} · {dateTime(b.starts_at)}
                </p>
                <span className="ui-badge">{statusLabels[b.status]}</span>
              </div>
              <ActionButton onClick={() => onSelect(b.id)}>Mở buổi chụp</ActionButton>
            </article>
          ))}
        </div>
        {!data.bookings.length ? (
          <p>Chưa có booking được liên kết. Dùng mã đã nhận ở biểu mẫu bên dưới.</p>
        ) : null}
        {data.bookings.length > 6 ? (
          <div className="p-pagination">
            <button
              type="button"
              className="ui-button"
              disabled={!page}
              onClick={() => setPage((p) => p - 1)}
            >
              Trước
            </button>
            <span>
              {page + 1}/{Math.ceil(data.bookings.length / 6)}
            </span>
            <button
              type="button"
              className="ui-button"
              disabled={(page + 1) * 6 >= data.bookings.length}
              onClick={() => setPage((p) => p + 1)}
            >
              Sau
            </button>
          </div>
        ) : null}
      </section>
      <section className="ui-card">
        <h3>Liên kết một booking</h3>
        <p>
          Nhập cả hai mã Melody đã gửi. Booking thuộc tài khoản khác cần được Melody kiểm tra trước.
        </p>
        <Form
          label="Liên kết booking"
          onSave={async (f) => {
            const result = await api<{ bookingId: string }>('/api/client/account/claim', {
              code: value(f, 'code'),
              access: value(f, 'access'),
            });
            await refresh();
            await onSelect(result.bookingId);
          }}
        >
          <div className="p-form-grid">
            <Field label="Mã booking cần liên kết">
              <input name="code" maxLength={40} required autoCapitalize="characters" />
            </Field>
            <Field label="Mã truy cập booking cần liên kết">
              <input name="access" type="password" maxLength={100} required autoComplete="off" />
            </Field>
          </div>
        </Form>
      </section>
      <section className="ui-card">
        <h3>Sở thích và email thông báo</h3>
        <p>Sở thích chỉ áp dụng cho booking khi bạn chủ động chọn dùng lại.</p>
        <Form
          key={account.version}
          label="Lưu hồ sơ và lựa chọn email"
          onSave={async (f) => {
            const preferences = emptyPreferences();
            for (const k of Object.keys(preferences) as (keyof SessionPreferences)[])
              preferences[k] = value(f, k);
            const selected = new Set(f.getAll('notification').map(String));
            await api('/api/client/account/save', {
              expected_version: account.version,
              preferences,
              notifications: Object.fromEntries(
                Object.keys(emailCategories).map((k) => [k, selected.has(k)]),
              ),
            });
            await refresh();
          }}
        >
          <div className="p-form-grid">
            {(Object.keys(preferenceLabels) as (keyof SessionPreferences)[]).map((k) => (
              <Field label={preferenceLabels[k]} key={k}>
                <textarea
                  name={k}
                  defaultValue={account.preferences[k]}
                  maxLength={1000}
                  rows={2}
                />
              </Field>
            ))}
          </div>
          <h4>Tôi muốn nhận email về</h4>
          <div className="p-checklist">
            {Object.entries(emailCategories).map(([key, label]) => (
              <label key={key}>
                <input
                  name="notification"
                  type="checkbox"
                  value={key}
                  defaultChecked={!!account.notifications[key]}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <small>
            Email thông báo mặc định tắt. Email mã đăng nhập vẫn được gửi khi bạn yêu cầu.
          </small>
        </Form>
      </section>
    </div>
  );
}
