// Studio → Tin nhắn khách: conversations from the round chat bubble on the public site.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ActionButton, Empty, Notice, api } from './ui';

type Thread = {
  id: string;
  name: string;
  contact: string;
  page: string;
  created_at: string;
  last_message_at: string;
  archived: boolean;
  unread: number;
  last: { sender: 'guest' | 'admin'; body: string } | null;
};
type Message = { id: number; sender: 'guest' | 'admin'; body: string; created_at: string };
type Detail = Omit<Thread, 'unread' | 'last'> & {
  guest_read_at: string | null;
  messages: Message[];
};

const POLL = 8000;
const when = (iso: string) => {
  const date = new Date(iso);
  const today = new Date().toDateString() === date.toDateString();
  return date.toLocaleString(
    'vi-VN',
    today
      ? { hour: '2-digit', minute: '2-digit' }
      : { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' },
  );
};

export default function GuestChatDesk({ onUnreadChange }: { onUnreadChange?: () => void }) {
  const [archived, setArchived] = useState(false);
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [selected, setSelected] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const messages = useRef<HTMLDivElement>(null);
  const loadList = useCallback(async () => {
    const result = await api<{ threads: Thread[] }>(
      `/api/admin/chat${archived ? '?archived=1' : ''}`,
    );
    setThreads(result.threads);
  }, [archived]);
  const loadThread = useCallback(async (id: string) => {
    if (!id) return setDetail(null);
    setDetail(await api<Detail>(`/api/admin/chat?id=${encodeURIComponent(id)}`));
  }, []);

  useEffect(() => {
    let stopped = false;
    let timer = 0;
    const tick = async () => {
      if (!document.hidden) {
        try {
          await loadList();
          if (selected) await loadThread(selected);
          setError('');
          onUnreadChange?.();
        } catch (failure) {
          if (!stopped)
            setError(failure instanceof Error ? failure.message : 'Không tải được tin nhắn.');
        }
      }
      if (!stopped) timer = window.setTimeout(tick, POLL);
    };
    void tick();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [loadList, loadThread, selected, onUnreadChange]);

  useEffect(() => {
    messages.current?.scrollTo({ top: messages.current.scrollHeight });
  }, [detail?.id, detail?.messages.length]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = reply.trim();
    if (!body || !detail || sending) return;
    setSending(true);
    try {
      await api('/api/admin/chat', { action: 'send', id: detail.id, body });
      setReply('');
      await loadThread(detail.id);
      await loadList();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Chưa gửi được.');
    } finally {
      setSending(false);
    }
  }

  const unreadTotal = threads?.reduce((sum, t) => sum + (t.unread ? 1 : 0), 0) || 0;
  return (
    <section className="p-stack guest-chat" aria-label="Tin nhắn khách">
      <div className="p-section-head">
        <div>
          <h1>Tin nhắn khách</h1>
          <p>
            Khách nhắn từ bong bóng chat trên website. Trả lời ở đây, khách sẽ thấy khi mở lại chat
            trên cùng trình duyệt.
            {unreadTotal ? ` · ${unreadTotal} cuộc trò chuyện chưa đọc` : ''}
          </p>
        </div>
        <div className="p-actions" role="group" aria-label="Lọc cuộc trò chuyện">
          <button
            type="button"
            className="p-button p-button--quiet"
            aria-pressed={!archived}
            onClick={() => {
              setArchived(false);
              setSelected('');
            }}
          >
            Đang mở
          </button>
          <button
            type="button"
            className="p-button p-button--quiet"
            aria-pressed={archived}
            onClick={() => {
              setArchived(true);
              setSelected('');
            }}
          >
            Đã lưu trữ
          </button>
        </div>
      </div>
      {error ? <Notice kind="error">{error}</Notice> : null}
      <div className="guest-chat-layout" data-open={selected ? 'thread' : 'list'}>
        <div className="guest-chat-list" role="list">
          {threads === null ? (
            <p className="guest-chat-muted">Đang tải…</p>
          ) : threads.length ? (
            threads.map((t) => (
              <button
                key={t.id}
                type="button"
                role="listitem"
                className="guest-chat-item"
                aria-current={t.id === selected ? 'true' : undefined}
                data-unread={t.unread ? 'true' : undefined}
                onClick={() => setSelected(t.id)}
              >
                <span className="guest-chat-item-head">
                  <strong>{t.name}</strong>
                  <time dateTime={t.last_message_at}>{when(t.last_message_at)}</time>
                </span>
                <span className="guest-chat-item-preview">
                  {t.last ? `${t.last.sender === 'admin' ? 'Bạn: ' : ''}${t.last.body}` : ''}
                </span>
                {t.unread ? <b aria-label={`${t.unread} tin chưa đọc`}>{t.unread}</b> : null}
              </button>
            ))
          ) : (
            <Empty title={archived ? 'Chưa có cuộc trò chuyện lưu trữ' : 'Chưa có tin nhắn'}>
              Khi khách nhắn từ website, cuộc trò chuyện sẽ hiện ở đây.
            </Empty>
          )}
        </div>
        <div className="guest-chat-thread">
          {detail && detail.id === selected ? (
            <>
              <header className="guest-chat-thread-head">
                <button
                  type="button"
                  className="p-button p-button--quiet guest-chat-back"
                  onClick={() => setSelected('')}
                >
                  ← Danh sách
                </button>
                <div>
                  <h2>{detail.name}</h2>
                  <p>
                    {detail.contact || 'Không để lại liên hệ'}
                    {detail.page ? ` · nhắn từ ${detail.page}` : ''}
                  </p>
                </div>
                <div className="p-actions">
                  <ActionButton
                    onClick={async () => {
                      await api('/api/admin/chat', {
                        action: 'archive',
                        id: detail.id,
                        archived: !detail.archived,
                      });
                      setSelected('');
                      await loadList();
                    }}
                  >
                    {detail.archived ? 'Mở lại' : 'Lưu trữ'}
                  </ActionButton>
                  <ActionButton
                    danger
                    onClick={async () => {
                      if (
                        !confirm(
                          `Xoá vĩnh viễn cuộc trò chuyện với ${detail.name}? Không thể khôi phục.`,
                        )
                      )
                        return;
                      await api('/api/admin/chat', { action: 'delete', id: detail.id });
                      setSelected('');
                      await loadList();
                    }}
                  >
                    Xoá
                  </ActionButton>
                </div>
              </header>
              <div className="guest-chat-messages" ref={messages} aria-live="polite">
                {detail.messages.map((m) => (
                  <p key={m.id} className={`guest-chat-message guest-chat-message--${m.sender}`}>
                    {m.body}
                    <time dateTime={m.created_at}>{when(m.created_at)}</time>
                  </p>
                ))}
              </div>
              <form className="guest-chat-reply" onSubmit={send}>
                <textarea
                  value={reply}
                  maxLength={2000}
                  rows={2}
                  placeholder={`Trả lời ${detail.name}…`}
                  aria-label="Nội dung trả lời"
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                />
                <button className="p-button" type="submit" disabled={sending || !reply.trim()}>
                  Gửi
                </button>
              </form>
              <p className="guest-chat-muted">
                {detail.guest_read_at
                  ? `Khách mở chat lần cuối lúc ${when(detail.guest_read_at)}.`
                  : 'Khách chưa mở lại chat.'}{' '}
                Enter để gửi, Shift + Enter để xuống dòng.
              </p>
            </>
          ) : (
            <p className="guest-chat-muted guest-chat-placeholder">
              Chọn một cuộc trò chuyện để đọc và trả lời.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
