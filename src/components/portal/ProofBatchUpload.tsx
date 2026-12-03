import { useState } from 'react';
import type { BookingDetail } from '../../lib/portal/types';
import { matchProof } from '../../lib/portal/proof-matching';
import { ActionButton, Field, Notice, uploadPhoto } from './ui';
type Entry = {
  id: string;
  file: File;
  photoId: string;
  note: string;
  status: 'queued' | 'uploading' | 'done' | 'error';
  error: string;
  progress?: number;
};
export default function ProofBatchUpload({
  detail,
  refresh,
}: {
  detail: BookingDetail;
  refresh: () => Promise<void>;
}) {
  const [entries, setEntries] = useState<Entry[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const available = detail.photos.filter((p) => detail.selections.some((s) => s.photo_id === p.id));
  const update = (id: string, patch: Partial<Entry>) =>
    setEntries((a) => a.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const invalid = entries.some(
    (e) => !e.photoId || entries.filter((x) => x.photoId === e.photoId).length > 1,
  );
  async function run() {
    if (invalid || busy) return;
    setBusy(true);
    setError('');
    const pending = entries.filter((e) => e.status !== 'done');
    let cursor = 0;
    async function worker() {
      while (cursor < pending.length) {
        const e = pending[cursor++]!;
        update(e.id, { status: 'uploading', error: '' });
        try {
          // Same request key on retry: the saved preview is reused and only the original resent.
          await uploadPhoto(e.file, detail.booking.id, 'solo', e.photoId, {
            requestKey: e.id,
            changeNote: e.note,
            onProgress: (p) => update(e.id, { progress: p }),
          });
          update(e.id, { status: 'done' });
        } catch (error) {
          update(e.id, {
            status: 'error',
            error: error instanceof Error ? error.message : 'Upload thất bại.',
          });
        }
      }
    }
    try {
      await Promise.all([worker(), worker()]);
      await refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="p-batch-upload">
      <summary>Upload bản duyệt theo lô</summary>
      <p>
        Tối đa 50 file. Kiểm tra đối chiếu tên trước khi gửi; mỗi frame chỉ nhận một file trong cùng
        đợt.
      </p>
      <Field label="Chọn các bản retouch">
        <input
          type="file"
          multiple
          disabled={busy}
          accept="image/jpeg,image/png,image/webp,image/avif"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            if (files.length > 50) {
              setError('Chọn tối đa 50 file mỗi đợt.');
              return;
            }
            setError('');
            setEntries(
              files.map((file) => ({
                id: crypto.randomUUID(),
                file,
                photoId: matchProof(file.name, available),
                note: '',
                status: 'queued',
                error: '',
              })),
            );
          }}
        />
      </Field>
      {error ? <Notice kind="error">{error}</Notice> : null}
      {entries.map((e) => (
        <article className="p-batch-row" key={e.id}>
          <strong>{e.file.name}</strong>
          <Field label={`Ghép frame cho ${e.file.name}`}>
            <select
              disabled={busy || e.status === 'done'}
              value={e.photoId}
              onChange={(event) => update(e.id, { photoId: event.target.value })}
            >
              <option value="">Chưa khớp — chọn frame</option>
              {available.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.filename}
                </option>
              ))}
            </select>
          </Field>
          <Field label={`Điều chỉnh cho ${e.file.name}`}>
            <input
              disabled={busy || e.status === 'done'}
              maxLength={2000}
              value={e.note}
              onChange={(event) => update(e.id, { note: event.target.value })}
            />
          </Field>
          <p role="status">
            {
              {
                queued: 'Chờ upload',
                uploading: `Đang upload… ${Math.round((e.progress || 0) * 100)}%`,
                done: 'Đã upload',
                error: 'Lỗi — có thể thử lại',
              }[e.status]
            }
          </p>
          {entries.filter((x) => x.photoId === e.photoId && e.photoId).length > 1 ? (
            <Notice kind="error">
              Nhiều file đang trỏ vào cùng frame. Hãy đổi hoặc bỏ file trước khi gửi.
            </Notice>
          ) : null}
          {e.error ? <Notice kind="error">{e.error}</Notice> : null}
          {!busy && e.status !== 'done' ? (
            <button
              className="p-button p-button--quiet"
              onClick={() => setEntries((a) => a.filter((x) => x.id !== e.id))}
            >
              Bỏ file
            </button>
          ) : null}
        </article>
      ))}
      {entries.length ? (
        <>
          <p>
            {entries.filter((e) => e.status === 'done').length}/{entries.length} file đã xong. Đóng
            trang sẽ bỏ hàng chờ; file đã upload vẫn được giữ.
          </p>
          <ActionButton
            onClick={async () => {
              if (invalid) throw new Error('Hãy xử lý các file chưa khớp hoặc trùng frame.');
              await run();
            }}
          >
            Upload / thử lại file chưa xong
          </ActionButton>
        </>
      ) : null}
    </details>
  );
}
