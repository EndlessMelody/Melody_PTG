import { useEffect, useRef, useState } from 'react';
import { api } from './ui';
import StudioIcon from './StudioIcon';
type Result = {
  kind: 'booking' | 'customer' | 'inquiry';
  id: string;
  title: string;
  subtitle: string;
};
export default function AdminSearch() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState(''),
    [results, setResults] = useState<Result[]>([]),
    [status, setStatus] = useState('Nhập ít nhất 2 ký tự.');
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        dialog.current?.showModal();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    let cancelled = false;
    if (q.trim().length < 2) {
      setResults([]);
      setStatus('Nhập ít nhất 2 ký tự.');
      return;
    }
    setStatus('Đang tìm…');
    const timer = setTimeout(() => {
      api<Result[]>(`/api/admin/search?q=${encodeURIComponent(q)}`)
        .then((r) => {
          if (!cancelled) {
            setResults(r);
            setStatus(r.length ? `${r.length} kết quả` : 'Chưa tìm thấy kết quả phù hợp.');
          }
        })
        .catch((e) => {
          if (!cancelled) setStatus(e.message);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q]);
  return (
    <>
      <button
        type="button"
        className="p-button p-button--quiet p-search-trigger"
        aria-label="Tìm nhanh"
        onClick={() => {
          dialog.current?.showModal();
          input.current?.focus();
        }}
      >
        <StudioIcon name="search" size={18} /> Tìm nhanh <kbd>Ctrl / ⌘ K</kbd>
      </button>
      <dialog
        ref={dialog}
        className="p-command-dialog"
        aria-label="Tìm kiếm toàn bộ bàn làm việc"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="p-section-head">
          <h2>Tìm nhanh</h2>
          <button className="p-button p-button--quiet" onClick={() => dialog.current?.close()}>
            Đóng
          </button>
        </div>
        <label className="p-field">
          <span>Tên, mã booking, concept hoặc liên hệ</span>
          <input
            ref={input}
            type="search"
            value={q}
            maxLength={150}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                dialog.current?.querySelector<HTMLAnchorElement>('.p-search-result')?.focus();
              }
            }}
          />
        </label>
        <p role="status">{status}</p>
        {(['booking', 'customer', 'inquiry'] as const).map((kind) => (
          <section key={kind}>
            {results.some((r) => r.kind === kind) ? (
              <h3>
                {kind === 'booking' ? 'Booking' : kind === 'customer' ? 'Khách hàng' : 'Yêu cầu'}
              </h3>
            ) : null}
            {results
              .filter((r) => r.kind === kind)
              .map((r) => (
                <a
                  key={r.id}
                  className="p-search-result"
                  href={`/admin/?view=${kind === 'booking' ? 'bookings' : kind === 'customer' ? 'customers' : 'inquiries'}&${kind === 'booking' ? 'booking' : kind === 'customer' ? 'customer' : 'inquiry'}=${r.id}&q=${kind === 'booking' ? '' : encodeURIComponent(r.title)}`}
                  onClick={() => dialog.current?.close()}
                >
                  <strong>{r.title}</strong>
                  <small>{r.subtitle}</small>
                </a>
              ))}
          </section>
        ))}
      </dialog>
    </>
  );
}
