// The round chat bubble on the public site. A guest writes to Melody; replies come from
// Studio → Tin nhắn khách. The conversation is tied to an HttpOnly cookie on this browser.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { t } from '../lib/i18n';

type Message = { id: number; sender: 'guest' | 'admin'; body: string; created_at: string };
type State = { started: boolean; name?: string; messages?: Message[]; unread?: boolean };

const STARTED_KEY = 'melody-chat-started';
const OPEN_POLL = 4000;
const IDLE_POLL = 60000;

function rememberStarted() {
  try {
    localStorage.setItem(STARTED_KEY, '1');
  } catch {
    /* private mode: the badge simply waits for the panel to open */
  }
}
function wasStarted() {
  try {
    return localStorage.getItem(STARTED_KEY) === '1';
  } catch {
    return false;
  }
}
const time = (iso: string) =>
  new Date(iso).toLocaleTimeString(document.documentElement.lang === 'en' ? 'en-GB' : 'vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || t('Chưa gửi được. Vui lòng thử lại.'));
  return data as T;
}

export default function ChatBubble() {
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const [name, setName] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [unread, setUnread] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const lastId = useRef(0);

  const load = useCallback(async () => {
    const state = await request<State>(`/api/public/chat?after=${lastId.current}`);
    setStarted(state.started);
    if (!state.started) return;
    rememberStarted();
    setName(state.name || '');
    setUnread(false);
    const fresh = state.messages || [];
    if (fresh.length) {
      lastId.current = fresh[fresh.length - 1]!.id;
      setMessages((current) => [
        ...current,
        ...fresh.filter((m) => !current.some((c) => c.id === m.id)),
      ]);
    }
  }, []);

  // While open: poll often. While closed: peek now and then for the unread dot.
  useEffect(() => {
    let timer = 0;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      if (!document.hidden) {
        try {
          if (open) await load();
          else if (wasStarted()) {
            const peek = await request<State>('/api/public/chat?peek=1');
            setUnread(!!peek.unread);
          }
        } catch {
          /* offline or rate limited: try again on the next tick */
        }
      }
      if (!stopped) timer = window.setTimeout(tick, open ? OPEN_POLL : IDLE_POLL);
    };
    void tick();
    const wake = () => {
      if (!document.hidden) {
        window.clearTimeout(timer);
        void tick();
      }
    };
    document.addEventListener('visibilitychange', wake);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [open, load]);

  useEffect(() => {
    if (open) list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [open, messages.length]);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const close = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open, started]);

  async function send(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const form = event?.currentTarget;
    const body = draft.trim();
    if (!body || sending) return;
    const data = form ? new FormData(form) : null;
    setSending(true);
    setError('');
    try {
      await request('/api/public/chat', {
        method: 'POST',
        body: JSON.stringify({
          body,
          name: started ? undefined : String(data?.get('name') || '').trim(),
          contact: started ? undefined : String(data?.get('contact') || '').trim(),
          page: location.pathname,
          website: String(data?.get('website') || ''),
        }),
      });
      rememberStarted();
      setDraft('');
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('Chưa gửi được. Vui lòng thử lại.'));
    } finally {
      setSending(false);
    }
  }

  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="chat-bubble"
        aria-expanded={open}
        aria-controls="melody-chat"
        aria-label={unread ? t('Nhắn tin với Melody, có tin nhắn mới') : t('Nhắn tin với Melody')}
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {open ? (
            <path d="M6 6l12 12M18 6 6 18" />
          ) : (
            <path d="M12 3C6.5 3 2 7 2 12c0 2.4 1 4.6 2.8 6.2L4 22l4.2-2c1.2.4 2.5.6 3.8.6 5.5 0 10-4 10-9s-4.5-9-10-9Z" />
          )}
        </svg>
        {unread && !open ? <span className="chat-bubble-dot" aria-hidden="true" /> : null}
      </button>
      {open ? (
        <section
          id="melody-chat"
          className="chat-panel"
          role="dialog"
          aria-label={t('Nhắn tin với Melody')}
        >
          <header className="chat-panel-head">
            <span className="chat-panel-avatar" aria-hidden="true">
              M
            </span>
            <div>
              <h2>Melody</h2>
              <p>{t('Thường trả lời trong ngày')}</p>
            </div>
            <button
              type="button"
              className="chat-panel-close"
              aria-label={t('Đóng')}
              onClick={() => {
                setOpen(false);
                button.current?.focus();
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </header>
          <div className="chat-panel-messages" ref={list} aria-live="polite">
            <p className="chat-message chat-message--admin">
              {started && name
                ? `${t('Chào')} ${name}! ${t('Bạn cứ nhắn, Melody sẽ trả lời ở đây.')}`
                : t(
                    'Chào bạn! Bạn đang có ý tưởng gì cho buổi chụp? Cứ nhắn, Melody sẽ trả lời ở đây.',
                  )}
            </p>
            {messages.map((m) => (
              <p key={m.id} className={`chat-message chat-message--${m.sender}`}>
                {m.body}
                <time dateTime={m.created_at}>{time(m.created_at)}</time>
              </p>
            ))}
          </div>
          <form className="chat-panel-form" onSubmit={send}>
            {!started ? (
              <div className="chat-panel-intro">
                <label>
                  <span>{t('Tên của bạn')}</span>
                  <input name="name" required maxLength={80} autoComplete="name" />
                </label>
                <label>
                  <span>{t('Facebook, Zalo hoặc email (không bắt buộc)')}</span>
                  <input name="contact" maxLength={200} />
                </label>
                <input
                  className="chat-panel-trap"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                />
              </div>
            ) : null}
            {error ? (
              <p className="chat-panel-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="chat-panel-compose">
              <textarea
                ref={input}
                rows={1}
                maxLength={2000}
                value={draft}
                placeholder={t('Nhập tin nhắn…')}
                aria-label={t('Tin nhắn')}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKey}
              />
              <button type="submit" disabled={sending || !draft.trim()} aria-label={t('Gửi')}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 11 21 3l-8 18-2-8-8-2Z" />
                </svg>
              </button>
            </div>
            {!started ? (
              <p className="chat-panel-note">
                {t('Cuộc trò chuyện được lưu trên trình duyệt này để bạn quay lại đọc trả lời.')}
              </p>
            ) : null}
          </form>
        </section>
      ) : null}
    </>
  );
}
