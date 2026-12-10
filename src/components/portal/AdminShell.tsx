import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import AdminSearch from './AdminSearch';
import StudioIcon from './StudioIcon';
import { ActionButton } from './ui';
import {
  WorkspaceContext,
  WorkspaceSettings,
  useWorkspacePreferences,
} from './WorkspacePreferences';
import StudioDialog from './StudioDialog';
import StudioNotifications from './StudioNotifications';
import type { StudioInbox } from '../../lib/portal/studio';
export const studioNavigation = [
  { label: 'Tổng quan', items: [['dashboard', 'Hôm nay']] },
  {
    label: 'Điều hành',
    items: [
      ['calendar', 'Lịch chụp'],
      ['reports', 'Thu nhập & chi phí'],
      ['inbox', 'Inbox'],
      ['chat', 'Tin nhắn khách'],
    ],
  },
  {
    label: 'Workspace',
    items: [
      ['workspace', 'Hồ sơ công việc'],
      ['customers', 'Khách hàng'],
    ],
  },
  {
    label: 'Promotion',
    items: [
      ['content', 'Website'],
      ['campaigns', 'Campaign'],
      ['facebook', 'Bài Facebook'],
    ],
  },
];
const titles: Record<string, string> = {
  workspace: 'Hồ sơ công việc',
  campaigns: 'Campaign',
  facebook: 'Bài Facebook',
  dashboard: 'Hôm nay',
  inbox: 'Inbox',
  chat: 'Tin nhắn khách',
  inquiries: 'Yêu cầu mới',
  bookings: 'Booking',
  calendar: 'Lịch chụp',
  customers: 'Khách hàng',
  reports: 'Thu nhập & chi phí',
  content: 'Nội dung website',
  settings: 'Cài đặt & nhật ký',
};
/** Unread guest conversations, refreshed every 30 s and whenever Tin nhắn khách reads one. */
function useChatUnread() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let stopped = false;
    let timer = 0;
    const load = async () => {
      window.clearTimeout(timer);
      if (!document.hidden) {
        try {
          const response = await fetch('/api/admin/chat?unread=1', { credentials: 'same-origin' });
          if (response.ok && !stopped) setCount(Number((await response.json()).unread) || 0);
        } catch {
          /* keep the last count */
        }
      }
      if (!stopped) timer = window.setTimeout(load, 30000);
    };
    void load();
    const refresh = () => void load();
    window.addEventListener('melody:chat-read', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.removeEventListener('melody:chat-read', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return count;
}
export default function AdminShell({
  children,
  view,
  bookingName,
  pending,
  inbox,
  refresh,
  navigate,
  logout,
}: {
  children: ReactNode;
  view: string;
  bookingName?: string;
  pending?: number;
  inbox: StudioInbox | null;
  refresh: () => Promise<void>;
  navigate: (href: string) => Promise<void>;
  logout: () => Promise<void>;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [utility, setUtility] = useState<'workspace' | 'notifications' | null>(null);
  const chatUnread = useChatUnread();
  const workspace = useWorkspacePreferences();
  const { preferences } = workspace;
  const menu = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (menuOpen) menu.current?.showModal();
    else if (menu.current?.open) menu.current.close();
  }, [menuOpen]);
  useEffect(() => {
    const query = matchMedia('(min-width: 768px)');
    const close = () => {
      if (query.matches) setMenuOpen(false);
    };
    query.addEventListener('change', close);
    return () => query.removeEventListener('change', close);
  }, []);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (
        document.querySelector(
          '.studio-shell form[data-studio-dirty="true"], .studio-shell form[data-studio-pending="true"]',
        )
      )
        event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  function navigation() {
    return (
      <>
        <div className="studio-brand-row">
          <a className="studio-brand" href="/admin/" aria-label="Melody — Hôm nay">
            <img src="/brand/melody-logo.png" alt="Melody" width="108" height="36" />
            <span>STUDIO DESK</span>
          </a>
        </div>
        <nav className="studio-nav" aria-label="Điều hướng quản trị">
          {studioNavigation.map((group) => (
            <div className="studio-nav-group" key={group.label}>
              <p>{group.label}</p>
              {group.items.map(([id, label]) => (
                <a
                  key={id}
                  href={`/admin/?view=${id}`}
                  title={label}
                  aria-label={label}
                  aria-current={
                    view === id ||
                    (id === 'inbox' && view === 'inquiries') ||
                    (id === 'workspace' && view === 'bookings')
                      ? 'page'
                      : undefined
                  }
                >
                  <StudioIcon name={id!} />
                  <span>{label}</span>
                  {id === 'inbox' && !!pending ? <b>{pending > 99 ? '99+' : pending}</b> : null}
                  {id === 'chat' && !!chatUnread ? (
                    <b aria-label={`${chatUnread} cuộc trò chuyện chưa đọc`}>
                      {chatUnread > 99 ? '99+' : chatUnread}
                    </b>
                  ) : null}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="studio-sidebar-footer">
          <a
            className="studio-settings-link"
            href="/admin/?view=settings"
            aria-label="Cài đặt & nhật ký"
            title="Cài đặt & nhật ký"
            aria-current={view === 'settings' ? 'page' : undefined}
          >
            <StudioIcon name="settings" />
            <span>Cài đặt & nhật ký</span>
          </a>
          <a href="/" target="_blank" rel="noopener noreferrer" title="Xem website">
            <StudioIcon name="external" size={18} />
            <span>Xem website</span>
          </a>
          <div className="studio-account">
            <span className="p-avatar" aria-hidden="true">
              M
            </span>
            <span>
              <strong>Melody</strong>
              <small>Không gian cá nhân</small>
            </span>
            <ActionButton
              className="studio-logout"
              onClick={logout}
              aria-label="Đăng xuất"
              title="Đăng xuất"
            >
              <StudioIcon name="logout" size={18} />
            </ActionButton>
          </div>
        </div>
      </>
    );
  }
  return (
    <div
      className="p-admin-shell studio-shell"
      data-collapsed={preferences.collapsed}
      data-density={preferences.density}
      data-background={!!preferences.background}
      style={
        {
          '--studio-background': preferences.background
            ? `url("${preferences.background}")`
            : 'none',
          '--studio-shade': `${preferences.shade}%`,
          '--studio-blur': `${preferences.blur}px`,
        } as CSSProperties
      }
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]');
        if (!link || link.target || link.hasAttribute('download')) return;
        const url = new URL(link.href);
        if (url.origin === location.origin && url.pathname === '/admin/') {
          event.preventDefault();
          void navigate(url.href).then(() => {
            setMenuOpen(false);
            setUtility(null);
          });
        }
      }}
    >
      <WorkspaceContext.Provider value={workspace}>
        <div className="studio-backdrop" aria-hidden="true" />
        <aside className="p-sidebar studio-sidebar" id="studio-sidebar">
          {navigation()}
        </aside>
        <dialog
          className="studio-mobile-menu"
          ref={menu}
          aria-label="Điều hướng studio"
          onCancel={() => setMenuOpen(false)}
          onClose={() => {
            setMenuOpen(false);
            opener.current?.focus({ preventScroll: true });
          }}
        >
          <button
            type="button"
            className="studio-menu-close"
            aria-label="Đóng điều hướng"
            onClick={() => setMenuOpen(false)}
          >
            <StudioIcon name="close" />
          </button>
          {menuOpen ? navigation() : null}
        </dialog>
        <div className="p-admin-body">
          <header className="p-topbar studio-topbar">
            <div className="studio-breadcrumb">
              <button
                type="button"
                className="studio-icon-button studio-sidebar-toggle"
                aria-controls="studio-sidebar"
                aria-expanded={!preferences.collapsed}
                aria-label={preferences.collapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
                title={preferences.collapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
                onClick={() =>
                  workspace.update((current) => ({ ...current, collapsed: !current.collapsed }))
                }
              >
                <StudioIcon name={preferences.collapsed ? 'expand' : 'collapse'} />
              </button>
              <button
                type="button"
                className="studio-menu-open"
                ref={opener}
                aria-label="Mở điều hướng studio"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <StudioIcon name="menu" />
              </button>
              <a href={`/admin/?view=${view === 'inquiries' ? 'inbox' : view}`}>
                {view === 'inquiries' ? 'Hộp việc' : titles[view] || 'Hôm nay'}
              </a>
              {bookingName ? (
                <>
                  <span aria-hidden="true">/</span>
                  <strong>{bookingName}</strong>
                </>
              ) : null}
            </div>
            <div className="studio-top-actions">
              <AdminSearch />
              <button
                type="button"
                className="studio-icon-button studio-notification-trigger"
                aria-label={`Thông báo${pending ? ` · ${pending} việc đang chờ` : ''}`}
                title="Thông báo"
                aria-haspopup="dialog"
                onClick={() => setUtility('notifications')}
              >
                <StudioIcon name="bell" />
                {pending ? <b>{pending > 99 ? '99+' : pending}</b> : null}
              </button>
              <button
                type="button"
                className="studio-icon-button"
                aria-label="Tùy chỉnh workspace"
                title="Tùy chỉnh workspace"
                aria-haspopup="dialog"
                onClick={() => setUtility('workspace')}
              >
                <StudioIcon name="palette" />
              </button>
              <a
                className="p-button studio-create"
                href="/admin/?view=bookings&create=1"
                aria-label="Tạo booking"
              >
                <StudioIcon name="plus" size={18} />
                <span>Tạo booking</span>
              </a>
            </div>
          </header>
          {children}
        </div>
        {utility ? (
          <StudioDialog
            title={utility === 'workspace' ? 'Tùy chỉnh workspace' : 'Thông báo'}
            close={() => setUtility(null)}
          >
            {utility === 'workspace' ? (
              <WorkspaceSettings workspace={workspace} />
            ) : (
              <StudioNotifications inbox={inbox} refresh={refresh} />
            )}
          </StudioDialog>
        ) : null}
      </WorkspaceContext.Provider>
    </div>
  );
}
