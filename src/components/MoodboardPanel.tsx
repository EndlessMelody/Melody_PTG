import { t, publicHref } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import { getMoodboard, setMoodboard } from '../lib/portal/moodboard';
import type { Moodboard } from '../lib/portal/types';
export default function MoodboardPanel() {
  const [board, setBoard] = useState<Moodboard>({ items: [], note: '' }),
    [status, setStatus] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const update = () => setBoard({ ...getMoodboard() });
    update();
    window.addEventListener('melody:moodboard-update', update);
    return () => window.removeEventListener('melody:moodboard-update', update);
  }, []);
  function change(next: Moodboard) {
    setBoard(next);
    if (!setMoodboard(next))
      setStatus(t('Trình duyệt không lưu được bản nháp. Giữ trang mở đến khi gửi yêu cầu.'));
  }
  function move(index: number, delta: number) {
    const items = [...board.items];
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target]!, items[index]!];
    change({ ...board, items });
  }
  return (
    <>
      <button
        className={`moodboard-trigger ${board.items.length ? 'has-selections' : 'is-empty'}`}
        type="button"
        aria-label={t(`Ý tưởng của bạn, ${board.items.length}/8 ảnh`)}
        onClick={() => dialog.current?.showModal()}
      >
        {board.items.length ? (
          <span className="moodboard-thumbnail-stack" aria-hidden="true">
            {board.items.slice(0, 3).map((p) => (
              <img key={p.key} src={p.url} alt="" width="34" height="42" />
            ))}
          </span>
        ) : (
          <span aria-hidden="true">⊞</span>
        )}
        <span className="moodboard-trigger-copy">
          {t('Ý tưởng của bạn')}
          <small>
            {board.items.length}
            {t('/8 ảnh')}
          </small>
        </span>
      </button>
      <dialog
        ref={dialog}
        className="moodboard-dialog"
        aria-label={t('Ý tưởng cho buổi chụp')}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="moodboard-head">
          <div>
            <p className="eyebrow">YOUR NEXT STORY</p>
            <h2>{t('Cảm hứng bạn muốn mang theo.')}</h2>
          </div>
          <button type="button" onClick={() => dialog.current?.close()}>
            {t('Đóng')}
          </button>
        </div>
        <p>
          {t(
            'Lưu tối đa 8 ảnh công khai và ghi điều bạn thích. Khi gửi yêu cầu chụp, ý tưởng này được chuyển cùng thông tin của bạn.',
          )}
        </p>
        {board.items.length ? (
          <div className="moodboard-items">
            {board.items.map((p, i) => (
              <article key={p.key}>
                <img
                  src={p.url}
                  alt={t(p.alt)}
                  loading="lazy"
                  width="160"
                  height="200"
                  onError={(e) => {
                    e.currentTarget.hidden = true;
                  }}
                />
                <div>
                  <h3>{t(p.title)}</h3>
                  <label>
                    {t('Điều bạn thích ở ảnh này')}
                    <textarea
                      maxLength={500}
                      rows={2}
                      value={p.note}
                      onChange={(e) =>
                        change({
                          ...board,
                          items: board.items.map((item, j) =>
                            j === i ? { ...item, note: e.target.value } : item,
                          ),
                        })
                      }
                    />
                  </label>
                  <div
                    className="moodboard-note-tags"
                    role="group"
                    aria-label={t(`Điểm thích ở ảnh ${i + 1}`)}
                  >
                    {[t('Thích ánh sáng.'), t('Thích màu sắc.'), t('Thích cách pose.')].map(
                      (tag) => (
                        <button
                          type="button"
                          key={tag}
                          aria-pressed={p.note.includes(tag)}
                          onClick={() =>
                            change({
                              ...board,
                              items: board.items.map((item, j) =>
                                j === i
                                  ? {
                                      ...item,
                                      note: (item.note.includes(tag)
                                        ? item.note.replace(tag, '').trim()
                                        : `${item.note} ${tag}`.trim()
                                      ).slice(0, 500),
                                    }
                                  : item,
                              ),
                            })
                          }
                        >
                          {tag.replace(t('Thích '), '').replace('.', '')}
                        </button>
                      ),
                    )}
                  </div>
                  <div className="moodboard-order-actions">
                    <button
                      type="button"
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                      aria-label={t(`Đưa ảnh ${i + 1} lên trước`)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={i === board.items.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label={t(`Đưa ảnh ${i + 1} xuống sau`)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        change({ ...board, items: board.items.filter((_, j) => j !== i) })
                      }
                    >
                      {t('Bỏ ảnh')} {i + 1}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p>{t('Chọn “Lưu vào ý tưởng” ở bộ ảnh hoặc khi xem lớn một khung hình để bắt đầu.')}</p>
        )}
        <label className="moodboard-general">
          {t('Câu chuyện bạn muốn kể')}
          <textarea
            maxLength={1400}
            rows={3}
            value={board.note}
            onChange={(e) => change({ ...board, note: e.target.value })}
          />
        </label>
        <p role="status">{status}</p>
        <a
          className="button button--primary"
          href={publicHref('/#contact')}
          onClick={() => dialog.current?.close()}
        >
          {t('Trao đổi từ những ảnh này ↗')}
        </a>
        <p className="moodboard-hint">
          {t('Bản nháp được giữ tối đa 7 ngày từ lần sửa gần nhất trên thiết bị này.')}
        </p>
      </dialog>
    </>
  );
}
