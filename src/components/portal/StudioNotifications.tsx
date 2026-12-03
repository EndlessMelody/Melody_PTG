import { useEffect, useState } from 'react';
import type { StudioInbox } from '../../lib/portal/studio';
import { dateTime } from '../../lib/portal/types';
import { ActionButton, Empty, Notice } from './ui';

export default function StudioNotifications({
  inbox,
  refresh,
}: {
  inbox: StudioInbox | null;
  refresh: () => Promise<void>;
}) {
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    refresh().catch(() => {
      if (active) setError('Chưa tải được thông báo mới nhất. Anh thử làm mới nhé.');
    });
    return () => {
      active = false;
    };
  }, [refresh]);
  return (
    <div className="p-stack studio-notifications">
      <div className="p-section-head">
        <p>{inbox ? `${inbox.total} việc đang chờ anh phản hồi.` : 'Chưa tải được thông báo.'}</p>
        <ActionButton
          className="p-button p-button--quiet"
          onClick={async () => {
            try {
              await refresh();
              setError('');
            } catch {
              setError('Chưa tải được thông báo. Anh thử lại nhé.');
            }
          }}
        >
          Làm mới
        </ActionButton>
      </div>
      {error ? <Notice kind="error">{error}</Notice> : null}
      {inbox?.items.slice(0, 8).map((item) => (
        <a
          className="studio-notification"
          key={`${item.kind}:${item.id}`}
          href={
            item.kind === 'inquiry'
              ? `/admin/?view=inquiries&inquiry=${encodeURIComponent(item.id)}&q=${encodeURIComponent(item.name)}`
              : item.href
          }
        >
          <strong>{item.name}</strong>
          <span>{item.title}</span>
          <time dateTime={item.created_at}>{dateTime(item.created_at)}</time>
        </a>
      ))}
      {inbox && !inbox.items.length ? <Empty title="Anh đã xử lý hết việc đang chờ." /> : null}
      <a className="p-button p-button--quiet" href="/admin/?view=inbox">
        Mở toàn bộ hộp việc →
      </a>
      <small>Thông báo lấy từ hộp việc. Mở thông báo không tự đóng công việc.</small>
    </div>
  );
}
