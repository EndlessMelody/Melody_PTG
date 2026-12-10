import { useState } from 'react';
import { emptyUpgrade } from '../../lib/portal/client-upgrade';
import type { Annotation } from '../../lib/portal/types';
import { Field, Form, Notice, value } from './ui';
import type { UpgradeProps } from './upgrade-ui';
export default function SampleReview({ detail, admin, command }: UpgradeProps) {
  const b = detail.booking,
    u = { ...emptyUpgrade(), ...detail.upgrade };
  const [proofId, setProofId] = useState(''),
    [pins, setPins] = useState<Annotation[]>([]),
    [point, setPoint] = useState({ x: 0.5, y: 0.5 }),
    [pinMode, setPinMode] = useState(false);
  const activeId = u.sample_proofs.includes(proofId) ? proofId : u.sample_proofs[0];
  const active = detail.proofs.find((p) => p.id === activeId);
  const canReply =
    !admin && u.sample_required && u.sample_status === 'pending' && b.status === 'retouching';
  const latest = detail.proofs.filter(
    (p) =>
      !detail.proofs.some((other) => other.photo_id === p.photo_id && other.version > p.version),
  );
  const status = {
    disabled: 'Chưa bật',
    draft: 'Đang chuẩn bị mẫu',
    pending: 'Chờ khách duyệt',
    approved: 'Đã duyệt hướng chỉnh',
    changes: 'Khách muốn điều chỉnh',
  };
  if (!admin && !u.sample_required && !u.sample_rounds.length) return null;
  return (
    <section className="ui-card p-stack" aria-label="Duyệt retouch mẫu">
      <div className="p-section-head">
        <div>
          <p className="p-eyebrow">TRƯỚC KHI HOÀN THIỆN CẢ BỘ</p>
          <h3>Cùng thống nhất hướng retouch</h3>
        </div>
        <span className="ui-badge">{status[u.sample_status]}</span>
      </div>
      {admin && !['completed', 'cancelled'].includes(b.status) ? (
        <details>
          <summary>Thiết lập duyệt mẫu cho booking</summary>
          <Form
            key={u.sample_version}
            label="Lưu thiết lập duyệt mẫu"
            onSave={(f) =>
              command('sample_settings', {
                expected_version: u.sample_version,
                required: value(f, 'required') === 'yes',
                reason: value(f, 'reason'),
              })
            }
          >
            <Field label="Duyệt retouch mẫu">
              <select name="required" defaultValue={u.sample_required ? 'yes' : 'no'}>
                <option value="no">Không yêu cầu duyệt mẫu</option>
                <option value="yes" disabled={b.status === 'delivered' && !u.sample_required}>
                  Khách duyệt trước khi bàn giao
                </option>
              </select>
            </Field>
            <Field label="Lý do thay đổi yêu cầu">
              <input name="reason" maxLength={2000} placeholder="Bắt buộc khi tắt yêu cầu đã bật" />
            </Field>
          </Form>
        </details>
      ) : null}
      {admin && u.sample_required && b.status === 'retouching' ? (
        <Form
          key={`publish:${u.sample_version}:${detail.proofs.length}`}
          label="Gửi bộ mẫu cho khách"
          onSave={(f) =>
            command('sample_publish', {
              expected_version: u.sample_version,
              proofs: f.getAll('proof').map(String),
              note: value(f, 'note'),
            })
          }
        >
          <p>Chọn 1–3 bản retouch mới nhất. Bộ mới cần được khách xác nhận lại.</p>
          <div className="p-checklist">
            {latest.map((p) => (
              <label key={p.id}>
                <input
                  name="proof"
                  type="checkbox"
                  value={p.id}
                  defaultChecked={u.sample_proofs.includes(p.id)}
                />
                <span>
                  {detail.photos.find((f) => f.id === p.photo_id)?.filename} · bản {p.version}
                </span>
              </label>
            ))}
          </div>
          {!latest.length ? (
            <Notice>Upload bản retouch trong phần Bản duyệt bên dưới trước khi gửi mẫu.</Notice>
          ) : null}
          <Field label="Hướng chỉnh của bộ mẫu">
            <textarea name="note" rows={2} maxLength={2000} defaultValue={u.sample_note} />
          </Field>
        </Form>
      ) : null}
      {u.sample_proofs.length ? (
        <>
          <p>{u.sample_note}</p>
          <Field label="Ảnh mẫu đang duyệt">
            <select
              value={activeId || ''}
              onChange={(e) => {
                setProofId(e.target.value);
                setPinMode(false);
              }}
            >
              {u.sample_proofs.map((id) => {
                const p = detail.proofs.find((p) => p.id === id);
                return (
                  <option key={id} value={id}>
                    {detail.photos.find((f) => f.id === p?.photo_id)?.filename || 'Ảnh mẫu'} · bản{' '}
                    {p?.version}
                  </option>
                );
              })}
            </select>
          </Field>
          {active ? (
            <div className="p-sample-canvas" data-protected-media>
              <img
                draggable={false}
                src={`/api/${admin ? 'admin' : 'client'}/media/${active.id}?proof=1&booking=${b.id}`}
                alt={`Ảnh mẫu bản ${active.version}`}
                width="1000"
                height="700"
                onClick={(e) => {
                  if (!pinMode) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  setPoint({
                    x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
                    y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
                  });
                }}
              />
              {[...u.sample_rounds.flatMap((r) => r.annotations || []), ...pins]
                .filter((p) => p.proofId === activeId)
                .map((p, i) => (
                  <span
                    key={`${i}:${p.note}`}
                    className="p-pin"
                    style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
                    title={p.note}
                  >
                    {i + 1}
                  </span>
                ))}
              {pinMode ? (
                <span
                  className="p-pin p-pin--new"
                  style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
                >
                  +
                </span>
              ) : null}
            </div>
          ) : null}
        </>
      ) : u.sample_required ? (
        <Notice>Melody đang chuẩn bị ảnh mẫu cho bạn.</Notice>
      ) : null}
      {canReply && active ? (
        <>
          <button
            type="button"
            className="ui-button ui-button--quiet"
            aria-pressed={pinMode}
            onClick={() => setPinMode((v) => !v)}
          >
            Đánh dấu chi tiết trên ảnh mẫu
          </button>
          {pinMode ? (
            <Form
              label="Thêm ghi chú mẫu"
              reset
              onSave={async (f) => {
                setPins((p) => [...p, { proofId: active.id, ...point, note: value(f, 'note') }]);
                setPinMode(false);
              }}
            >
              <div className="p-form-grid">
                <Field label="Điểm ngang trên ảnh mẫu (%)">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={Math.round(point.x * 1000) / 10}
                    onChange={(e) => setPoint((p) => ({ ...p, x: Number(e.target.value) / 100 }))}
                  />
                </Field>
                <Field label="Điểm dọc trên ảnh mẫu (%)">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={Math.round(point.y * 1000) / 10}
                    onChange={(e) => setPoint((p) => ({ ...p, y: Number(e.target.value) / 100 }))}
                  />
                </Field>
              </div>
              <Field label="Chi tiết cần chỉnh trên ảnh mẫu">
                <textarea name="note" required maxLength={1000} rows={2} />
              </Field>
            </Form>
          ) : null}
          {pins.map((p, i) => (
            <div className="p-row" key={`${i}:${p.note}`}>
              <span>
                {i + 1}. {p.note}
              </span>
              <button
                className="ui-button ui-button--quiet"
                type="button"
                onClick={() => setPins((a) => a.filter((_, j) => j !== i))}
              >
                Bỏ ghi chú {i + 1}
              </button>
            </div>
          ))}
          <Form
            label="Gửi phản hồi mẫu"
            onSave={async (f) => {
              await command('sample_reply', {
                expected_version: u.sample_version,
                approved: value(f, 'decision') === 'approve',
                body: value(f, 'body'),
                annotations: pins,
              });
              setPins([]);
            }}
          >
            <Field label="Phản hồi hướng retouch">
              <select name="decision">
                <option value="approve">Tôi đồng ý hướng chỉnh của bộ mẫu</option>
                <option value="changes">Tôi muốn điều chỉnh thêm</option>
              </select>
            </Field>
            <Field label="Góp ý cho bộ mẫu">
              <textarea name="body" rows={3} maxLength={3000} />
            </Field>
            <small>Góp ý mẫu không trừ số đợt chỉnh sửa sau bàn giao.</small>
          </Form>
        </>
      ) : null}
      {u.sample_rounds.length ? (
        <details>
          <summary>Lịch sử phản hồi mẫu ({u.sample_rounds.length})</summary>
          {u.sample_rounds.map((r) => (
            <article className="p-thread-item" key={r.version}>
              <strong>
                Bộ mẫu {r.version} · {r.approved ? 'Đồng ý' : 'Điều chỉnh / thay bộ mới'}
              </strong>
              <p>{r.note}</p>
              <p>{r.body}</p>
              {r.annotations.map((p, i) => (
                <p key={i}>
                  Điểm {i + 1}: {p.note}
                </p>
              ))}
            </article>
          ))}
        </details>
      ) : null}
    </section>
  );
}
