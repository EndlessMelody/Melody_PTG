import { t, publicHref } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import { money } from '../lib/portal/types';
export interface DemoProps {
  /** `position` is a CSS object-position from the Drive focus point (empty = centre). */
  photos: { url: string; alt: string; position?: string }[];
  amount: number;
  solo: number;
  extraRate: number;
}
export function demoFrame(i: number) {
  const color = ['#8c78bd', '#6c88a6', '#b18291', '#668c86'][i % 4];
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="800" viewBox="0 0 640 800"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${color}"/><stop offset="1" stop-color="#191c30"/></linearGradient></defs><rect width="640" height="800" fill="url(#g)"/><circle cx="320" cy="350" r="160" fill="none" stroke="#ddd6ff" stroke-width="2"/><path d="M160 350h320M320 190v320" stroke="#ddd6ff" opacity=".5"/><text x="40" y="70" fill="#fff" font-family="sans-serif" font-size="18">MELODY / DEMO ${String(i + 1).padStart(2, '0')}</text><text x="40" y="740" fill="#fff" font-family="sans-serif" font-size="22">KHUNG MINH HOA</text></svg>`)}`;
}
export default function DemoPortal({ photos, amount, solo, extraRate }: DemoProps) {
  const [favorites, setFavorites] = useState<number[]>([]),
    [selected, setSelected] = useState<number[]>([]),
    [notes, setNotes] = useState<Record<number, string>>({}),
    [filter, setFilter] = useState('all'),
    [locked, setLocked] = useState(false),
    [focus, setFocus] = useState<number | null>(null),
    [review, setReview] = useState(false),
    [compare, setCompare] = useState<number[]>([]),
    [comparing, setComparing] = useState(false),
    [ab, setAb] = useState(0);
  const modal = useRef<HTMLDialogElement>(null);
  const frames = Array.from({ length: 12 }, (_, i) =>
    photos[i]?.url
      ? { ...photos[i]!, alt: t(photos[i]!.alt) }
      : { url: demoFrame(i), alt: t(`Khung minh họa ${i + 1}`), position: '' },
  );
  useEffect(() => {
    if (focus !== null || review || comparing) modal.current?.showModal();
    else modal.current?.close();
  }, [focus, review, comparing]);
  const visible = frames
    .map((p, i) => ({ ...p, i }))
    .filter(
      (p) =>
        filter === 'all' ||
        (filter === 'favorites' && favorites.includes(p.i)) ||
        (filter === 'selected' && selected.includes(p.i)),
    );
  const toggle = (i: number) =>
    setSelected((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]));
  const close = () => {
    setFocus(null);
    setReview(false);
    setComparing(false);
  };
  return (
    <div className="p-client-shell p-demo-shell">
      <header className="p-demo-banner">
        <strong>{t('DEMO · Dữ liệu minh họa')}</strong>
        <span>{t('Không tạo booking, giữ lịch hay ghi nhận thanh toán thật.')}</span>
        <a href={publicHref('/')}>{t('Về Melody')}</a>
      </header>
      <main id="portal-main" className="p-client-main">
        <div className="p-section-head">
          <div>
            <p className="p-eyebrow">{t('THỬ TRẢI NGHIỆM KHÁCH HÀNG')}</p>
            <h1>{t('Câu chuyện của bạn, từ những frame đầu tiên.')}</h1>
            <p>
              {t('Khách demo · Gói Studio Solo hiện tại')} {t(money(amount))}, {solo}{' '}
              {t('ảnh retouch. Khung minh họa không phải ảnh portfolio.')}
            </p>
          </div>
          <button
            className="p-button p-button--quiet"
            onClick={() => {
              setFavorites([]);
              setSelected([]);
              setNotes({});
              setLocked(false);
              setCompare([]);
              setFilter('all');
            }}
          >
            {t('Đặt lại demo')}
          </button>
        </div>
        <div className="p-note">
          <h2>{t('Thử chọn một vài khung hình')}</h2>
          <p>
            {t(
              'Đánh dấu yêu thích để lọc dần, chọn retouch, mở ảnh để ghi chú và chọn hai ảnh để so sánh. Mọi thao tác chỉ nằm trên trang demo này.',
            )}
          </p>
        </div>
        <div className="p-filter" role="group" aria-label={t('Lọc ảnh demo')}>
          {[
            ['all', t('Tất cả')],
            ['favorites', t('Yêu thích')],
            ['selected', 'Retouch'],
          ].map(([id, label]) => (
            <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id!)}>
              {label}
            </button>
          ))}
        </div>
        <div className="p-photo-grid">
          {visible.map((p) => (
            <article className={`p-photo ${selected.includes(p.i) ? 'is-selected' : ''}`} key={p.i}>
              <button
                className="p-photo-open"
                aria-label={t(`Xem demo ${p.i + 1}`)}
                onClick={() => setFocus(p.i)}
              >
                <img
                  src={p.url}
                  alt={p.alt}
                  width="640"
                  height="800"
                  loading="lazy"
                  data-drive-slot={`demo-${p.i + 1}`}
                  style={p.position ? { objectPosition: p.position } : undefined}
                />
              </button>
              <div className="p-photo-caption">
                <button
                  className="p-favorite-button"
                  aria-pressed={favorites.includes(p.i)}
                  onClick={() =>
                    setFavorites((a) =>
                      a.includes(p.i) ? a.filter((x) => x !== p.i) : [...a, p.i],
                    )
                  }
                >
                  {favorites.includes(p.i) ? t('♥ Yêu thích') : t('♡ Yêu thích')}
                </button>
                <label>
                  <input
                    type="checkbox"
                    checked={selected.includes(p.i)}
                    disabled={locked}
                    onChange={() => toggle(p.i)}
                  />
                  Retouch DEMO-{String(p.i + 1).padStart(2, '0')}
                </label>
                <button
                  className="p-button p-button--quiet"
                  disabled={!compare.includes(p.i) && compare.length === 2}
                  aria-pressed={compare.includes(p.i)}
                  onClick={() =>
                    setCompare((a) => (a.includes(p.i) ? a.filter((x) => x !== p.i) : [...a, p.i]))
                  }
                >
                  {t('So sánh ảnh')}
                </button>
              </div>
            </article>
          ))}
        </div>
        <div className="p-selection-dock">
          <div className="p-dock-summary">
            <strong>
              {selected.length}/{solo} {t('ảnh retouch ·')} {favorites.length} {t('yêu thích')}
            </strong>
            <span>
              {t('Phí thêm minh họa:')} {t(money(Math.max(0, selected.length - solo) * extraRate))}
            </span>
            <small>{locked ? t('Đã chốt trong demo') : t('Chưa gửi yêu cầu thật')}</small>
          </div>
          <div className="p-actions">
            <button
              className="p-button p-button--quiet"
              disabled={compare.length !== 2}
              onClick={() => setComparing(true)}
            >
              {t('So sánh')} {compare.length}/2
            </button>
            <button
              className="p-button"
              disabled={!selected.length || locked}
              onClick={() => setReview(true)}
            >
              {t('Xem lại & chốt demo')}
            </button>
          </div>
        </div>
        {locked ? (
          <section className="p-card p-demo-finish">
            <h2>{t('Bạn đã thử xong bước chọn ảnh.')}</h2>
            <p>
              {t(
                'Trong booking thật, Melody sẽ nhận danh sách và ghi chú để hậu kỳ. Ảnh hoàn thiện được bàn giao qua Drive.',
              )}
            </p>
            <a className="p-button" href={publicHref('/?mode=studio#contact')}>
              {t('Trao đổi về một buổi chụp thật')}
            </a>
          </section>
        ) : null}
      </main>
      <dialog
        ref={modal}
        className="p-lightbox"
        aria-label={t('Ảnh và danh sách demo')}
        onClose={close}
      >
        <button className="p-button p-dialog-close" onClick={close}>
          {t('Đóng')}
        </button>
        {focus !== null ? (
          <>
            <img src={frames[focus]!.url} alt={frames[focus]!.alt} />
            <h2>DEMO-{String(focus + 1).padStart(2, '0')}</h2>
            <label className="p-field">
              {t('Ghi chú demo')}
              <textarea
                maxLength={1000}
                rows={3}
                disabled={locked}
                value={notes[focus] || ''}
                onChange={(e) => setNotes((n) => ({ ...n, [focus]: e.target.value }))}
              />
            </label>
            <label className="p-check-row">
              <input
                type="checkbox"
                checked={selected.includes(focus)}
                disabled={locked}
                onChange={() => toggle(focus)}
              />
              {t('Chọn retouch')}
            </label>
          </>
        ) : null}
        {comparing ? (
          <>
            <h2>{t('So sánh hai khung demo')}</h2>
            <div className="p-filter p-compare-switch">
              {compare.map((id, i) => (
                <button key={id} onClick={() => setAb(i)} aria-pressed={ab === i}>
                  {t('Ảnh')} {i === 0 ? 'A' : 'B'}
                </button>
              ))}
            </div>
            <div className="p-compare-grid">
              {compare.map((id, i) => (
                <figure key={id} className={ab === i ? 'is-active' : ''}>
                  <img src={frames[id]!.url} alt={frames[id]!.alt} />
                  <figcaption>DEMO-{id + 1}</figcaption>
                </figure>
              ))}
            </div>
          </>
        ) : null}
        {review ? (
          <>
            <h2>{t('Xem lại danh sách demo')}</h2>
            <p>
              {selected.length} {t('ảnh · phần thêm minh họa')}{' '}
              {t(money(Math.max(0, selected.length - solo) * extraRate))}
            </p>
            <ul className="p-list">
              {selected.map((id) => (
                <li key={id}>
                  DEMO-{id + 1}: {notes[id] || t('Không có ghi chú')}
                </li>
              ))}
            </ul>
            <button
              className="p-button"
              onClick={() => {
                setLocked(true);
                close();
              }}
            >
              {t('Chốt trong demo')}
            </button>
            <p>{t('Thao tác này không tạo booking hoặc thanh toán thật.')}</p>
          </>
        ) : null}
      </dialog>
    </div>
  );
}
