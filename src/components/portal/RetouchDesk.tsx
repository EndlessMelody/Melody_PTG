import { useEffect, useState } from 'react';
import type { BookingDetail, RetouchTask } from '../../lib/portal/types';
import { api, ActionButton, Empty, Field, Notice } from './ui';
import { useAutosave } from './useAutosave';
import AutosaveNotice from './AutosaveNotice';
import ImageComparison from '../ImageComparison';
import ProofBatchUpload from './ProofBatchUpload';
const labels = { todo: 'Chưa làm', in_progress: 'Đang làm', waiting: 'Chờ trao đổi', done: 'Xong' };
function FrameTask({
  id,
  detail,
  refresh,
  onNext,
}: {
  id: string;
  detail: BookingDetail;
  refresh: () => Promise<void>;
  onNext: () => void;
}) {
  const initial = detail.retouch_tasks.find((t) => t.photo_id === id) || {
    photo_id: id,
    status: 'todo' as const,
    note: '',
    version: 0,
  };
  const load = async () => {
    const d = await api<BookingDetail>(`/api/admin/data?booking=${detail.booking.id}`);
    const t = d.retouch_tasks.find((t) => t.photo_id === id) || {
      photo_id: id,
      status: 'todo' as const,
      note: '',
      version: 0,
    };
    return { value: { status: t.status, note: t.note }, version: t.version };
  };
  const draft = useAutosave<{ status: RetouchTask['status']; note: string }>({
    initial: { status: initial.status, note: initial.note },
    version: initial.version,
    storageKey: `retouch:admin:${detail.draft_scope}:${id}`,
    reload: load,
    save: (value, expected_version) =>
      api('/api/admin/command', {
        action: 'retouch_task_save',
        bookingId: detail.booking.id,
        data: { photo_id: id, ...value, expected_version },
      }),
  });
  return (
    <section className="p-desk-notes">
      <h3>Tiến độ nội bộ</h3>
      <p>Chỉ Melody thấy. Không thay đổi bước bàn giao hoặc số tiền.</p>
      <AutosaveNotice
        controller={draft}
        load={load}
        label="Tiến độ frame"
        describe={(v) => `${labels[v.status]}\n${v.note}`}
      />
      <Field label="Trạng thái frame">
        <select
          value={draft.value.status}
          disabled={!draft.ready || draft.blocked || !!draft.recovery}
          onChange={(e) =>
            draft.change({ ...draft.value, status: e.target.value as RetouchTask['status'] })
          }
        >
          {Object.entries(labels).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Ghi chú hậu kỳ nội bộ">
        <textarea
          rows={7}
          maxLength={5000}
          value={draft.value.note}
          disabled={!draft.ready || draft.blocked || !!draft.recovery}
          onChange={(e) => draft.change({ ...draft.value, note: e.target.value })}
        />
      </Field>
      <p role="status">{draft.state}</p>
      <ActionButton
        onClick={async () => {
          await draft.flush();
          await refresh();
          onNext();
        }}
      >
        Lưu & ảnh tiếp
      </ActionButton>
    </section>
  );
}
export default function RetouchDesk({
  detail,
  refresh,
}: {
  detail: BookingDetail;
  refresh: () => Promise<void>;
}) {
  const [filter, setFilter] = useState('all'),
    [id, setId] = useState(''),
    [mobileView, setMobileView] = useState(false),
    [error, setError] = useState('');
  const selected = detail.photos.filter((p) => detail.selections.some((s) => s.photo_id === p.id));
  const visible = selected.filter(
    (p) =>
      filter === 'all' ||
      (detail.retouch_tasks.find((t) => t.photo_id === p.id)?.status || 'todo') === filter,
  );
  const active = visible.find((p) => p.id === id) || visible[0];
  const proofs = detail.proofs.filter((p) => p.photo_id === active?.id),
    [version, setVersion] = useState('latest');
  const current = proofs.find((p) => p.id === version) || proofs[0];
  const move = async (fn: () => void) => {
    try {
      setError('');
      const { flushDrafts } = await import('./useAutosave');
      await flushDrafts();
      fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa lưu được. Hãy thử lại.');
    }
  };
  const next = () => {
    if (visible.length) {
      setId(visible[(visible.findIndex((p) => p.id === active?.id) + 1) % visible.length]!.id);
      setVersion('latest');
    }
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes((e.target as HTMLElement).tagName))
        return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        void move(next);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [active?.id, filter]);
  if (!selected.length)
    return (
      <Empty title="Chưa có frame retouch.">Danh sách xuất hiện sau khi khách chọn ảnh.</Empty>
    );
  return (
    <div className="p-stack">
      <div className="p-section-head">
        <div>
          <p className="p-eyebrow">RETOUCH DESK</p>
          <h2>Tập trung vào từng frame.</h2>
        </div>
        <button
          className="p-button p-desk-mobile-switch"
          onClick={() => setMobileView(!mobileView)}
        >
          {mobileView ? 'Danh sách frame' : 'Xem frame đang làm'}
        </button>
      </div>
      {error ? <Notice kind="error">{error}</Notice> : null}
      <div className={`p-retouch-desk ${mobileView ? 'is-frame-view' : ''}`}>
        <aside className="p-desk-list">
          <Field label="Lọc tiến độ hậu kỳ">
            <select
              value={filter}
              onChange={(e) => {
                const value = e.target.value;
                void move(() => setFilter(value));
              }}
            >
              <option value="all">Tất cả frame</option>
              {Object.entries(labels).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          {visible.map((p) => (
            <button
              className="p-desk-frame"
              aria-current={p.id === active?.id ? 'true' : undefined}
              key={p.id}
              onClick={() =>
                void move(() => {
                  setId(p.id);
                  setVersion('latest');
                  setMobileView(true);
                })
              }
            >
              <span>{p.filename}</span>
              <small>
                {labels[detail.retouch_tasks.find((t) => t.photo_id === p.id)?.status || 'todo']}
              </small>
            </button>
          ))}
        </aside>
        {active ? (
          <>
            <section className="p-desk-image" aria-label="Frame đang hậu kỳ">
              <h3>{active.filename}</h3>
              <p className="p-client-note">
                Ghi chú khách:{' '}
                {detail.selections.find((s) => s.photo_id === active.id)?.note ||
                  'Không có ghi chú'}
              </p>
              {current ? (
                <>
                  <Field label="Phiên bản trong bàn hậu kỳ">
                    <select value={current.id} onChange={(e) => setVersion(e.target.value)}>
                      {proofs.map((p) => (
                        <option key={p.id} value={p.id}>
                          Bản {p.version}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <ImageComparison
                    before={`/api/admin/media/${active.id}?booking=${detail.booking.id}`}
                    after={`/api/admin/media/${current.id}?booking=${detail.booking.id}&proof=1`}
                    alt={active.filename}
                    beforeLabel="Preview gốc"
                    afterLabel={`Bản ${current.version}`}
                    note={current.change_note}
                  />
                  <OriginalLinks
                    bookingId={detail.booking.id}
                    photo={active}
                    proof={current}
                  />
                </>
              ) : (
                <>
                  <img
                    src={`/api/admin/media/${active.id}?booking=${detail.booking.id}`}
                    alt={active.filename}
                  />
                  <Notice>
                    Chưa có bản duyệt. Anh có thể làm hậu kỳ ở công cụ đang dùng và upload bên dưới.
                  </Notice>
                  <OriginalLinks bookingId={detail.booking.id} photo={active} />
                </>
              )}
            </section>
            <FrameTask
              key={active.id}
              id={active.id}
              detail={detail}
              refresh={refresh}
              onNext={next}
            />
          </>
        ) : (
          <Empty title="Không có frame trong bộ lọc này." />
        )}
      </div>
      <ProofBatchUpload detail={detail} refresh={refresh} />
    </div>
  );
}

/** Full-resolution files on Google Drive, opened in Drive where the owner is signed in. */
function OriginalLinks({
  bookingId,
  photo,
  proof,
}: {
  bookingId: string;
  photo: { id: string; original_path?: string | null };
  proof?: { id: string; version: number; original_path?: string | null };
}) {
  const href = (target: string, id: string) =>
    `/api/admin/originals/open?booking=${bookingId}&target=${target}&id=${id}`;
  if (!photo.original_path && !proof?.original_path) return null;
  return (
    <p className="p-actions">
      {photo.original_path ? (
        <a className="ui-button ui-button--quiet" href={href('photo', photo.id)} target="_blank" rel="noopener">
          Ảnh gốc từ máy ↗
        </a>
      ) : null}
      {proof?.original_path ? (
        <a className="ui-button ui-button--quiet" href={href('proof', proof.id)} target="_blank" rel="noopener">
          Bản {proof.version} độ phân giải đầy đủ ↗
        </a>
      ) : null}
    </p>
  );
}
