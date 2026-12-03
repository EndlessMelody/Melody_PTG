import { useState } from 'react';
import { dateTime } from '../../lib/portal/types';
import { ActionButton, CopyButton, Field, Form, Notice, value } from './ui';
import type { UpgradeProps } from './upgrade-ui';
export default function ClientAccessSettings({ detail, command }: UpgradeProps) {
  const [access, setAccess] = useState('');
  const labels: Record<string, string> = {
    pending: 'Chờ gửi',
    sending: 'Đang gửi',
    accepted: 'Máy chủ email đã nhận',
    error: 'Gửi lỗi',
    unknown: 'Cần kiểm tra kết quả',
    cancelled: 'Đã dừng',
  };
  return (
    <section className="p-card p-stack">
      <h3>Tài khoản khách & email</h3>
      <p>Tài khoản đang liên kết: {detail.upgrade?.owner_email || 'Chưa có'}</p>
      <details>
        <summary>Chuyển quyền sở hữu booking</summary>
        <p>
          Người nhận phải đăng nhập email ít nhất một lần. Mã truy cập và các lời mời hiện tại sẽ
          được thay mới hoặc thu hồi.
        </p>
        <Form
          label="Chuyển quyền booking"
          onSave={async (f) => {
            const result = (await command('owner_transfer', {
              email: value(f, 'email'),
              reason: value(f, 'reason'),
            })) as { access: string };
            setAccess(result.access);
          }}
        >
          <Field label="Email tài khoản nhận booking">
            <input name="email" type="email" maxLength={254} required />
          </Field>
          <Field label="Lý do chuyển quyền booking">
            <textarea name="reason" maxLength={2000} rows={2} required />
          </Field>
        </Form>
      </details>
      {access ? (
        <Notice>
          Mã truy cập mới · chỉ hiện lần này: <code>{access}</code>{' '}
          <CopyButton text={`${detail.booking.code}\n${access}`} label="Sao chép hai mã mới" />
        </Notice>
      ) : null}
      <h4>Trạng thái email gần đây</h4>
      {(detail.upgrade?.email_outbox || []).map((e) => (
        <article className="p-thread-item" key={e.id}>
          <strong>{labels[e.status] || e.status}</strong>
          <p>
            {e.category} · {dateTime(e.created_at)} · {e.attempts} lần thử
          </p>
          {e.last_error ? <p>{e.last_error}</p> : null}
          {['error', 'unknown'].includes(e.status) ? (
            <details>
              <summary>Gửi lại email</summary>
              {e.status === 'unknown' ? (
                <p>Kiểm tra log SMTP trước. Gửi lại khi kết quả chưa rõ có thể tạo email trùng.</p>
              ) : null}
              <ActionButton onClick={() => command('email_retry', { id: e.id })}>
                Tôi đã kiểm tra, gửi lại email
              </ActionButton>
            </details>
          ) : null}
        </article>
      ))}
      {!detail.upgrade?.email_outbox?.length ? (
        <p>Chưa có email chờ gửi. Khách chọn nhận email trong Hồ sơ của tôi.</p>
      ) : null}
    </section>
  );
}
