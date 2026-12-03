import { useContext, useEffect, useRef, useState } from 'react';
import type { AdminOverview, BookingDetail } from '../../lib/portal/types';
import { dateTime, money, statusLabels } from '../../lib/portal/types';
import type { Action } from '../../lib/portal/validation';
import { emptyStudio } from '../../lib/portal/operations';
import { CopyButton, Empty, Field, Form, Notice, Tabs, value } from './ui';
import { BookingTable } from './AdminViews';
import StudioIcon from './StudioIcon';
import { WorkspaceContext, useWorkspaceFilter } from './WorkspacePreferences';
import { prepareStudioNavigation } from './studio-navigation';

export default function WorkGrid({ overview }: { overview: AdminOverview }) {
  const studio = overview.studio || emptyStudio();
  const workspace = useContext(WorkspaceContext);
  const [filter, setFilter] = useWorkspaceFilter();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('deadline');
  const [layout, setLayout] = useState('grid');
  useEffect(() => {
    const sync = () => {
      const url = new URL(location.href);
      setQuery(url.searchParams.get('q') || '');
      setSort(url.searchParams.get('sort') || workspace?.preferences.workSort || 'deadline');
      setLayout(url.searchParams.get('layout') || workspace?.preferences.workLayout || 'grid');
    };
    sync();
    window.addEventListener('melody:studio-location', sync);
    return () => window.removeEventListener('melody:studio-location', sync);
  }, [workspace?.preferences.workSort, workspace?.preferences.workLayout]);
  function remember(key: string, next: string) {
    if (key === 'sort' || key === 'layout')
      workspace?.update((current) => ({
        ...current,
        [key === 'sort' ? 'workSort' : 'workLayout']: next,
      }));
    const url = new URL(location.href);
    url.searchParams.set(key, next);
    history.replaceState({}, '', url);
    window.dispatchEvent(new Event('melody:studio-tab'));
  }
  const summaryById = new Map(studio.summaries.map((summary) => [summary.id, summary]));
  const extra = (id: string) => {
    const booking = overview.bookings.find((b) => b.id === id)!;
    const s = summaryById.get(id);
    return (
      Math.max(0, (s?.selected_solo || 0) - booking.quote.solo) +
      Math.max(0, (s?.selected_couple || 0) - booking.quote.couple)
    );
  };
  const overdue = (b: AdminOverview['bookings'][number]) => {
    const due =
      b.status === 'selecting' && !b.selection_locked
        ? b.selection_due
        : b.status === 'retouching'
          ? b.retouch_due
          : null;
    return !!due && Date.parse(due) < Date.now();
  };
  const rows = overview.bookings
    .filter((b) => {
      if (filter !== 'all' && ['completed', 'cancelled'].includes(b.status)) return false;
      const s = summaryById.get(b.id);
      if (filter === 'ready' && !(b.status === 'selecting' && b.selection_locked)) return false;
      if (filter === 'selected' && !b.selection_locked) return false;
      if (filter === 'extras' && !extra(b.id)) return false;
      if (filter === 'overdue' && !overdue(b)) return false;
      if (filter === 'waiting' && !['awaiting_deposit', 'selecting'].includes(b.status))
        return false;
      if (
        filter === 'action' &&
        !overdue(b) &&
        !s?.unread &&
        !(b.selection_locked && b.status === 'selecting') &&
        b.status !== 'shot'
      )
        return false;
      return `${b.name} ${b.code} ${b.concept}`
        .toLocaleLowerCase('vi')
        .includes(query.toLocaleLowerCase('vi'));
    })
    .sort((a, b) => {
      if (sort === 'newest') return Date.parse(b.created_at) - Date.parse(a.created_at);
      if (sort === 'retouch')
        return (summaryById.get(a.id)?.done || 0) - (summaryById.get(b.id)?.done || 0);
      if (overdue(a) !== overdue(b)) return Number(overdue(b)) - Number(overdue(a));
      const due = (booking: typeof a) =>
        Date.parse(
          booking.status === 'selecting'
            ? booking.selection_due || ''
            : booking.retouch_due || booking.starts_at || '',
        ) || Infinity;
      return due(a) - due(b);
    });
  return (
    <div className="p-stack studio-work-grid-page">
      <div className="studio-page-heading">
        <div>
          <p className="p-eyebrow">WORKSPACE / HỒ SƠ CÔNG VIỆC</p>
          <h1>Mỗi khách, một không gian.</h1>
          <p>Theo dõi lựa chọn, những điều cần lưu ý và từng bước hoàn thiện bộ ảnh.</p>
        </div>
        <a className="p-button" href="/admin/?view=bookings&create=1">
          <StudioIcon name="plus" size={18} />
          Tạo booking
        </a>
      </div>
      <div className="p-filter studio-grid-filters" role="group" aria-label="Lọc hồ sơ công việc">
        {[
          ['active', 'Đang thực hiện'],
          ['action', 'Cần xử lý'],
          ['waiting', 'Chờ khách'],
          ['selected', 'Đã chốt ảnh'],
          ['extras', 'Vượt gói'],
          ['ready', 'Sẵn sàng hậu kỳ'],
          ['overdue', 'Quá hạn'],
          ['all', 'Tất cả'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id!)}
          >
            {label}
          </button>
        ))}
      </div>
      <section className="p-card studio-grid-toolbar">
        <Field label="Tìm hồ sơ">
          <input
            type="search"
            value={query}
            placeholder="Tên khách, concept, mã booking…"
            onChange={(e) => {
              setQuery(e.target.value);
              remember('q', e.target.value);
            }}
          />
        </Field>
        <Field label="Sắp xếp hồ sơ">
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              remember('sort', e.target.value);
            }}
          >
            <option value="deadline">Ưu tiên & deadline</option>
            <option value="newest">Mới nhất</option>
            <option value="retouch">Tiến độ hậu kỳ</option>
          </select>
        </Field>
        <div className="p-filter" role="group" aria-label="Cách xem hồ sơ">
          {[
            ['grid', 'Grid'],
            ['table', 'Danh sách'],
          ].map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={layout === id}
              onClick={() => {
                setLayout(id!);
                remember('layout', id!);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </section>
      <p className="studio-grid-count">
        {rows.length} hồ sơ · Cập nhật tự động mỗi 30 giây khi anh đang xem.
      </p>
      {!rows.length ? (
        <Empty title="Chưa có hồ sơ trong bộ lọc này." />
      ) : layout === 'table' ? (
        <section className="p-card">
          <BookingTable bookings={rows} />
        </section>
      ) : (
        <div className="studio-client-grid">
          {rows.map((b) => {
            const s = summaryById.get(b.id);
            const count = (s?.selected_solo || 0) + (s?.selected_couple || 0);
            const href = new URLSearchParams(typeof window === 'undefined' ? '' : location.search);
            href.set('view', 'workspace');
            href.set('booking', b.id);
            href.set('panel', 'photos');
            return (
              <a
                key={b.id}
                href={`/admin/?${href}`}
                className={`studio-client-card ${overdue(b) ? 'is-overdue' : ''}`}
                data-booking-link={b.id}
              >
                <div className="studio-client-cover">
                  {s?.cover ? (
                    <img src={s.cover} alt={`Album ${b.concept || b.name}`} loading="lazy" />
                  ) : (
                    <div className="studio-client-placeholder">
                      <StudioIcon name="content" size={42} />
                      <span>{b.concept || 'Bộ ảnh tiếp theo'}</span>
                    </div>
                  )}
                  <span className="p-badge">
                    {b.status === 'selecting' && b.selection_locked
                      ? 'Đã chốt ảnh'
                      : statusLabels[b.status]}
                  </span>
                  {s?.unread ? (
                    <b className="studio-card-unread">{s.unread} tin chờ trả lời</b>
                  ) : null}
                </div>
                <div className="studio-client-copy">
                  <p className="p-eyebrow">{b.code}</p>
                  <h2>{b.name}</h2>
                  <p>{b.concept || b.quote.label}</p>
                  <div className="studio-card-badges">
                    <span
                      className={`studio-status ${b.selection_locked ? 'is-done' : 'is-waiting'}`}
                    >
                      {b.selection_locked
                        ? 'Đã chốt ảnh'
                        : count
                          ? 'Đang chọn ảnh'
                          : 'Chưa chọn ảnh'}
                    </span>
                    {extra(b.id) > 0 ? (
                      <span className="studio-status is-overdue">+{extra(b.id)} ảnh vượt gói</span>
                    ) : null}
                  </div>
                  <div className="studio-card-progress">
                    <span>
                      {count}/{b.quote.solo + b.quote.couple} ảnh · {s?.notes || 0} lưu ý
                    </span>
                    <progress
                      aria-label={`Tiến độ hậu kỳ ${b.name}`}
                      value={s?.done || 0}
                      max={Math.max(1, count)}
                    />
                    <small>
                      Hậu kỳ {s?.done || 0}/{count} ảnh
                    </small>
                  </div>
                  <dl>
                    <dt>
                      {b.status === 'selecting'
                        ? 'Hạn chọn ảnh'
                        : b.status === 'retouching'
                          ? 'Hạn hậu kỳ'
                          : 'Lịch chụp'}
                    </dt>
                    <dd>
                      {dateTime(
                        b.status === 'selecting'
                          ? b.selection_due
                          : b.status === 'retouching'
                            ? b.retouch_due
                            : b.starts_at,
                      )}
                    </dd>
                    <dt>Còn phải thu</dt>
                    <dd>{money(Math.max(0, b.total - b.paid))}</dd>
                  </dl>
                  <span className="studio-client-open">
                    Mở không gian khách <StudioIcon name="arrow" size={16} />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function WorkPreview({
  detail,
  overview,
  close,
  command,
}: {
  detail: BookingDetail | null;
  overview: AdminOverview;
  close: () => Promise<void>;
  command: (action: Action, data?: unknown, id?: string) => Promise<unknown>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState(() =>
    typeof window === 'undefined'
      ? 'photos'
      : new URLSearchParams(location.search).get('panel') || 'photos',
  );
  const [active, setActive] = useState('');
  const [onlyNotes, setOnlyNotes] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const opener = document.activeElement;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);
  async function dismiss() {
    try {
      await close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Hãy lưu thay đổi trước khi đóng.');
    }
  }
  async function changePanel(next: string) {
    try {
      await prepareStudioNavigation();
      setError('');
      setTab(next);
      const url = new URL(location.href);
      url.searchParams.set('panel', next);
      history.replaceState({}, '', url);
      window.dispatchEvent(new Event('melody:studio-tab'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Hãy lưu lời nhắn trước khi chuyển mục.');
    }
  }
  const b = detail?.booking;
  const selected =
    detail?.photos.filter((p) => detail.selections.some((s) => s.photo_id === p.id)) || [];
  const visible = selected.filter(
    (p) => !onlyNotes || detail!.selections.some((s) => s.photo_id === p.id && s.note),
  );
  const photo = visible.find((p) => p.id === active) || visible[0];
  const image = (id: string) => `/api/admin/media/${id}?booking=${b!.id}`;
  const invoke = (action: Action, data: unknown = {}) => command(action, data, b!.id);
  return (
    <dialog
      ref={ref}
      className="studio-work-preview"
      aria-label="Không gian khách hàng"
      onCancel={(e) => {
        e.preventDefault();
        void dismiss();
      }}
      onKeyDown={(event) => {
        if (
          tab !== 'photos' ||
          !photo ||
          event.target instanceof HTMLInputElement ||
          event.target instanceof HTMLTextAreaElement ||
          event.target instanceof HTMLSelectElement
        )
          return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          setActive(
            visible[
              (visible.findIndex((p) => p.id === photo.id) +
                (event.key === 'ArrowLeft' ? -1 : 1) +
                visible.length) %
                visible.length
            ]!.id,
          );
        }
      }}
    >
      <header className="studio-preview-heading">
        <div>
          <p className="p-eyebrow">{b?.code || 'WORKSPACE'}</p>
          <h2>{b?.name || 'Đang mở hồ sơ…'}</h2>
          <p>{b?.concept}</p>
        </div>
        <button
          type="button"
          className="studio-icon-button"
          aria-label="Đóng không gian khách"
          onClick={() => void dismiss()}
        >
          <StudioIcon name="close" />
        </button>
      </header>
      {error ? <Notice kind="error">{error}</Notice> : null}
      <Tabs
        active={tab}
        onChange={(next) => void changePanel(next)}
        items={[
          { id: 'photos', label: 'Ảnh đã chọn' },
          { id: 'notes', label: 'Lưu ý' },
          { id: 'messages', label: 'Trao đổi' },
          { id: 'payments', label: 'Thanh toán' },
          { id: 'activity', label: 'Lịch sử' },
        ]}
      />
      {!detail || !b ? (
        <div className="studio-loading" role="status">
          Đang tải ảnh và ghi chú…
        </div>
      ) : (
        <>
          <div className="studio-preview-body">
            {tab === 'photos' ? (
              <>
                <div className="p-section-head">
                  <span className="p-badge">
                    {b.selection_locked ? 'Khách đã chốt' : 'Lựa chọn đang là bản nháp'} ·{' '}
                    {selected.length} ảnh
                  </span>
                  <label className="studio-check">
                    <input
                      type="checkbox"
                      checked={onlyNotes}
                      onChange={(e) => setOnlyNotes(e.target.checked)}
                    />
                    Chỉ ảnh có lưu ý
                  </label>
                </div>
                {photo ? (
                  <div className="studio-selection-preview">
                    <figure className="studio-main-preview">
                      <img src={image(photo.id)} alt={photo.filename} />
                      <figcaption>
                        <strong>{photo.filename}</strong>
                        <span>
                          {detail.selections.find((s) => s.photo_id === photo.id)?.note ||
                            'Không có lưu ý riêng cho ảnh này.'}
                        </span>
                      </figcaption>
                      <div className="studio-image-arrows">
                        <button
                          className="studio-icon-button"
                          type="button"
                          aria-label="Ảnh đã chọn trước"
                          onClick={() =>
                            setActive(
                              visible[
                                (visible.findIndex((p) => p.id === photo.id) - 1 + visible.length) %
                                  visible.length
                              ]!.id,
                            )
                          }
                        >
                          <StudioIcon name="back" />
                        </button>
                        <button
                          className="studio-icon-button"
                          type="button"
                          aria-label="Ảnh đã chọn tiếp theo"
                          onClick={() =>
                            setActive(
                              visible[
                                (visible.findIndex((p) => p.id === photo.id) + 1) % visible.length
                              ]!.id,
                            )
                          }
                        >
                          <StudioIcon name="arrow" />
                        </button>
                      </div>
                    </figure>
                    <aside className="studio-selected-filmstrip" aria-label="Ảnh đã chọn">
                      {visible.map((p) => (
                        <button
                          type="button"
                          key={p.id}
                          aria-label={`Preview ${p.filename}`}
                          aria-pressed={p.id === photo.id}
                          onClick={() => setActive(p.id)}
                        >
                          <img src={image(p.id)} alt="" loading="lazy" />
                          <span>{p.filename}</span>
                          {detail.selections.find((s) => s.photo_id === p.id)?.note ? (
                            <b>●</b>
                          ) : null}
                        </button>
                      ))}
                    </aside>
                  </div>
                ) : (
                  <Empty title={onlyNotes ? 'Không có ảnh kèm lưu ý.' : 'Khách chưa chọn ảnh.'} />
                )}
                <CopyButton
                  label="Sao chép tên file & lưu ý cho hậu kỳ"
                  text={selected
                    .map(
                      (p) =>
                        `${p.filename}${detail.selections.find((s) => s.photo_id === p.id)?.note ? ` — ${detail.selections.find((s) => s.photo_id === p.id)!.note}` : ''}`,
                    )
                    .join('\n')}
                />
              </>
            ) : null}
            {tab === 'notes' ? (
              <div className="p-stack">
                <section className="p-card">
                  <h3>Lưu ý chung của khách</h3>
                  <p className="p-prewrap">{b.selection_note || 'Khách chưa ghi lưu ý chung.'}</p>
                </section>
                {selected
                  .filter((p) => detail.selections.find((s) => s.photo_id === p.id)?.note)
                  .map((p) => (
                    <section className="p-card" key={p.id}>
                      <h3>{p.filename}</h3>
                      <p className="p-prewrap">
                        {detail.selections.find((s) => s.photo_id === p.id)!.note}
                      </p>
                    </section>
                  ))}
                <section className="p-card">
                  <h3>Ghi chú nội bộ · chỉ Melody thấy</h3>
                  <p className="p-prewrap">{b.internal_notes || 'Chưa có ghi chú nội bộ.'}</p>
                </section>
              </div>
            ) : null}
            {tab === 'messages' ? (
              <div className="p-stack">
                <div className="studio-preview-thread">
                  {detail.messages.map((m) => (
                    <article key={m.id} className={`p-message p-message--${m.actor}`}>
                      <strong>
                        {m.actor === 'system'
                          ? 'Trợ lý Studio · tự động'
                          : m.actor === 'admin'
                            ? 'Melody'
                            : b.name}
                      </strong>
                      <small>{dateTime(m.created_at)}</small>
                      <p className="p-prewrap">{m.body}</p>
                    </article>
                  ))}
                </div>
                <Form
                  reset
                  label="Gửi lời nhắn cho khách"
                  onSave={(f) => invoke('message', { body: value(f, 'body') })}
                >
                  <Field label="Tin nhắn trong portal">
                    <textarea name="body" required maxLength={5000} rows={3} />
                  </Field>
                </Form>
                <a
                  href="https://business.facebook.com/latest/inbox/all"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Mở inbox Facebook ↗
                </a>
              </div>
            ) : null}
            {tab === 'payments' ? (
              <div className="p-stack">
                <section className="p-card">
                  <h3>{b.quote.label}</h3>
                  {b.quote.campaign ? (
                    <p>
                      Ưu đãi: {b.quote.campaign.name} · giảm {money(b.quote.campaign.discount)}
                    </p>
                  ) : null}
                  <dl className="studio-price-review">
                    <dt>Giá gói</dt>
                    <dd>{money(b.quote.amount)}</dd>
                    <dt>Ảnh thêm đã xác nhận</dt>
                    <dd>{money(b.extra_approved)}</dd>
                    <dt>Tổng hiện hành</dt>
                    <dd>{money(b.total)}</dd>
                    <dt>Đã thanh toán</dt>
                    <dd>{money(b.paid)}</dd>
                    <dt>Còn phải thu</dt>
                    <dd>{money(Math.max(0, b.total - b.paid))}</dd>
                    {b.paid > b.total ? (
                      <>
                        <dt>Dư cần đối soát</dt>
                        <dd>{money(b.paid - b.total)}</dd>
                      </>
                    ) : null}
                  </dl>
                  <p className="p-muted">
                    Chi phí đã thanh toán:{' '}
                    {money(
                      (overview.studio?.expenses || [])
                        .filter((e) => e.booking_id === b.id && e.status === 'active')
                        .reduce((sum, e) => sum + e.amount, 0),
                    )}
                  </p>
                </section>
                {detail.payments.map((p) => (
                  <div className="studio-ledger-row" key={p.id}>
                    <span>
                      {p.note}
                      <small>{dateTime(p.created_at)}</small>
                    </span>
                    <strong>
                      {p.kind === 'refund' ? '−' : '+'}
                      {money(p.amount)}
                    </strong>
                  </div>
                ))}
              </div>
            ) : null}
            {tab === 'activity' ? (
              <div className="p-stack">
                {(detail.operation_events || []).map((event) => (
                  <article className="p-card" key={event.id}>
                    <strong>
                      {event.action === 'selection_billed'
                        ? 'Đã chốt ảnh & xác nhận hóa đơn'
                        : event.action === 'booking_reminders'
                          ? 'Cập nhật lịch nhắc'
                          : event.action}
                    </strong>
                    <p>
                      {dateTime(event.created_at)} · {event.actor === 'client' ? 'Khách' : 'Melody'}
                    </p>
                    {event.action === 'selection_billed' ? (
                      <p>
                        Tổng xác nhận: {money(Number(event.details.total))} · phí ảnh thêm{' '}
                        {money(Number(event.details.extra))} · phiên bản{' '}
                        {String(event.details.version)}
                      </p>
                    ) : null}
                  </article>
                ))}
                {!(detail.operation_events || []).length ? (
                  <Empty title="Chưa có thay đổi phí hoặc lịch nhắc." />
                ) : null}
              </div>
            ) : null}
          </div>
          <footer className="studio-preview-actions">
            <button
              type="button"
              className="p-button p-button--quiet"
              onClick={() => void changePanel('messages')}
            >
              Nhắn khách
            </button>
            <a
              className="p-button p-button--quiet"
              href={`/admin/?view=bookings&booking=${b.id}&tab=retouch`}
            >
              Bàn hậu kỳ
            </a>
            <a
              className="p-button"
              href={`/admin/?view=bookings&booking=${b.id}&tab=${tab === 'payments' ? 'payments' : 'overview'}`}
            >
              Mở hồ sơ đầy đủ <StudioIcon name="external" size={16} />
            </a>
          </footer>
        </>
      )}
    </dialog>
  );
}
