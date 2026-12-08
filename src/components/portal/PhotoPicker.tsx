import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Action } from '../../lib/portal/validation';
import type { BookingDetail, Photo, Selection } from '../../lib/portal/types';
import { money } from '../../lib/portal/types';
import {
  ActionButton,
  CopyButton,
  Empty,
  Field,
  Form,
  Notice,
  number,
  uploadPhoto,
  value,
  api,
} from './ui';
import { useAutosave } from './useAutosave';
import { OriginalUploadError, uploadOriginal } from './original-upload';
import AutosaveNotice from './AutosaveNotice';
import { selectionPricing } from '../../lib/portal/operations';
import { ChinagraphMark, Photo as PhotoFrame, ratioOf, type MarkKind } from '../photo/Photo';
import { GalleryCover } from '../photo/GalleryCover';
import { Loupe, type LoupeMarkAction } from '../photo/Loupe';
const COVER_KEY = 'melody-gallery-cover';
const modeNames = { fes: 'Shoot FES', studio: 'Studio', outdoor: 'Outdoor' } as const;
const coverDate = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
type Command = (action: Action, data?: unknown) => Promise<unknown>;
export default function PhotoPicker({
  detail,
  admin,
  command,
  refresh,
  onSelectionCount,
}: {
  detail: BookingDetail;
  admin: boolean;
  command: Command;
  refresh: () => Promise<void>;
  onSelectionCount?: (count: number) => void;
}) {
  const { booking: b, photos } = detail;
  const editable = !b.selection_locked && b.status === 'selecting';
  const autosave = useAutosave<{ selections: Selection[]; note: string }>({
    initial: { selections: detail.selections, note: b.selection_note || '' },
    normalize: (value) =>
      Array.isArray(value) ? { selections: value, note: b.selection_note || '' } : value,
    version: b.selection_version,
    storageKey: `selection:${admin ? 'admin' : 'client'}:${detail.draft_scope}`,
    enabled: editable,
    equal: (a, b) =>
      a.note === b.note &&
      a.selections.length === b.selections.length &&
      a.selections.every((s) =>
        b.selections.some((t) => t.photo_id === s.photo_id && t.note.trim() === s.note.trim()),
      ),
    reload: async () => {
      const current = await api<BookingDetail>(
        `/api/${admin ? 'admin' : 'client'}/data?booking=${b.id}`,
      );
      if (current.booking.selection_locked) await refresh();
      return {
        value: { selections: current.selections, note: current.booking.selection_note || '' },
        version: current.booking.selection_version,
      };
    },
    save: (value, expected_version) =>
      api(`/api/${admin ? 'admin' : 'client'}/command`, {
        action: 'selection_save',
        bookingId: b.id,
        data: { ...value, expected_version },
      }),
  });
  const selected = autosave.value.selections;
  function changeSelection(selections: Selection[]) {
    autosave.change({ ...autosave.value, selections });
  }
  useEffect(() => {
    onSelectionCount?.(selected.length);
  }, [selected.length, onSelectionCount]);
  const favoriteServer = async () => {
    const current = await api<BookingDetail>(
      `/api/${admin ? 'admin' : 'client'}/data?booking=${b.id}`,
    );
    return {
      value: current.favorites,
      version: current.booking.favorites_version,
      editable: !current.booking.selection_locked && current.booking.status === 'selecting',
    };
  };
  const favorites = useAutosave<string[]>({
    initial: detail.favorites || [],
    version: b.favorites_version,
    storageKey: `favorites:${admin ? 'admin' : 'client'}:${detail.draft_scope}`,
    enabled: editable,
    equal: (a, b) => a.length === b.length && a.every((id) => b.includes(id)),
    reload: favoriteServer,
    save: (photos, expected_version) =>
      api(`/api/${admin ? 'admin' : 'client'}/command`, {
        action: 'favorites_save',
        bookingId: b.id,
        data: { photos, expected_version },
      }),
  });
  const [phase, setPhase] = useState(detail.selections.length ? 'retouch' : 'discover');
  const [filter, setFilter] = useState('all'),
    [compact, setCompact] = useState(false);
  const [focus, setFocus] = useState<Photo | null>(null),
    [review, setReview] = useState(false);
  const [compare, setCompare] = useState<string[]>([]),
    [comparing, setComparing] = useState(false),
    [compareIndex, setCompareIndex] = useState(0);
  const [server, setServer] = useState<BookingDetail | null>(null);
  const [search, setSearch] = useState(''),
    [group, setGroup] = useState('*'),
    [page, setPage] = useState(0);
  const [progress, setProgress] = useState(detail.upgrade?.progress || []),
    [progressError, setProgressError] = useState(''),
    [lastPhoto, setLastPhoto] = useState('');
  useEffect(() => {
    setProgress(detail.upgrade?.progress || []);
  }, [detail.upgrade?.progress]);
  useEffect(() => {
    try {
      setLastPhoto(localStorage.getItem(`melody-last-photo:${detail.draft_scope}`) || '');
    } catch {}
  }, [detail.draft_scope]);
  useEffect(() => {
    setPage(0);
  }, [search, group, filter]);
  // The cover opens the gallery once per browser tab; the Studio never sees it.
  const [coverSeen, setCoverSeen] = useState(() => {
    try {
      return admin || sessionStorage.getItem(COVER_KEY) === 'seen';
    } catch {
      return true;
    }
  });
  // The mark a person just made, drawn once instead of appearing.
  const [fresh, setFresh] = useState<{ id: string; kind: MarkKind }>();
  const [uploadStatus, setUploadStatus] = useState(''),
    [uploadErrors, setUploadErrors] = useState<string[]>([]),
    [originalRetries, setOriginalRetries] = useState<OriginalUploadError[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (review || comparing) dialog.current?.showModal();
    else dialog.current?.close();
  }, [review, comparing]);
  const photoMap = new Map(photos.map((p) => [p.id, p]));
  const selectedMap = new Map(selected.map((s) => [s.photo_id, s]));
  const counts = { solo: 0, couple: 0 };
  selected.forEach((s) => {
    const p = photoMap.get(s.photo_id);
    if (p) counts[p.kind]++;
  });
  const extras =
    Math.max(0, counts.solo - b.quote.solo) + Math.max(0, counts.couple - b.quote.couple);
  const visible = photos.filter(
    (p) =>
      (group === '*' || (p.group_name || '') === group) &&
      p.filename.toLocaleLowerCase().includes(search.toLocaleLowerCase()) &&
      (filter === 'all' ||
        (filter === 'selected' && selectedMap.has(p.id)) ||
        (filter === 'favorites' && favorites.value.includes(p.id)) ||
        (filter === 'seen' && progress.some((s) => s.photo_id === p.id && s.seen)) ||
        (filter === 'unseen' && !progress.some((s) => s.photo_id === p.id && s.seen)) ||
        (filter === 'uncertain' && progress.some((s) => s.photo_id === p.id && s.uncertain)) ||
        p.kind === filter),
  );
  const currentPage = Math.min(page, Math.max(0, Math.ceil(visible.length / 24) - 1));
  async function markPhoto(p: Photo, uncertain?: boolean) {
    const old = progress.find((s) => s.photo_id === p.id);
    const next = { photo_id: p.id, seen: true, uncertain: uncertain ?? old?.uncertain ?? false };
    setProgress((a) => [...a.filter((s) => s.photo_id !== p.id), next]);
    setProgressError('');
    try {
      await api(`/api/${admin ? 'admin' : 'client'}/command`, {
        action: 'photo_progress',
        bookingId: b.id,
        data: next,
      });
    } catch (e) {
      setProgress((a) => [...a.filter((s) => s.photo_id !== p.id), ...(old ? [old] : [])]);
      setProgressError((e as Error).message);
    }
  }
  function openPhoto(p: Photo) {
    setFocus(p);
    void markPhoto(p);
    setLastPhoto(p.id);
    try {
      localStorage.setItem(`melody-last-photo:${detail.draft_scope}`, p.id);
    } catch {}
  }
  const imageUrl = (p: Photo) => `/api/${admin ? 'admin' : 'client'}/media/${p.id}?booking=${b.id}`;
  function close() {
    setReview(false);
    setComparing(false);
  }
  const favoriteLocked = !editable || !favorites.ready || favorites.blocked || !!favorites.recovery;
  function toggleFavorite(id: string) {
    if (favoriteLocked) return;
    const on = favorites.value.includes(id);
    if (!on) setFresh({ id, kind: 'favorite' });
    favorites.change(on ? favorites.value.filter((f) => f !== id) : [...favorites.value, id]);
  }
  const isUncertain = (id: string) => progress.some((s) => s.photo_id === id && s.uncertain);
  const marksOf = (p: Photo): MarkKind[] => [
    ...(favorites.value.includes(p.id) ? (['favorite'] as const) : []),
    ...(selectedMap.has(p.id) ? (['pick'] as const) : []),
    ...(isUncertain(p.id) ? (['uncertain'] as const) : []),
  ];
  function setPhoto(id: string, checked: boolean) {
    if (!editable || autosave.blocked || autosave.recovery) return;
    if (checked) setFresh({ id, kind: 'pick' });
    changeSelection(
      checked
        ? [...selected.filter((s) => s.photo_id !== id), { photo_id: id, note: '' }]
        : selected.filter((s) => s.photo_id !== id),
    );
  }
  async function save(lock = false) {
    await favorites.flush();
    await autosave.flush();
    if (lock) {
      await command('selection_lock', {
        expected_version: autosave.getVersion(),
        expected_total: selectionPricing(b, counts.solo, counts.couple).total,
      });
      setReview(false);
    }
  }
  async function upload(f: FormData) {
    const files = f.getAll('photos').filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) throw new Error('Hãy chọn ít nhất một ảnh.');
    const errors: string[] = [],
      retries: OriginalUploadError[] = [];
    for (let i = 0; i < files.length; i++) {
      const label = `Đang upload ${i + 1}/${files.length}: ${files[i]!.name}`;
      setUploadStatus(label);
      try {
        await uploadPhoto(files[i]!, b.id, value(f, 'kind'), undefined, {
          onProgress: (p) => setUploadStatus(`${label} · ${Math.round(p * 100)}%`),
        });
      } catch (e) {
        if (e instanceof OriginalUploadError) retries.push(e);
        errors.push(e instanceof Error ? e.message : 'Upload thất bại.');
      }
    }
    await refresh();
    setOriginalRetries(retries);
    setUploadErrors(errors);
    const saved = files.length - errors.length + retries.length;
    setUploadStatus(
      `Đã upload ${saved}/${files.length} ảnh.` +
        (errors.length > retries.length ? ' Chỉ chọn lại file lỗi để thử lại.' : '') +
        (retries.length ? ' Bản gốc lỗi: bấm “Thử lại bản gốc”, không chọn lại file.' : ''),
    );
  }
  const readOnly = !editable || !autosave.ready || autosave.blocked || !!autosave.recovery;
  // The loupe moves through the photos the filters show; a photo filtered out while open stays.
  const loupeList = focus && !visible.some((p) => p.id === focus.id) ? [focus] : visible;
  const loupeActions: LoupeMarkAction[] = [
    { kind: 'favorite', key: 'f', label: 'Yêu thích', disabled: favoriteLocked },
    { kind: 'pick', key: 'p', label: 'Chọn retouch', disabled: readOnly },
    { kind: 'uncertain', key: 'u', label: 'Đang phân vân', disabled: !editable },
  ];
  function summary() {
    return (
      <>
        <strong>{selected.length} ảnh đã chọn</strong>
        <span>
          {counts.solo}/{b.quote.solo} solo · {counts.couple}/{b.quote.couple} couple
        </span>
        {extras ? (
          <span>
            {extras} ảnh thêm · dự kiến {money(extras * b.quote.extraRate)}
          </span>
        ) : null}
      </>
    );
  }
  return (
    <div className="p-stack p-proofing">
      <AutosaveNotice
        controller={favorites}
        load={favoriteServer}
        label="Ảnh yêu thích"
        describe={(ids) =>
          ids.map((id) => photos.find((p) => p.id === id)?.filename || id).join('\n') ||
          'Chưa có ảnh yêu thích'
        }
      />
      {autosave.storageWarning ? <Notice kind="error">{autosave.storageWarning}</Notice> : null}
      {autosave.recovery ? (
        <Notice>
          Thiết bị này có lựa chọn chưa đồng bộ.{' '}
          <button className="ui-button" onClick={() => autosave.restore(true)}>
            Khôi phục bản trên thiết bị
          </button>{' '}
          <button className="ui-button ui-button--quiet" onClick={() => autosave.restore(false)}>
            Dùng bản máy chủ
          </button>
        </Notice>
      ) : null}
      {autosave.blocked ? (
        <section className="ui-card" role="alert">
          <h3>Cần đối chiếu lựa chọn</h3>
          <p>{autosave.state}</p>
          <ActionButton
            onClick={async () =>
              setServer(
                await api<BookingDetail>(
                  `/api/${admin ? 'admin' : 'client'}/data${admin ? `?booking=${b.id}` : ''}`,
                ),
              )
            }
          >
            Tải bản máy chủ để đối chiếu
          </ActionButton>
          {server ? (
            <>
              <div className="p-two-col">
                <div>
                  <h4>Trên thiết bị · {selected.length} ảnh</h4>
                  {selected.map((s) => (
                    <p key={s.photo_id}>
                      {photoMap.get(s.photo_id)?.filename}: {s.note}
                    </p>
                  ))}
                </div>
                <div>
                  <h4>Máy chủ · {server.selections.length} ảnh</h4>
                  {server.selections.map((s) => (
                    <p key={s.photo_id}>
                      {photoMap.get(s.photo_id)?.filename}: {s.note}
                    </p>
                  ))}
                </div>
              </div>
              <button
                className="ui-button"
                onClick={() => {
                  autosave.resolve(
                    {
                      value: {
                        selections: server.selections,
                        note: server.booking.selection_note || '',
                      },
                      version: server.booking.selection_version,
                    },
                    false,
                  );
                  void refresh();
                }}
              >
                Dùng bản máy chủ
              </button>{' '}
              {!server.booking.selection_locked && server.booking.status === 'selecting' ? (
                <button
                  className="ui-button ui-button--quiet"
                  onClick={() => {
                    autosave.resolve(
                      {
                        value: {
                          selections: server.selections,
                          note: server.booking.selection_note || '',
                        },
                        version: server.booking.selection_version,
                      },
                      true,
                    );
                    setServer(null);
                  }}
                >
                  Lưu lựa chọn trên thiết bị thay bản máy chủ
                </button>
              ) : (
                <Notice>Danh sách đã khóa. Hãy nhờ Melody mở lại nếu cần thay đổi.</Notice>
              )}
            </>
          ) : null}
        </section>
      ) : null}
      {admin ? (
        <section className="ui-card">
          <div className="p-section-head">
            <div>
              <h3>Album preview</h3>
              <p>Giữ tên file gốc để đối chiếu. Preview được thu nhỏ và xóa metadata khi upload.</p>
            </div>
            <span className="ui-badge">
              {b.album_published ? 'Khách đã xem được' : 'Chưa công bố'}
            </span>
          </div>
          {!b.selection_locked ? (
            <Form onSave={upload} label="Upload các ảnh đã chọn">
              <div className="p-form-grid">
                <Field label="Ảnh preview">
                  <input
                    name="photos"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    multiple
                    required
                  />
                </Field>
                <Field label="Loại ảnh">
                  <select name="kind">
                    <option value="solo">Solo</option>
                    <option value="couple">Couple</option>
                  </select>
                </Field>
              </div>
            </Form>
          ) : null}
          {uploadStatus ? <Notice>{uploadStatus}</Notice> : null}
          {uploadErrors.map((e, i) => (
            <Notice kind="error" key={i}>
              {e}
            </Notice>
          ))}
          {originalRetries.length ? (
            <ActionButton
              onClick={async () => {
                const left: OriginalUploadError[] = [];
                for (const [i, item] of originalRetries.entries()) {
                  const label = `Đang tải lại bản gốc ${i + 1}/${originalRetries.length}: ${item.file.name}`;
                  setUploadStatus(label);
                  try {
                    await uploadOriginal(item.file, item.original, (p) =>
                      setUploadStatus(`${label} · ${Math.round(p * 100)}%`),
                    );
                  } catch {
                    left.push(item);
                  }
                }
                setOriginalRetries(left);
                setUploadErrors(left.map((l) => l.message));
                setUploadStatus(
                  left.length
                    ? `Còn ${left.length} bản gốc chưa tải lên được.`
                    : 'Đã tải đủ bản gốc lên Google Drive.',
                );
                await refresh();
              }}
            >
              Thử lại {originalRetries.length} bản gốc
            </ActionButton>
          ) : null}
          <div className="p-actions">
            {['shot', 'selecting'].includes(b.status) ? (
              <ActionButton onClick={() => command('album_publish')}>
                Công bố album cho khách
              </ActionButton>
            ) : null}
            {b.selection_locked && ['selecting', 'retouching'].includes(b.status) ? (
              <ActionButton onClick={() => command('selection_reopen')}>
                Mở lại danh sách chọn ảnh
              </ActionButton>
            ) : null}
            {b.selection_locked && b.extra_approved === 0 ? (
              <ActionButton onClick={() => command('extra_approve')}>
                Xác nhận phí ảnh thêm đã thỏa thuận
              </ActionButton>
            ) : null}
            <CopyButton
              label="Sao chép danh sách cho hậu kỳ"
              text={selected
                .map(
                  (s) =>
                    `${photoMap.get(s.photo_id)?.filename || s.photo_id}${s.note ? ` — ${s.note}` : ''}`,
                )
                .join('\n')}
            />
          </div>
        </section>
      ) : null}
      {!coverSeen && b.album_published && photos.length ? (
        <GalleryCover
          title={b.concept || 'Album của bạn'}
          details={[
            b.starts_at ? coverDate.format(new Date(b.starts_at)) : '',
            modeNames[b.mode],
            b.location,
          ].filter(Boolean)}
          count={photos.length}
          photo={{
            src: imageUrl(photos[0]!),
            alt: `Ảnh mở đầu album: ${photos[0]!.filename}`,
            width: photos[0]!.width,
            height: photos[0]!.height,
            color: photos[0]!.dominant_color,
          }}
          onEnter={() => {
            try {
              sessionStorage.setItem(COVER_KEY, 'seen');
            } catch {}
            setCoverSeen(true);
          }}
        />
      ) : (
        <section className="ui-card">
          <div className="p-proof-phases" role="group" aria-label="Hai vòng chọn ảnh">
            <button
              className="ui-button ui-button--quiet"
              aria-pressed={phase === 'discover'}
              onClick={() => {
                setPhase('discover');
                setFilter('all');
              }}
            >
              Khám phá · {favorites.value.length} yêu thích
            </button>
            <button
              className="ui-button ui-button--quiet"
              aria-pressed={phase === 'retouch'}
              onClick={() => {
                setPhase('retouch');
                setFilter(favorites.value.length ? 'favorites' : 'all');
              }}
            >
              Chọn retouch · {selected.length} ảnh
            </button>
          </div>
          <p>
            {phase === 'discover'
              ? 'Đánh dấu yêu thích để lọc dần. Bạn cũng có thể chọn retouch trực tiếp; chỉ ảnh retouch mới tính vào gói.'
              : 'Xem lại ảnh yêu thích hoặc toàn album để quyết định retouch. Đánh dấu yêu thích không làm phát sinh phí.'}
          </p>
          <small role="status">Yêu thích: {favorites.state}</small>
          {admin && editable ? (
            <Notice>
              Chỉ chọn/chốt thay khách sau khi đã trao đổi hoặc theo điều khoản quá hạn. Thao tác
              chốt ghi nhận người thực hiện là Melody.
            </Notice>
          ) : null}
          <div className="p-section-head">
            <div>
              <h3>{admin ? 'Ảnh và lựa chọn của khách' : 'Những frame bạn muốn giữ lại'}</h3>
              <p>
                Trong gói: {b.quote.solo} solo{b.quote.couple ? ` + ${b.quote.couple} couple` : ''}.
                Chọn thêm: {money(b.quote.extraRate)}/ảnh.
              </p>
            </div>
            <span className="ui-badge">{b.selection_locked ? 'Đã chốt' : 'Bản nháp'}</span>
          </div>
          <div className="p-selection-summary">{summary()}</div>
          {extras ? (
            <Notice>
              Phí ảnh thêm sẽ tự cập nhật vào hóa đơn khi bạn xác nhận chốt danh sách. Thả tim và
              lưu bản nháp chưa phát sinh phí.
            </Notice>
          ) : null}
          <Field label="Lưu ý chung khi chọn ảnh">
            <textarea
              rows={3}
              maxLength={3000}
              disabled={readOnly}
              value={autosave.value.note}
              onChange={(event) => autosave.change({ ...autosave.value, note: event.target.value })}
            />
          </Field>
          <div className="p-form-grid">
            <Field label="Tìm tên file ảnh">
              <input value={search} onChange={(e) => setSearch(e.target.value)} type="search" />
            </Field>
            <Field label="Outfit / concept">
              <select value={group} onChange={(e) => setGroup(e.target.value)}>
                <option value="*">Tất cả các nhóm</option>
                {[...new Set(photos.map((p) => p.group_name || ''))].map((g) => (
                  <option key={g} value={g}>
                    {g || 'Nhóm chung'}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {lastPhoto && photos.some((p) => p.id === lastPhoto) ? (
            <button
              type="button"
              className="ui-button ui-button--quiet"
              onClick={() => openPhoto(photos.find((p) => p.id === lastPhoto)!)}
            >
              Tiếp tục ảnh đang xem
            </button>
          ) : null}
          {progressError ? <Notice kind="error">{progressError}</Notice> : null}
          {admin && visible.length ? (
            <details>
              <summary>Gán nhóm cho ảnh đang lọc ({visible.length})</summary>
              <Form
                label="Gán nhóm cho ảnh đang lọc"
                onSave={(f) =>
                  command('photo_group', {
                    photos: visible.map((p) => p.id),
                    group: value(f, 'group'),
                  })
                }
              >
                <Field label="Tên outfit hoặc concept">
                  <input name="group" maxLength={100} placeholder="Để trống để dùng Nhóm chung" />
                </Field>
              </Form>
            </details>
          ) : null}
          <div className="p-filter" role="group" aria-label="Lọc ảnh">
            {[
              ['all', 'Tất cả'],
              ['favorites', 'Yêu thích'],
              ['selected', 'Đã chọn'],
              ['solo', 'Solo'],
              ['couple', 'Couple'],
              ['seen', 'Đã xem'],
              ['unseen', 'Chưa xem'],
              ['uncertain', 'Đang phân vân'],
            ].map(([id, label]) => (
              <button
                type="button"
                key={id}
                aria-pressed={filter === id}
                onClick={() => setFilter(id!)}
              >
                {label}
              </button>
            ))}
          </div>
          {visible.length ? (
            <div className="sheet-panel" data-photo-theme="dark">
              <ul
                className="contact-sheet sheet-grid"
                aria-label="Ảnh trong album"
                style={{ '--sheet-row-base': compact ? '130px' : '230px' } as CSSProperties}
              >
                {visible.slice(currentPage * 24, currentPage * 24 + 24).map((p) => {
                  const s = selectedMap.get(p.id);
                  const favorite = favorites.value.includes(p.id);
                  const votes = detail.upgrade?.votes.find((v) => v.photo_id === p.id)?.count;
                  return (
                    <li
                      key={p.id}
                      className="contact-sheet__item sheet-frame"
                      data-selected={!!s}
                      style={{ '--ratio': ratioOf(p.width, p.height) } as CSSProperties}
                    >
                      <button
                        type="button"
                        className="contact-sheet__open"
                        onClick={() => openPhoto(p)}
                        aria-label={`Xem ${p.filename}`}
                      >
                        <PhotoFrame
                          src={imageUrl(p)}
                          alt=""
                          width={p.width}
                          height={p.height}
                          color={p.dominant_color}
                        >
                          {marksOf(p).map((mark) => (
                            <ChinagraphMark
                              key={mark}
                              kind={mark}
                              draw={fresh?.id === p.id && fresh.kind === mark}
                            />
                          ))}
                        </PhotoFrame>
                      </button>
                      <div className="sheet-caption">
                        <label className="sheet-select">
                          <input
                            type="checkbox"
                            checked={!!s}
                            disabled={readOnly}
                            onChange={(e) => setPhoto(p.id, e.target.checked)}
                          />
                          <span className="sheet-filename">{p.filename}</span>
                        </label>
                        <button
                          type="button"
                          className="sheet-favorite"
                          aria-label={`${favorite ? 'Bỏ yêu thích' : 'Yêu thích'} ${p.filename}`}
                          aria-pressed={favorite}
                          disabled={favoriteLocked}
                          onClick={() => toggleFavorite(p.id)}
                        >
                          {favorite ? 'Đã thích' : 'Thích'}
                        </button>
                        {s || votes ? (
                          <p className="sheet-meta">
                            {s ? (
                              <button
                                type="button"
                                className="sheet-note"
                                onClick={() => openPhoto(p)}
                              >
                                {s.note ? 'Xem / sửa ghi chú' : 'Thêm ghi chú'}
                              </button>
                            ) : null}
                            {votes ? <span>{votes} bình chọn</span> : null}
                          </p>
                        ) : null}
                        {admin ? (
                          <div className="sheet-admin">
                            <small>
                              {p.kind === 'solo' ? 'Solo' : 'Couple'},{' '}
                              {p.group_name || 'Nhóm chung'},{' '}
                              {progress.some((x) => x.photo_id === p.id && x.seen)
                                ? 'khách đã xem'
                                : 'khách chưa xem'}
                            </small>
                            {!b.selection_locked ? (
                              <details>
                                <summary>Quản lý ảnh</summary>
                                <Form
                                  label="Lưu ảnh"
                                  onSave={async (f) => {
                                    await autosave.flush();
                                    await command('photo_update', {
                                      id: p.id,
                                      kind: value(f, 'kind'),
                                      sort_order: number(f, 'order'),
                                    });
                                  }}
                                >
                                  <Field label="Thứ tự">
                                    <input
                                      name="order"
                                      type="number"
                                      min="0"
                                      max="100000"
                                      defaultValue={p.sort_order}
                                    />
                                  </Field>
                                  <Field label="Loại ảnh">
                                    <select name="kind" defaultValue={p.kind}>
                                      <option value="solo">Solo</option>
                                      <option value="couple">Couple</option>
                                    </select>
                                  </Field>
                                </Form>
                                {detail.proofs.some((proof) => proof.photo_id === p.id) ? (
                                  <p className="p-muted">
                                    Giữ frame gốc để đối chiếu các bản duyệt đã có.
                                  </p>
                                ) : (
                                  <ActionButton
                                    danger
                                    onClick={async () => {
                                      await autosave.flush();
                                      await command('photo_remove', { id: p.id });
                                    }}
                                  >
                                    Gỡ khỏi album
                                  </ActionButton>
                                )}
                              </details>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <Empty
              title={photos.length ? 'Không có ảnh trong bộ lọc này.' : 'Album đang được chuẩn bị.'}
            >
              Melody sẽ thông báo khi preview sẵn sàng.
            </Empty>
          )}
          {visible.length > 24 ? (
            <div className="p-pagination">
              <button
                type="button"
                className="ui-button"
                disabled={!currentPage}
                onClick={() => setPage((p) => p - 1)}
              >
                Trang trước
              </button>
              <span>
                {currentPage + 1}/{Math.ceil(visible.length / 24)} · {visible.length} ảnh
              </span>
              <button
                type="button"
                className="ui-button"
                disabled={(currentPage + 1) * 24 >= visible.length}
                onClick={() => setPage((p) => p + 1)}
              >
                Trang sau
              </button>
            </div>
          ) : null}
          <div className="p-selection-dock">
            <div className="p-dock-summary">
              {summary()}
              <small role="status">{b.selection_locked ? 'Đã chốt' : autosave.state}</small>
            </div>
            <div className="p-actions">
              <button className="ui-button ui-button--quiet" onClick={() => setCompact(!compact)}>
                {compact ? 'Ảnh lớn' : 'Lưới gọn'}
              </button>
              <button
                className="ui-button ui-button--quiet"
                disabled={compare.length !== 2}
                onClick={() => setComparing(true)}
              >
                So sánh {compare.length}/2
              </button>
              {editable ? (
                <>
                  <ActionButton onClick={() => save()}>Lưu nháp lựa chọn</ActionButton>
                  <button
                    className="ui-button"
                    aria-label="Xem lại & chốt ảnh"
                    disabled={!selected.length || readOnly}
                    onClick={() => setReview(true)}
                  >
                    <span className="p-dock-label-long">Xem lại & chốt ảnh</span>
                    <span className="p-dock-label-short">Xem & chốt</span>
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </section>
      )}
      <dialog
        ref={dialog}
        className="p-lightbox"
        aria-label="Xem lại và so sánh ảnh"
        onClose={close}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <button type="button" className="ui-button p-dialog-close" onClick={close}>
          Đóng
        </button>
        {review ? (
          <section className="p-stack">
            <h2>Xem lại danh sách retouch</h2>
            <div className="p-selection-summary">{summary()}</div>
            <Notice>
              Chốt danh sách đồng nghĩa xác nhận tổng tiền dưới đây. Sau khi chốt, cần Melody mở lại
              để đổi ảnh.
            </Notice>
            <dl className="studio-price-review">
              <dt>Phí ảnh thêm</dt>
              <dd>{money(selectionPricing(b, counts.solo, counts.couple).additional)}</dd>
              <dt>Tổng thanh toán sau khi chốt</dt>
              <dd>{money(selectionPricing(b, counts.solo, counts.couple).total)}</dd>
              <dt>Còn phải thanh toán</dt>
              <dd>{money(selectionPricing(b, counts.solo, counts.couple).due)}</dd>
            </dl>
            {autosave.value.note ? (
              <p className="p-prewrap">Lưu ý chung: {autosave.value.note}</p>
            ) : null}
            <ul className="p-list">
              {selected.map((s) => (
                <li key={s.photo_id}>
                  <strong>{photoMap.get(s.photo_id)?.filename}</strong>
                  {s.note ? ` — ${s.note}` : ' · Không có ghi chú'}
                </li>
              ))}
            </ul>
            <ActionButton onClick={() => save(true)}>
              Chốt {selected.length} ảnh & xác nhận tổng tiền
            </ActionButton>
          </section>
        ) : null}
        {comparing ? (
          <section>
            <h2>So sánh hai khung hình</h2>
            <div className="p-compare-switch p-filter">
              {compare.map((id, i) => (
                <button
                  key={id}
                  aria-pressed={compareIndex === i}
                  onClick={() => setCompareIndex(i)}
                >
                  Ảnh {i === 0 ? 'A' : 'B'}
                </button>
              ))}
            </div>
            <div className="p-compare-grid">
              {compare.map((id, i) => {
                const p = photoMap.get(id);
                return p ? (
                  <figure key={id} className={compareIndex === i ? 'is-active' : ''}>
                    <img src={imageUrl(p)} alt={p.filename} />
                    <figcaption>{p.filename}</figcaption>
                    {editable ? (
                      <label className="p-compare-select">
                        <input
                          type="checkbox"
                          checked={selectedMap.has(id)}
                          disabled={readOnly}
                          onChange={(e) => setPhoto(id, e.target.checked)}
                        />{' '}
                        Chọn ảnh này
                      </label>
                    ) : null}
                  </figure>
                ) : null;
              })}
            </div>
          </section>
        ) : null}
      </dialog>
      {focus ? (
        <Loupe
          title={b.concept || 'Album của bạn'}
          photos={loupeList.map((p) => ({
            id: p.id,
            src: imageUrl(p),
            alt: p.filename,
            width: p.width,
            height: p.height,
            color: p.dominant_color,
            filename: p.filename,
            exif: p.exif,
            takenAt: p.taken_at,
            marks: marksOf(p),
          }))}
          index={Math.max(
            0,
            loupeList.findIndex((p) => p.id === focus.id),
          )}
          onIndexChange={(i) => openPhoto(loupeList[i]!)}
          onClose={() => setFocus(null)}
          actions={loupeActions}
          onToggleMark={(photo, kind) => {
            if (kind === 'favorite') toggleFavorite(photo.id);
            else if (kind === 'pick') setPhoto(photo.id, !selectedMap.has(photo.id));
            else if (kind === 'uncertain') {
              const p = photoMap.get(photo.id);
              if (p) void markPhoto(p, !isUncertain(p.id));
            }
          }}
        >
          <div className="loupe__extra">
            {selectedMap.has(focus.id) ? (
              <Field label="Ghi chú frame">
                <textarea
                  rows={3}
                  maxLength={1000}
                  disabled={readOnly}
                  value={selectedMap.get(focus.id)?.note || ''}
                  onChange={(e) =>
                    changeSelection(
                      selected.map((s) =>
                        s.photo_id === focus.id ? { ...s, note: e.target.value } : s,
                      ),
                    )
                  }
                />
              </Field>
            ) : editable ? (
              <p className="loupe__hint">Chọn retouch để thêm ghi chú cho hậu kỳ.</p>
            ) : null}
            <button
              type="button"
              className="loupe__button"
              aria-pressed={compare.includes(focus.id)}
              disabled={!compare.includes(focus.id) && compare.length === 2}
              onClick={() =>
                setCompare((a) =>
                  a.includes(focus.id) ? a.filter((id) => id !== focus.id) : [...a, focus.id],
                )
              }
            >
              {compare.includes(focus.id) ? 'Bỏ so sánh' : `So sánh ảnh (${compare.length}/2)`}
            </button>
            {admin && focus.original_path ? (
              <a
                className="loupe__link"
                href={`/api/admin/originals/open?booking=${b.id}&target=photo&id=${focus.id}`}
                target="_blank"
                rel="noopener"
              >
                Mở bản gốc trên Google Drive
              </a>
            ) : null}
          </div>
        </Loupe>
      ) : null}
    </div>
  );
}
