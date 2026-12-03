import { useCallback, useEffect, useState } from 'react';
import type { InboxItem } from '../../lib/portal/types';
import { dateTime } from '../../lib/portal/types';
import { ActionButton, Empty, Field, Notice, api } from './ui';
const labels = {
  inquiry: 'Yêu cầu mới',
  message: 'Tin nhắn',
  payment: 'Chuyển khoản',
  change: 'Đổi / hủy lịch',
  revision: 'Chỉnh sửa ảnh',
  consent: 'Quyền sử dụng ảnh',
  feedback: 'Góp ý',
};
export default function AdminInbox({
  compact = false,
  initialKind = '',
}: {
  compact?: boolean;
  initialKind?: string;
}) {
  const [kind, setKind] = useState(initialKind),
    [offset, setOffset] = useState(0),
    [data, setData] = useState<{
      total: number;
      counts: Record<string, number>;
      items: InboxItem[];
    } | null>(null),
    [error, setError] = useState('');
  const load = useCallback(async () => {
    const d = await api<typeof data>(`/api/admin/inbox?kind=${kind}&offset=${offset}`);
    setData(d);
    setError('');
  }, [kind, offset]);
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [load]);
  const href = (item: InboxItem) =>
    item.kind === 'inquiry'
      ? `/admin/?view=inquiries&inquiry=${item.id}&q=${encodeURIComponent(item.name)}`
      : item.href;
  return (
    <section className="p-card p-inbox">
      <div className="p-section-head">
        <div>
          <p className="p-eyebrow">CẦN PHẢN HỒI</p>
          {compact ? <h2>Những người đang chờ anh.</h2> : <h1>Hộp việc</h1>}
          <p>
            {data ? `${data.total} việc đang chờ xử lý.` : 'Đang tải…'} Đọc thông báo không tự đóng
            công việc.
          </p>
        </div>
        {compact ? (
          <a className="p-button p-button--quiet" href="/admin/?view=inbox">
            Mở toàn bộ
          </a>
        ) : (
          <ActionButton onClick={load}>Làm mới hộp</ActionButton>
        )}
      </div>
      {error ? (
        <Notice kind="error">
          {error} <ActionButton onClick={load}>Thử lại</ActionButton>
        </Notice>
      ) : null}
      {!compact ? (
        <nav className="studio-inbox-tabs p-tabs" aria-label="Các nhóm trong hộp việc">
          <a href="/admin/?view=inbox" aria-current={!kind ? 'page' : undefined}>
            Tất cả
          </a>
          <a href="/admin/?view=inquiries&requestStatus=new">Yêu cầu mới</a>
          {[
            ['message', 'Tin nhắn'],
            ['payment', 'Báo chuyển khoản'],
            ['change', 'Đổi / hủy lịch'],
            ['revision', 'Chỉnh sửa ảnh'],
          ].map(([id, label]) => (
            <a
              key={id}
              href={`/admin/?view=inbox&kind=${id}`}
              aria-current={kind === id ? 'page' : undefined}
            >
              {label}
              <span>{data?.counts[id!] || 0}</span>
            </a>
          ))}
        </nav>
      ) : null}
      {!compact ? (
        <Field label="Loại việc cần phản hồi">
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tất cả</option>
            {Object.entries(labels).map(([id, label]) => (
              <option key={id} value={id}>
                {label} · {data?.counts[id] || 0}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      {data?.items.length ? (
        <div className="p-inbox-items">
          {data.items.slice(0, compact ? 5 : 20).map((item) => (
            <a className="p-inbox-item" key={`${item.kind}:${item.id}`} href={href(item)}>
              <span className="p-badge">{labels[item.kind]}</span>
              <div>
                <strong>{item.name}</strong>
                <p>{item.title}</p>
              </div>
              <time dateTime={item.created_at}>{dateTime(item.created_at)}</time>
            </a>
          ))}
        </div>
      ) : data ? (
        <Empty title="Không có việc chờ trong bộ lọc này." />
      ) : null}
      {!compact && data ? (
        <div className="p-actions">
          <button
            className="p-button p-button--quiet"
            disabled={offset === 0}
            onClick={() => setOffset((n) => Math.max(0, n - 20))}
          >
            Trang trước
          </button>
          <button
            className="p-button p-button--quiet"
            disabled={data.items.length < 20}
            onClick={() => setOffset((n) => n + 20)}
          >
            Trang tiếp
          </button>
        </div>
      ) : null}
    </section>
  );
}
