import GuestChatDesk from './GuestChatDesk';
import AdminShell from './AdminShell';
import StudioDashboard from './StudioDashboard';
import { BookingTable, CreateBooking, Calendar } from './AdminViews';
import WorkGrid, { WorkPreview } from './WorkGrid';
import FinanceDesk from './FinanceDesk';
import { CampaignDesk, FacebookDesk } from './PromotionDesk';
import AssistantDesk from './AssistantDesk';
import DriveStorageSettings from './DriveStorageSettings';
import { bookingMatchesQueue, queueLabels, type StudioInbox } from '../../lib/portal/studio';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Action } from '../../lib/portal/validation';
import { defaultContent } from '../../lib/portal/defaults';
import {
  dateTime,
  statusLabels,
  type AdminOverview,
  type BookingDetail,
} from '../../lib/portal/types';
import { ActionButton, CopyButton, Empty, Field, Form, Notice, api, value } from './ui';
import BookingWorkspace from './BookingWorkspace';
import ContentEditor from './ContentEditor';
import BookingBoard from './BookingBoard';
import AdminInbox from './AdminInbox';
import MoodboardSummary from './MoodboardSummary';
import { prepareStudioNavigation } from './studio-navigation';
import { clearDrafts } from '../../lib/portal/draft-storage';
const bookingHref = (id: string) => `/admin/?view=bookings&booking=${id}`;

const announceChatRead = () => window.dispatchEvent(new Event('melody:chat-read'));
export default function AdminApp({
  view: initialView = 'dashboard',
  bookingId: initialBookingId,
}: {
  view?: string;
  bookingId?: string;
}) {
  const [view, setView] = useState(initialView);
  const [bookingId, setBookingId] = useState(initialBookingId);
  const [layout, setLayout] = useState('table');
  const [requestStatus, setRequestStatus] = useState('all');
  const lastUrl = useRef('');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [detail, setDetail] = useState<BookingDetail | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [create, setCreate] = useState(false);
  const [queue, setQueue] = useState('');
  const [inboxKind, setInboxKind] = useState('');
  const [inbox, setInbox] = useState<StudioInbox | null>(null);
  const [updatedAt, setUpdatedAt] = useState(0);
  const requestVersion = useRef(0);
  const listLocation = useRef({ href: '/admin/?view=bookings', scroll: 0, booking: '' });
  const restoreList = useRef(false);
  const [credentials, setCredentials] = useState<{
    id: string;
    code: string;
    access: string;
  } | null>(null);
  const refresh = useCallback(async () => {
    const version = ++requestVersion.current;
    const [o, d, pending] = await Promise.all([
      api<AdminOverview>('/api/admin/data'),
      bookingId
        ? api<BookingDetail>(`/api/admin/data?booking=${bookingId}`)
        : Promise.resolve(null),
      api<StudioInbox>('/api/admin/inbox').catch(() => null),
    ]);
    if (version !== requestVersion.current) return;
    setOverview(o);
    setDetail(d);
    setInbox(pending);
    setUpdatedAt(Date.now());
    setError('');
  }, [bookingId]);
  useEffect(() => {
    refresh().catch((e) => setError(e.message));
  }, [refresh]);
  useEffect(() => {
    const update = () => {
      if (
        document.visibilityState === 'visible' &&
        !document.querySelector(
          '.studio-shell form[data-studio-dirty="true"], .studio-shell form[data-studio-pending="true"]',
        )
      )
        void refresh().catch(() => {});
    };
    const timer = setInterval(update, 30000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [refresh]);
  function readUrl(url: URL) {
    lastUrl.current = url.href;
    setView(url.searchParams.get('view') || 'dashboard');
    setBookingId(url.searchParams.get('booking') || undefined);
    setSearch(url.searchParams.get('q') || '');
    setStatus(url.searchParams.get('status') || 'all');
    setLayout(url.searchParams.get('layout') || 'table');
    setRequestStatus(url.searchParams.get('requestStatus') || 'all');
    setQueue(
      queueLabels[url.searchParams.get('queue') || ''] ? url.searchParams.get('queue')! : '',
    );
    setInboxKind(url.searchParams.get('kind') || '');
    setCreate(url.searchParams.has('create'));
    setDetail((current) =>
      current?.booking.id === url.searchParams.get('booking') ? current : null,
    );
    window.dispatchEvent(new Event('melody:studio-location'));
  }
  async function prepareTarget(url: URL) {
    await prepareStudioNavigation();
    const id = url.searchParams.get('booking');
    if (id && new URL(lastUrl.current || location.href).searchParams.get('booking') === id)
      setDetail(await api<BookingDetail>(`/api/admin/data?booking=${encodeURIComponent(id)}`));
  }
  useEffect(() => {
    readUrl(new URL(location.href));
    const read = async () => {
      const target = new URL(location.href),
        previous = lastUrl.current;
      try {
        await prepareTarget(target);
        if (new URL(previous).searchParams.get('booking') !== target.searchParams.get('booking'))
          await clearDrafts().catch(() => {});
        if (
          !target.searchParams.has('booking') &&
          new URL(previous).searchParams.has('booking') &&
          ['bookings', 'workspace'].includes(target.searchParams.get('view') || '')
        )
          restoreList.current = true;
        readUrl(target);
      } catch (e) {
        history.pushState({}, '', previous);
        setError(e instanceof Error ? e.message : 'Hãy lưu thay đổi trước khi chuyển trang.');
      }
    };
    window.addEventListener('popstate', read);
    const rememberTab = () => {
      lastUrl.current = location.href;
    };
    window.addEventListener('melody:studio-tab', rememberTab);
    return () => {
      window.removeEventListener('popstate', read);
      window.removeEventListener('melody:studio-tab', rememberTab);
    };
  }, []);
  async function navigate(href: string) {
    const url = new URL(href, location.origin),
      current = new URL(location.href);
    if (view === 'bookings' && url.searchParams.get('view') === 'bookings')
      for (const key of ['q', 'status', 'layout', 'queue'])
        if (!url.searchParams.has(key) && current.searchParams.has(key))
          url.searchParams.set(key, current.searchParams.get(key)!);
    try {
      await prepareTarget(url);
      if (['bookings', 'workspace'].includes(view) && !bookingId && url.searchParams.has('booking'))
        listLocation.current = {
          href: current.pathname + current.search,
          scroll: window.scrollY,
          booking: url.searchParams.get('booking')!,
        };
      if (bookingId !== (url.searchParams.get('booking') || undefined))
        await clearDrafts().catch(() => {});
      history.pushState({}, '', url);
      readUrl(url);
      setError('');
      if (
        !restoreList.current &&
        !(view === 'workspace' && url.searchParams.get('view') === 'workspace')
      )
        window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (e) {
      restoreList.current = false;
      setError(e instanceof Error ? e.message : 'Hãy lưu thay đổi trước khi chuyển trang.');
    }
  }
  async function closeBooking() {
    restoreList.current = true;
    await navigate(listLocation.current.href);
  }
  async function closeWorkPreview() {
    await prepareStudioNavigation();
    const url = new URL(location.href);
    url.searchParams.delete('booking');
    url.searchParams.delete('panel');
    restoreList.current = true;
    await navigate(url.href);
  }
  useEffect(() => {
    if (!['bookings', 'workspace'].includes(view) || bookingId || !overview || !restoreList.current)
      return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: listLocation.current.scroll, behavior: 'instant' });
      document
        .querySelector<HTMLAnchorElement>(`[data-booking-link="${listLocation.current.booking}"]`)
        ?.focus({ preventScroll: true });
      restoreList.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [view, bookingId, overview]);
  function updateFilter(key: string, next: string) {
    const url = new URL(location.href);
    url.searchParams.set(key, next);
    if (key === 'status') url.searchParams.delete('unlocked');
    history.replaceState({}, '', url);
    lastUrl.current = url.href;
  }
  async function command(action: Action, data: unknown = {}, id?: string) {
    const result = await api<{ id?: string; code?: string; access?: string }>(
      '/api/admin/command',
      { action, data, ...(id ? { bookingId: id } : {}) },
    );
    if (result.access)
      setCredentials({
        id: result.id || detail!.booking.id,
        code: result.code || detail!.booking.code,
        access: result.access,
      });
    await refresh();
    return result;
  }
  const content = overview?.published || defaultContent();
  const filtered = (overview?.bookings || []).filter(
    (b) =>
      (status === 'all' || b.status === status) &&
      bookingMatchesQueue(b, queue, updatedAt || Date.now()) &&
      !(
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('unlocked') === '1' &&
        b.selection_locked
      ) &&
      `${b.name} ${b.code} ${b.concept} ${b.contact}`
        .toLocaleLowerCase('vi')
        .includes(search.toLocaleLowerCase('vi')),
  );
  return (
    <AdminShell
      view={view}
      bookingName={
        bookingId && detail?.booking.id === bookingId
          ? detail.booking.concept || detail.booking.name
          : undefined
      }
      pending={inbox?.total}
      inbox={inbox}
      refresh={refresh}
      navigate={navigate}
      logout={async () => {
        await prepareStudioNavigation();
        await api('/api/admin/logout', {});
        await clearDrafts().catch(() => {});
        window.location.assign('/admin/login/');
      }}
    >
      <main className="p-admin-main" id="portal-main">
        {error ? (
          <Notice kind="error">
            {error} <ActionButton onClick={refresh}>Thử lại</ActionButton>{' '}
            <a href="/admin/login/">Đăng nhập lại</a>
          </Notice>
        ) : null}
        {!overview && !error ? (
          <div className="p-loading" role="status">
            Đang chuẩn bị bàn làm việc…
          </div>
        ) : null}
        {credentials ? (
          <section className="p-credential" aria-label="Thông tin truy cập mới">
            <div>
              <h3>Mã truy cập chỉ hiển thị lần này</h3>
              <p>
                Gửi riêng cho khách qua kênh đã trao đổi. Đổi mã sẽ thu hồi các phiên đang đăng
                nhập.
              </p>
              <dl>
                <dt>Mã booking</dt>
                <dd>{credentials.code}</dd>
                <dt>Mã truy cập</dt>
                <dd>
                  <code>{credentials.access}</code>
                </dd>
              </dl>
            </div>
            <div className="p-actions">
              <CopyButton
                label="Sao chép thông tin gửi khách"
                text={`Booking Melody: ${credentials.code}\nMã truy cập: ${credentials.access}\nMở ${window.location.origin}/client/\nVui lòng giữ riêng thông tin này.`}
              />
              <a className="p-button p-button--quiet" href={bookingHref(credentials.id)}>
                Mở booking
              </a>
              <button
                className="p-button p-button--quiet"
                type="button"
                onClick={() => setCredentials(null)}
              >
                Tôi đã lưu mã
              </button>
            </div>
          </section>
        ) : null}
        {overview ? (
          <>
            {view === 'dashboard' ? (
              <StudioDashboard
                overview={overview}
                inbox={inbox}
                updatedAt={updatedAt}
                refresh={refresh}
              />
            ) : null}
            {view === 'chat' ? <GuestChatDesk onUnreadChange={announceChatRead} /> : null}
            {view === 'inbox' ? (
              <>
                <section className="p-card studio-inbox-facebook">
                  <div>
                    <p className="p-eyebrow">FACEBOOK PAGE</p>
                    <h2>Tiếp tục hội thoại với khách.</h2>
                    <p>
                      Inbox Facebook được xử lý trong Meta Business Suite. Các tin bên dưới là trao
                      đổi trong portal.
                    </p>
                  </div>
                  <a
                    className="p-button p-button--quiet"
                    href="https://business.facebook.com/latest/inbox/all"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Mở inbox Facebook ↗
                  </a>
                </section>
                <AdminInbox key={inboxKind} initialKind={inboxKind} />
              </>
            ) : null}
            {view === 'workspace' ? (
              <>
                <WorkGrid overview={overview} />
                {bookingId ? (
                  <WorkPreview
                    key={bookingId}
                    detail={detail?.booking.id === bookingId ? detail : null}
                    overview={overview}
                    close={closeWorkPreview}
                    command={command}
                  />
                ) : null}
              </>
            ) : null}
            {view === 'campaigns' ? <CampaignDesk overview={overview} command={command} /> : null}
            {view === 'facebook' ? <FacebookDesk overview={overview} command={command} /> : null}
            {view === 'bookings' && bookingId && (!detail || detail.booking.id !== bookingId) ? (
              <div className="studio-loading" role="status">
                Đang mở hồ sơ booking…
              </div>
            ) : null}
            {view === 'bookings' && detail && detail.booking.id === bookingId ? (
              <section className="studio-booking-page" key={bookingId}>
                <button
                  className="studio-back-link"
                  type="button"
                  onClick={() => {
                    void closeBooking();
                  }}
                >
                  ← Về danh sách booking
                </button>
                <BookingWorkspace
                  detail={detail}
                  admin
                  command={(a, d) => command(a, d, detail.booking.id)}
                  refresh={refresh}
                  preparation={content.preparation}
                  payment={content.settings}
                />
              </section>
            ) : null}
            {view === 'bookings' && !bookingId ? (
              <div className="p-stack">
                <div className="p-section-head">
                  <div>
                    <h1>Booking</h1>
                    <p>Từ lời hẹn đầu tiên đến bộ ảnh hoàn thiện.</p>
                  </div>
                </div>
                {create ||
                (typeof window !== 'undefined' &&
                  new URLSearchParams(window.location.search).has('create')) ? (
                  <section className="p-card">
                    <h3>Booking mới</h3>
                    <CreateBooking
                      overview={overview}
                      onCreate={(d) => command('booking_create', d)}
                    />
                  </section>
                ) : null}
                <section className="p-card">
                  {queue ? (
                    <div className="studio-queue-active">
                      <span>
                        <strong>{queueLabels[queue]}</strong> · {filtered.length} booking
                      </span>
                      <button
                        type="button"
                        className="p-button p-button--quiet"
                        onClick={() => {
                          setQueue('');
                          updateFilter('queue', '');
                        }}
                      >
                        Bỏ bộ lọc nhanh
                      </button>
                    </div>
                  ) : null}
                  <div className="p-form-grid">
                    <Field label="Tìm booking">
                      <input
                        type="search"
                        placeholder="Tên khách, mã booking, concept…"
                        value={search}
                        onChange={(e) => {
                          setSearch(e.target.value);
                          updateFilter('q', e.target.value);
                        }}
                      />
                    </Field>
                    <Field label="Tiến độ">
                      <select
                        value={status}
                        onChange={(e) => {
                          setStatus(e.target.value);
                          updateFilter('status', e.target.value);
                        }}
                      >
                        <option value="all">Tất cả trạng thái</option>
                        {Object.entries(statusLabels).map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="p-filter" role="group" aria-label="Cách xem booking">
                    {[
                      ['table', 'Danh sách'],
                      ['board', 'Bảng tiến độ'],
                    ].map(([id, label]) => (
                      <button
                        key={id}
                        aria-pressed={layout === id}
                        onClick={() => {
                          setLayout(id!);
                          updateFilter('layout', id!);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {layout === 'board' ? (
                    <BookingBoard bookings={filtered} />
                  ) : (
                    <BookingTable bookings={filtered} />
                  )}
                </section>
              </div>
            ) : null}
            {view === 'inquiries' ? (
              <div className="p-stack">
                <a className="studio-back-link" href="/admin/?view=inbox">
                  ← Hộp việc
                </a>
                <div>
                  <h1>Yêu cầu đặt chụp</h1>
                  <p>Tiếp nhận trước, rồi tạo booking và gửi mã truy cập riêng cho khách.</p>
                </div>
                <section className="p-card">
                  <Field label="Tìm yêu cầu">
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        updateFilter('q', e.target.value);
                      }}
                      placeholder="Tên, concept hoặc liên hệ…"
                    />
                  </Field>
                </section>
                <Field label="Trạng thái yêu cầu">
                  <select
                    value={requestStatus}
                    onChange={(e) => {
                      setRequestStatus(e.target.value);
                      updateFilter('requestStatus', e.target.value);
                    }}
                  >
                    <option value="all">Tất cả</option>
                    <option value="new">Mới</option>
                    <option value="contacted">Đang trao đổi</option>
                    <option value="converted">Đã tạo booking</option>
                    <option value="closed">Đã đóng</option>
                  </select>
                </Field>
                {overview.inquiries
                  .filter((r) => requestStatus === 'all' || r.status === requestStatus)
                  .filter((r) =>
                    `${r.name} ${r.contact} ${r.concept}`
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((r) => (
                    <section className="p-card" key={r.id}>
                      <MoodboardSummary board={r.moodboard} />
                      <div className="p-section-head">
                        <div>
                          <h3>{r.name}</h3>
                          <p>
                            {r.contact} · {r.channel} · {dateTime(r.created_at)}
                          </p>
                        </div>
                        <span className="p-badge">
                          {
                            {
                              new: 'Mới',
                              contacted: 'Đang trao đổi',
                              closed: 'Đã đóng',
                              converted: 'Đã tạo booking',
                            }[r.status]
                          }
                        </span>
                      </div>
                      <p className="p-prewrap">{r.concept || 'Cần tư vấn concept'}</p>
                      <p>
                        {r.mode || 'Cần tư vấn gói'} · {r.people} người ·{' '}
                        {r.preferred_date || 'Chưa chọn ngày'} ·{' '}
                        {r.location || 'Chưa chọn địa điểm'}
                      </p>
                      {r.reference ? (
                        <a href={r.reference} target="_blank" rel="noopener noreferrer">
                          Mở reference
                        </a>
                      ) : null}
                      {r.status !== 'converted' ? (
                        <>
                          <details>
                            <summary>Ghi chú & trạng thái yêu cầu</summary>
                            <Form
                              onSave={(f) =>
                                command('request_update', {
                                  id: r.id,
                                  status: value(f, 'status'),
                                  notes: value(f, 'notes'),
                                  source_post_id: value(f, 'source_post_id') || null,
                                })
                              }
                            >
                              <Field label="Trạng thái">
                                <select name="status" defaultValue={r.status}>
                                  <option value="new">Mới</option>
                                  <option value="contacted">Đang trao đổi</option>
                                  <option value="closed">Đã đóng</option>
                                </select>
                              </Field>
                              <Field label="Ghi chú nội bộ">
                                <textarea
                                  name="notes"
                                  maxLength={10000}
                                  defaultValue={r.notes}
                                  rows={2}
                                />
                              </Field>
                              <Field label="Bài Facebook của yêu cầu">
                                <select name="source_post_id" defaultValue={r.source_post_id || ''}>
                                  <option value="">Chưa gắn bài nguồn</option>
                                  {overview.studio?.posts.map((post) => (
                                    <option key={post.id} value={post.id}>
                                      {post.title}
                                    </option>
                                  ))}
                                </select>
                              </Field>
                            </Form>
                          </details>
                          <details>
                            <summary>Tạo booking từ yêu cầu</summary>
                            <CreateBooking
                              inquiry={r}
                              overview={overview}
                              onCreate={(d) => command('booking_create', d)}
                            />
                          </details>
                        </>
                      ) : null}
                    </section>
                  ))}
                {!overview.inquiries.length ? (
                  <Empty title="Chờ một câu chuyện mới từ khách." />
                ) : null}
              </div>
            ) : null}
            {view === 'calendar' ? <Calendar overview={overview} command={command} /> : null}
            {view === 'customers' ? (
              <div className="p-stack">
                <h1>Khách hàng</h1>
                <section className="p-card">
                  <Field label="Tìm khách">
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        updateFilter('q', e.target.value);
                      }}
                      placeholder="Tên hoặc thông tin liên hệ…"
                    />
                  </Field>
                  {overview.customers
                    .filter((c) =>
                      `${c.name} ${c.contact}`.toLowerCase().includes(search.toLowerCase()),
                    )
                    .map((c) => (
                      <details
                        className="p-customer"
                        key={c.id}
                        open={
                          typeof window !== 'undefined' &&
                          new URLSearchParams(location.search).get('customer') === c.id
                            ? true
                            : undefined
                        }
                      >
                        <summary>
                          {c.name}
                          <span>
                            {c.contact} · {c.channel}
                          </span>
                        </summary>
                        <Form
                          onSave={(f) =>
                            command('customer_update', {
                              id: c.id,
                              name: value(f, 'name'),
                              contact: value(f, 'contact'),
                              channel: value(f, 'channel'),
                            })
                          }
                          label="Cập nhật hồ sơ khách"
                        >
                          <div className="p-form-grid">
                            <Field label="Tên khách">
                              <input name="name" defaultValue={c.name} maxLength={180} required />
                            </Field>
                            <Field label="Thông tin liên hệ">
                              <input
                                name="contact"
                                defaultValue={c.contact}
                                maxLength={300}
                                required
                              />
                            </Field>
                            <Field label="Kênh liên hệ">
                              <select name="channel" defaultValue={c.channel}>
                                {['facebook', 'instagram', 'zalo', 'email', 'phone'].map((v) => (
                                  <option key={v}>{v}</option>
                                ))}
                              </select>
                            </Field>
                          </div>
                        </Form>
                        <BookingTable
                          bookings={overview.bookings.filter((b) => b.customer_id === c.id)}
                        />
                      </details>
                    ))}
                  {!overview.customers.length ? (
                    <Empty title="Hồ sơ khách sẽ xuất hiện khi tạo booking." />
                  ) : null}
                </section>
              </div>
            ) : null}
            {view === 'reports' ? <FinanceDesk overview={overview} command={command} /> : null}
            {view === 'content' ? (
              <ContentEditor
                initial={overview.draft || content}
                hasDraft={!!overview.draft}
                publishedProjects={overview.published?.projects || []}
                importedAssets={overview.public_assets || []}
                version={overview.content_version}
                draftRevision={overview.draft_revision}
                onPublish={async () => {
                  await refresh();
                }}
              />
            ) : null}
            {view === 'settings' ? (
              <div className="p-stack">
                <h1>Cài đặt & nhật ký</h1>
                <DriveStorageSettings />
                <AssistantDesk overview={overview} command={command} />
                <section className="p-card">
                  <h3>Cấp lại mã truy cập khách</h3>
                  <p>
                    Mã mới hiển thị một lần. Các phiên client của booking sẽ bị thu hồi ngay sau khi
                    đổi mã.
                  </p>
                  <Form
                    onSave={(f) => command('access_rotate', {}, value(f, 'booking'))}
                    label="Đổi mã truy cập"
                  >
                    <Field label="Booking">
                      <select name="booking" required>
                        <option value="">Chọn booking</option>
                        {overview.bookings.map((b) => (
                          <option value={b.id} key={b.id}>
                            {b.code} · {b.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </Form>
                </section>
                <section className="p-card">
                  <h3>Liên hệ, tài khoản nhận tiền và QR</h3>
                  <p>
                    Chỉnh sửa trong mục Nội dung website, sau đó xuất bản để cập nhật thông tin cho
                    khách.
                  </p>
                  <a className="p-button p-button--quiet" href="/admin/?view=content">
                    Mở quản trị nội dung
                  </a>
                </section>
                <section className="p-card">
                  <h3>Nhật ký thao tác gần đây</h3>
                  <div className="p-table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Thời gian</th>
                          <th>Thao tác</th>
                          <th>Người thực hiện</th>
                          <th>Booking</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.audit.map((a) => (
                          <tr key={a.id}>
                            <td>{dateTime(a.created_at)}</td>
                            <td>{a.action}</td>
                            <td>{a.actor === 'client' ? 'Khách' : 'Melody'}</td>
                            <td>
                              {a.booking_id ? (
                                <a href={bookingHref(a.booking_id)}>
                                  {overview.bookings.find((b) => b.id === a.booking_id)?.code}
                                </a>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            ) : null}
          </>
        ) : null}
      </main>
    </AdminShell>
  );
}
