import { useState } from 'react';
import type { Annotation, BookingDetail } from '../../lib/portal/types';
import type { Action } from '../../lib/portal/validation';
import { Field, Form, Notice, uploadPhoto, value } from './ui';
import ImageComparison from '../ImageComparison';
import ProofBatchUpload from './ProofBatchUpload';
export default function ProofReview({
  detail,
  admin,
  command,
  refresh,
}: {
  detail: BookingDetail;
  admin: boolean;
  command: (a: Action, d?: unknown) => Promise<unknown>;
  refresh: () => Promise<void>;
}) {
  const { booking: b, photos, proofs = [] } = detail;
  const [proofId, setProofId] = useState(proofs[0]?.id || '');
  const [pins, setPins] = useState<Annotation[]>([]);
  const [point, setPoint] = useState({ x: 0.5, y: 0.5 });
  const [pinMode, setPinMode] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [compare, setCompare] = useState(false),
    [beforeId, setBeforeId] = useState('original');
  const active = proofs.find((p) => p.id === proofId) || proofs[0];
  const frame = photos.find((p) => p.id === active?.photo_id);
  const oldPins = detail.revisions.flatMap((r) =>
    (r.annotations || []).map((pin) => ({ ...pin, status: r.status })),
  );
  const canRevise =
    !admin &&
    b.status === 'delivered' &&
    !detail.revisions.some((r) => r.status === 'open') &&
    detail.revisions.filter((r) => r.status !== 'rejected').length < b.quote.revisionLimit;
  return (
    <section className="ui-card p-stack">
      <div>
        <p className="p-eyebrow">BẢN DUYỆT RETOUCH</p>
        <h3>Xem chi tiết, ghi chú đúng chỗ.</h3>
        <p>
          Mỗi phiên bản được giữ riêng để Melody đối chiếu. Ảnh chất lượng cao nằm trong album
          Drive.
        </p>
      </div>
      {admin ? (
        <Form
          key={proofs.length}
          label="Upload phiên bản duyệt mới"
          onSave={async (f) => {
            const file = f.get('proof');
            if (!(file instanceof File) || !file.size) throw new Error('Hãy chọn bản duyệt.');
            await uploadPhoto(file, b.id, 'solo', value(f, 'photo'), {
              requestKey: value(f, 'request_key'),
              changeNote: value(f, 'change_note'),
            });
            await refresh();
          }}
        >
          <input type="hidden" name="request_key" defaultValue={crypto.randomUUID()} />
          <Field label="Điều chỉnh trong phiên bản này">
            <textarea name="change_note" maxLength={2000} rows={2} />
          </Field>
          <Field label="Frame đã được chọn">
            <select name="photo" required>
              <option value="">Chọn frame gốc</option>
              {detail.selections.map((s) => (
                <option key={s.photo_id} value={s.photo_id}>
                  {photos.find((p) => p.id === s.photo_id)?.filename}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Ảnh retouch dùng để duyệt">
            <input
              name="proof"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              required
            />
          </Field>
        </Form>
      ) : null}
      {admin ? <ProofBatchUpload detail={detail} refresh={refresh} /> : null}
      {active ? (
        <>
          <Field label="Frame và phiên bản">
            <select
              value={active.id}
              onChange={(e) => {
                setProofId(e.target.value);
                setBeforeId('original');
                setCompare(false);
                setPinMode(false);
              }}
            >
              {proofs.map((p) => (
                <option key={p.id} value={p.id}>
                  {photos.find((f) => f.id === p.photo_id)?.filename} · Bản {p.version}
                </option>
              ))}
            </select>
          </Field>
          <div className="p-actions">
            <button className="ui-button ui-button--quiet" onClick={() => setZoom(!zoom)}>
              {zoom ? 'Vừa khung' : 'Phóng to ảnh'}
            </button>
            <button
              type="button"
              className="ui-button ui-button--quiet"
              aria-pressed={compare}
              onClick={() => {
                setCompare(!compare);
                setPinMode(false);
                const previous = proofs.find(
                  (p) => p.photo_id === active.photo_id && p.id !== active.id,
                );
                setBeforeId(previous?.id || 'original');
              }}
            >
              So sánh phiên bản
            </button>
            {canRevise ? (
              <button
                className="ui-button"
                aria-pressed={pinMode}
                onClick={() => setPinMode(!pinMode)}
              >
                {pinMode ? 'Đang đặt điểm ghi chú' : 'Đặt điểm ghi chú'}
              </button>
            ) : null}
          </div>
          {active.change_note ? <Notice>Melody đã điều chỉnh: {active.change_note}</Notice> : null}
          {compare ? (
            <>
              <Field label="Bản dùng để đối chiếu">
                <select value={beforeId} onChange={(e) => setBeforeId(e.target.value)}>
                  <option value="original">Preview gốc</option>
                  {proofs
                    .filter((p) => p.photo_id === active.photo_id && p.id !== active.id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        Bản {p.version}
                      </option>
                    ))}
                </select>
              </Field>
              <ImageComparison
                before={
                  beforeId === 'original'
                    ? `/api/${admin ? 'admin' : 'client'}/media/${active.photo_id}?booking=${b.id}`
                    : `/api/${admin ? 'admin' : 'client'}/media/${beforeId}?proof=1&booking=${b.id}`
                }
                after={`/api/${admin ? 'admin' : 'client'}/media/${active.id}?proof=1&booking=${b.id}`}
                alt={frame?.filename || 'Ảnh retouch'}
                beforeLabel={
                  beforeId === 'original'
                    ? 'Preview gốc'
                    : `Bản ${proofs.find((p) => p.id === beforeId)?.version}`
                }
                afterLabel={`Bản ${active.version}`}
                note={active.change_note}
              />
            </>
          ) : null}
          {pinMode ? (
            <Notice>
              Chạm đúng chi tiết trên ảnh. Hoặc nhập tọa độ phần trăm bên dưới bằng bàn phím.
            </Notice>
          ) : null}
          <div className={`p-proof-scroll ${zoom ? 'is-zoomed' : ''}`}>
            <div className="p-proof-canvas" data-protected-media>
              <img
                draggable={false}
                src={`/api/${admin ? 'admin' : 'client'}/media/${active.id}?proof=1&booking=${b.id}`}
                alt={`${frame?.filename || 'Ảnh retouch'} · bản ${active.version}`}
                onClick={(e) => {
                  if (!pinMode) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  setPoint({
                    x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
                    y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
                  });
                }}
              />
              {[...oldPins, ...pins]
                .filter((p) => p.proofId === active.id)
                .map((pin, i) => (
                  <span
                    className="p-pin"
                    key={`${i}:${pin.x}`}
                    style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }}
                    title={pin.note}
                    aria-label={`Điểm ${i + 1}: ${pin.note}`}
                  >
                    {i + 1}
                  </span>
                ))}
              {pinMode ? (
                <span
                  className="p-pin p-pin--new"
                  style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
                  aria-label="Vị trí ghi chú mới"
                >
                  +
                </span>
              ) : null}
            </div>
          </div>
          <ol className="p-list">
            {oldPins
              .filter((p) => p.proofId === active.id)
              .map((p, i) => (
                <li key={`old${i}`}>
                  {p.note} ·{' '}
                  {p.status === 'open'
                    ? 'Chờ xử lý'
                    : p.status === 'done'
                      ? 'Đã xử lý'
                      : 'Đã phản hồi'}
                </li>
              ))}
          </ol>
          {pinMode && canRevise ? (
            <Form
              reset
              label="Thêm điểm vào yêu cầu"
              onSave={async (f) => {
                setPins((a) => [...a, { proofId: active.id, ...point, note: value(f, 'note') }]);
                setPinMode(false);
              }}
            >
              <div className="p-form-grid">
                <Field label="Vị trí ngang (%)">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={Math.round(point.x * 1000) / 10}
                    onChange={(e) => setPoint((p) => ({ ...p, x: Number(e.target.value) / 100 }))}
                  />
                </Field>
                <Field label="Vị trí dọc (%)">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={Math.round(point.y * 1000) / 10}
                    onChange={(e) => setPoint((p) => ({ ...p, y: Number(e.target.value) / 100 }))}
                  />
                </Field>
              </div>
              <Field label="Chi tiết cần chỉnh ở vị trí này">
                <textarea name="note" required maxLength={1000} rows={2} />
              </Field>
            </Form>
          ) : null}
        </>
      ) : (
        <p>
          Chưa có bản duyệt retouch. Bạn vẫn có thể mô tả yêu cầu bằng tên file sau khi bàn giao.
        </p>
      )}
      {canRevise ? (
        <div className="p-stack">
          <ul className="p-list">
            {pins.map((p, i) => (
              <li key={i}>
                Bản {proofs.find((f) => f.id === p.proofId)?.version}: {p.note}{' '}
                <button
                  className="ui-button ui-button--quiet"
                  onClick={() => setPins((a) => a.filter((_, j) => i !== j))}
                >
                  Bỏ điểm {i + 1}
                </button>
              </li>
            ))}
          </ul>
          <Form
            reset
            label="Gửi yêu cầu chỉnh sửa"
            onSave={async (f) => {
              await command('revision_create', { body: value(f, 'body'), annotations: pins });
              setPins([]);
            }}
          >
            <Field label="Tóm tắt yêu cầu chỉnh sửa">
              <textarea
                name="body"
                required
                maxLength={10000}
                rows={3}
                placeholder="Gom các điều chỉnh vào cùng một đợt. Có thể ghi tên file nếu chưa có bản duyệt."
              />
            </Field>
          </Form>
        </div>
      ) : null}
    </section>
  );
}
