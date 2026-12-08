import { useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  cullCounts,
  cullFilters,
  matchesCull,
  pickOf,
  ratingKey,
  stars,
  togglePick,
  type CullFilter,
} from '../../lib/portal/cull';
import type { BookingDetail, Photo } from '../../lib/portal/types';
import type { Action } from '../../lib/portal/validation';
import { Loupe, type LoupeMarkAction } from '../photo/Loupe';
import { ChinagraphMark, Photo as PhotoFrame, ratioOf, type MarkKind } from '../photo/Photo';
import { Notice } from './ui';

type Command = (action: Action, data?: unknown) => Promise<unknown>;
type Change = Partial<Pick<Photo, 'pick' | 'rating' | 'focal_x' | 'focal_y'>>;

const actions: LoupeMarkAction[] = [
  { kind: 'pick', key: 'p', label: 'Chọn' },
  { kind: 'reject', key: 'x', label: 'Loại' },
];

/**
 * The photographer's first pass over a shoot, before the client sees it: flag each frame
 * (pick or reject), give it 0–5 stars and set the point a crop must keep. Keyboard-first in
 * the loupe; the client's favourites show as loops so both choices sit side by side.
 * None of these marks reach the client.
 */
export default function DarkroomCull({
  detail,
  command,
}: {
  detail: BookingDetail;
  command: Command;
}) {
  const b = detail.booking;
  const [filter, setFilter] = useState<CullFilter>('all');
  const [changes, setChanges] = useState<Record<string, Change>>({});
  const [error, setError] = useState('');
  // The loupe walks the set as it was when opened, so a frame does not vanish from under the
  // cursor when its new flag no longer matches the filter.
  const [session, setSession] = useState<{ ids: string[]; index: number }>();
  const [advance, setAdvance] = useState(true);
  const [placing, setPlacing] = useState(false);
  const pending = useRef(new Map<string, number>());

  const photos = useMemo(
    () => detail.photos.map((p) => (changes[p.id] ? { ...p, ...changes[p.id] } : p)),
    [detail.photos, changes],
  );
  const byId = useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos]);
  const favorites = useMemo(() => new Set(detail.favorites), [detail.favorites]);
  const selected = useMemo(
    () => new Set(detail.selections.map((s) => s.photo_id)),
    [detail.selections],
  );
  const counts = cullCounts(photos, favorites);
  const visible = photos.filter((p) => matchesCull(p, filter, favorites));
  const src = (p: Photo) => `/api/admin/media/${p.id}?booking=${b.id}`;
  const marksOf = (p: Photo): MarkKind[] => [
    ...(favorites.has(p.id) ? (['favorite'] as const) : []),
    ...(pickOf(p) === 'none' ? [] : [pickOf(p) as 'pick' | 'reject']),
  ];

  async function save(p: Photo, change: Change) {
    const action = 'focal_x' in change ? 'photo_focal' : 'photo_cull';
    const data =
      action === 'photo_focal'
        ? { id: p.id, x: change.focal_x, y: change.focal_y }
        : { id: p.id, ...change };
    setChanges((all) => ({ ...all, [p.id]: { ...all[p.id], ...change } }));
    pending.current.set(p.id, (pending.current.get(p.id) || 0) + 1);
    try {
      await command(action, data);
      setError('');
    } catch (e) {
      setError(`${p.filename}: ${(e as Error).message}`);
    } finally {
      // Once the last command for this photo returns, the refreshed booking carries the saved
      // values (or the old ones, after an error), so the local copy can go.
      const left = (pending.current.get(p.id) || 1) - 1;
      if (left) pending.current.set(p.id, left);
      else {
        pending.current.delete(p.id);
        setChanges((all) => {
          const { [p.id]: _, ...rest } = all;
          return rest;
        });
      }
    }
  }

  const loupeList = session ? session.ids.map((id) => byId.get(id)).filter((p) => !!p) : [];
  const current = session ? loupeList[session.index] : undefined;
  const step = () =>
    setSession((s) =>
      s && advance ? { ...s, index: Math.min(s.ids.length - 1, s.index + 1) } : s,
    );

  return (
    <section className="cull" data-photo-theme="dark" aria-labelledby="cull-title">
      <header className="cull__head">
        <h2 id="cull-title" className="cull__title">
          Lọc ảnh
        </h2>
        <p className="tech-line cull__counts">
          <span>{counts.all} ảnh</span>
          <span>{counts.pick} chọn</span>
          <span>{counts.reject} loại</span>
          <span>{counts.unflagged} chưa lọc</span>
        </p>
        <div className="cull__filters" role="group" aria-label="Lọc theo đánh dấu">
          {cullFilters.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label} <span>{counts[id]}</span>
            </button>
          ))}
        </div>
        <p className="cull__hint">
          Mở một ảnh để lọc: P chọn, X loại, 0–5 chấm sao, ← → sang ảnh khác. Khách không thấy các
          đánh dấu này.
        </p>
      </header>
      {error ? <Notice kind="error">{error}</Notice> : null}
      <div className="cull__sheet">
        {visible.length ? (
          <ul className="contact-sheet cull__grid" aria-label="Ảnh của buổi chụp">
            {visible.map((p, index) => (
              <li
                key={p.id}
                className="contact-sheet__item cull__frame"
                data-pick={pickOf(p)}
                style={{ '--ratio': ratioOf(p.width, p.height) } as CSSProperties}
              >
                <button
                  type="button"
                  className="contact-sheet__open"
                  aria-label={[
                    `Lọc ${p.filename}`,
                    pickOf(p) === 'pick' ? 'đã chọn' : pickOf(p) === 'reject' ? 'đã loại' : '',
                    p.rating ? `${p.rating} sao` : '',
                    favorites.has(p.id) ? 'khách thích' : '',
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  onClick={() => setSession({ ids: visible.map((v) => v.id), index })}
                >
                  <PhotoFrame
                    src={src(p)}
                    alt=""
                    width={p.width}
                    height={p.height}
                    color={p.dominant_color}
                  >
                    {marksOf(p).map((mark) => (
                      <ChinagraphMark key={mark} kind={mark} />
                    ))}
                  </PhotoFrame>
                </button>
                <p className="cull__caption">
                  <span>{p.filename}</span>
                  {p.rating ? <span aria-hidden="true">{stars(p.rating)}</span> : null}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cull__empty">
            {photos.length
              ? 'Không có ảnh nào ở bộ lọc này.'
              : 'Booking này chưa có ảnh. Tải ảnh lên ở mục Chọn ảnh.'}
          </p>
        )}
      </div>

      {session && current ? (
        <Loupe
          title={`Lọc ảnh, ${b.concept || b.code}`}
          photos={loupeList.map((p) => ({
            id: p.id,
            src: src(p),
            alt: p.filename,
            width: p.width,
            height: p.height,
            color: p.dominant_color,
            filename: p.filename,
            exif: p.exif,
            takenAt: p.taken_at,
            marks: marksOf(p),
          }))}
          index={session.index}
          onIndexChange={(index) => setSession((s) => (s ? { ...s, index } : s))}
          onClose={() => {
            setSession(undefined);
            setPlacing(false);
          }}
          actions={actions}
          onToggleMark={(item, kind) => {
            const p = byId.get(item.id);
            if (!p || (kind !== 'pick' && kind !== 'reject')) return;
            const next = togglePick(pickOf(p), kind);
            void save(p, { pick: next });
            if (next !== 'none') step();
          }}
          onKey={(key, item) => {
            const rating = ratingKey(key);
            const p = byId.get(item.id);
            if (rating === undefined || !p) return false;
            void save(p, { rating });
            if (rating > 0) step();
            return true;
          }}
          onFrameClick={
            placing
              ? (item, at) => {
                  const p = byId.get(item.id);
                  if (p) void save(p, { focal_x: at.x, focal_y: at.y });
                }
              : undefined
          }
          frameOverlay={
            placing ? (
              <span
                className="cull__focal"
                style={{ left: `${current.focal_x ?? 50}%`, top: `${current.focal_y ?? 50}%` }}
                aria-hidden="true"
              />
            ) : null
          }
        >
          <div className="cull__rating" role="group" aria-label="Chấm sao">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`${n} sao`}
                aria-pressed={(current.rating || 0) === n}
                aria-keyshortcuts={String(n)}
                data-on={(current.rating || 0) >= n}
                onClick={() => void save(current, { rating: current.rating === n ? 0 : n })}
              >
                {(current.rating || 0) >= n ? '★' : '☆'}
              </button>
            ))}
          </div>
          <div className="cull__tools">
            <button
              type="button"
              className="loupe__button"
              aria-pressed={placing}
              onClick={() => setPlacing((on) => !on)}
            >
              {placing ? 'Xong điểm giữ' : 'Đặt điểm giữ khi cắt'}
            </button>
            {placing ? (
              <p className="loupe__hint">
                Bấm vào ảnh để đặt điểm cần giữ khi ảnh bị cắt vuông hoặc ngang (hiện{' '}
                {Math.round(current.focal_x ?? 50)}%, {Math.round(current.focal_y ?? 50)}%).
              </p>
            ) : null}
            <label className="cull__advance">
              <input
                type="checkbox"
                checked={advance}
                onChange={(e) => setAdvance(e.target.checked)}
              />{' '}
              Tự sang ảnh sau khi đánh dấu
            </label>
            {favorites.has(current.id) || selected.has(current.id) ? (
              <p className="loupe__hint">
                {favorites.has(current.id) && selected.has(current.id)
                  ? 'Khách đã thích và chọn ảnh này để retouch.'
                  : favorites.has(current.id)
                    ? 'Khách đã thích ảnh này.'
                    : 'Khách đã chọn ảnh này để retouch.'}
              </p>
            ) : null}
          </div>
        </Loupe>
      ) : null}
    </section>
  );
}
