import { useCallback, useEffect, useRef, useState } from 'react';
import type { BookingDetail, PromotionContent } from '../../lib/portal/types';
import type { Action } from '../../lib/portal/validation';
import { api, ActionButton, Notice } from './ui';
import { clearDrafts } from '../../lib/portal/draft-storage';
import BookingWorkspace from './BookingWorkspace';
import { flushDrafts } from './useAutosave';
import AccountPanel, { type AccountData } from './AccountPanel';
type ClientData = BookingDetail & { preparation: string[]; payment: PromotionContent['settings'] };
export default function ClientApp() {
  const [data, setData] = useState<ClientData | null>(null),
    [account, setAccount] = useState<AccountData | null>(null),
    [showAccount, setShowAccount] = useState(false),
    [error, setError] = useState('');
  const requestVersion = useRef(0);
  useEffect(() => {
    document.querySelector('.p-client-main')?.scrollTo({ top: 0, behavior: 'instant' });
  }, [showAccount]);
  const refresh = useCallback(async () => {
    const version = ++requestVersion.current,
      url = new URL(location.href);
    try {
      const info = await api<AccountData>('/api/client/account');
      if (version !== requestVersion.current) return;
      setAccount(info);
      const id = url.searchParams.get('booking') || info.active_booking;
      if (!id) {
        setData(null);
        setShowAccount(true);
        setError('');
        return;
      }
      const detail = await api<ClientData>(`/api/client/data?booking=${id}`);
      if (version !== requestVersion.current) return;
      setData(detail);
      setError('');
      if (!url.searchParams.has('booking')) {
        url.searchParams.set('booking', id);
        history.replaceState({}, '', url);
      }
    } catch (e) {
      if (version !== requestVersion.current) return;
      setData(null);
      throw e;
    }
  }, []);
  useEffect(() => {
    setShowAccount(new URLSearchParams(location.search).get('view') === 'account');
    void refresh().catch((e) => setError(e.message));
  }, [refresh]);
  useEffect(() => {
    const read = () => {
      setShowAccount(new URLSearchParams(location.search).get('view') === 'account');
      void refresh().catch((e) => setError(e.message));
    };
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [refresh]);
  async function command(action: Action, body: unknown = {}) {
    const result = await api('/api/client/command', {
      action,
      bookingId: data?.booking.id,
      data: body,
    });
    await refresh();
    return result;
  }
  async function selectBooking(id: string) {
    await flushDrafts();
    await api('/api/client/account/select', { bookingId: id });
    const url = new URL(location.href);
    url.searchParams.set('booking', id);
    url.searchParams.delete('view');
    url.searchParams.set('tab', 'overview');
    history.pushState({}, '', url);
    await refresh();
    setShowAccount(false);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  return (
    <div className="p-client-shell">
      <header className="p-client-top">
        <a href="/" className="p-wordmark">
          melody<span>YOUR SESSION</span>
        </a>
        <div>
          <a href="/guide/">Hướng dẫn</a>
          <ActionButton
            onClick={async () => {
              await flushDrafts();
              const next = !showAccount;
              setShowAccount(next);
              const url = new URL(location.href);
              if (next) url.searchParams.set('view', 'account');
              else url.searchParams.delete('view');
              history.pushState({}, '', url);
            }}
          >
            {showAccount && data ? 'Về buổi chụp' : 'Hồ sơ của tôi'}
          </ActionButton>
          <ActionButton
            onClick={async () => {
              await flushDrafts();
              await api('/api/client/logout', {});
              await clearDrafts().catch(() => {});
              window.location.assign('/client/login/');
            }}
          >
            Đăng xuất
          </ActionButton>
        </div>
      </header>
      <main id="portal-main" className="p-client-main">
        {error ? (
          <Notice kind="error">
            {error} <a href="/client/login/">Đăng nhập lại</a>{' '}
            <ActionButton onClick={refresh}>Thử lại</ActionButton>
          </Notice>
        ) : null}
        {showAccount && account ? (
          <AccountPanel data={account} onSelect={selectBooking} refresh={refresh} />
        ) : data ? (
          <BookingWorkspace
            key={`${data.booking.id}:${data.draft_scope}`}
            detail={data}
            admin={false}
            command={command}
            refresh={refresh}
            preparation={data.preparation}
            payment={data.payment}
          />
        ) : account ? (
          <AccountPanel data={account} onSelect={selectBooking} refresh={refresh} />
        ) : !error ? (
          <div className="p-loading" role="status">
            Đang mở câu chuyện của bạn…
          </div>
        ) : null}
      </main>
      <footer className="p-client-footer">
        MELODY VISUAL WORK <span>Light. Character. Feeling.</span>
      </footer>
    </div>
  );
}
