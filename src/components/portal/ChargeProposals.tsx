import { emptyUpgrade } from '../../lib/portal/client-upgrade';
import { money } from '../../lib/portal/types';
import { Field, Form, value, number } from './ui';
import type { UpgradeProps } from './upgrade-ui';
export default function ChargeProposals({ detail, admin, command }: UpgradeProps) {
  const proposals = detail.upgrade?.proposals || emptyUpgrade().proposals;
  const editable = !['cancelled', 'completed'].includes(detail.booking.status);
  const labels = {
    pending: 'Chờ khách duyệt',
    approved: 'Khách đã đồng ý',
    discussion: 'Cần trao đổi thêm',
    void: 'Đã hủy',
  };
  return (
    <section className="ui-card p-stack" aria-label="Đề nghị chi phí bổ sung">
      <h3>Thống nhất chi phí bổ sung</h3>
      <p>
        Chỉ khoản được khách đồng ý mới cộng vào tổng thanh toán. Phí ảnh thêm được xác nhận khi
        chốt ảnh.
      </p>
      {proposals.map((p) => (
        <article className="p-thread-item" key={`${p.id}:${p.version}`}>
          <div className="p-row">
            <strong>
              {p.title} · {money(p.amount)}
            </strong>
            <span className="ui-badge">{labels[p.status]}</span>
          </div>
          <p>{p.note}</p>
          {p.response ? <p>Phản hồi: {p.response}</p> : null}
          {!admin && editable && p.status === 'pending' ? (
            <Form
              label="Gửi quyết định về chi phí"
              onSave={(f) =>
                command('charge_reply', {
                  id: p.id,
                  expected_version: p.version,
                  approved: value(f, 'decision') === 'approve',
                  response: value(f, 'response'),
                })
              }
            >
              <Field label="Quyết định">
                <select name="decision">
                  <option value="approve">Đồng ý hạng mục và số tiền này</option>
                  <option value="discuss">Tôi muốn trao đổi thêm</option>
                </select>
              </Field>
              <Field label="Nội dung trao đổi thêm">
                <textarea name="response" rows={2} maxLength={2000} />
              </Field>
            </Form>
          ) : null}
          {admin && editable && ['pending', 'discussion'].includes(p.status) ? (
            <details>
              <summary>Sửa đề nghị và gửi duyệt lại</summary>
              <Form
                label="Gửi lại đề nghị"
                onSave={(f) =>
                  command('charge_propose', {
                    id: p.id,
                    expected_version: p.version,
                    title: value(f, 'title'),
                    amount: number(f, 'amount'),
                    note: value(f, 'note'),
                    request_key: crypto.randomUUID(),
                  })
                }
              >
                <Field label="Hạng mục">
                  <input name="title" defaultValue={p.title} maxLength={300} required />
                </Field>
                <Field label="Số tiền đề nghị">
                  <input
                    name="amount"
                    type="number"
                    min={1}
                    max={1000000000}
                    defaultValue={p.amount}
                    required
                  />
                </Field>
                <Field label="Lý do đề nghị">
                  <textarea name="note" defaultValue={p.note} rows={2} maxLength={2000} required />
                </Field>
              </Form>
            </details>
          ) : null}
          {admin && editable && p.status !== 'void' ? (
            <details>
              <summary>Hủy đề nghị</summary>
              <Form
                label="Hủy đề nghị chi phí"
                onSave={(f) =>
                  command('charge_proposal_void', {
                    id: p.id,
                    expected_version: p.version,
                    reason: value(f, 'reason'),
                  })
                }
              >
                <Field label="Lý do hủy đề nghị">
                  <input name="reason" required maxLength={2000} />
                </Field>
              </Form>
            </details>
          ) : null}
        </article>
      ))}
      {admin && editable ? (
        <Form
          key={proposals.length}
          label="Gửi đề nghị chi phí"
          reset
          onSave={(f) =>
            command('charge_propose', {
              expected_version: 0,
              title: value(f, 'title'),
              amount: number(f, 'amount'),
              note: value(f, 'note'),
              request_key: value(f, 'request_key'),
            })
          }
        >
          <input name="request_key" type="hidden" defaultValue={crypto.randomUUID()} />
          <div className="p-form-grid">
            <Field label="Hạng mục bổ sung">
              <input name="title" required maxLength={300} />
            </Field>
            <Field label="Số tiền bổ sung (VNĐ)">
              <input name="amount" type="number" min={1} max={1000000000} required />
            </Field>
          </div>
          <Field label="Lý do và phạm vi bổ sung">
            <textarea name="note" required rows={2} maxLength={2000} />
          </Field>
        </Form>
      ) : null}
      {!proposals.length && !admin ? <p>Chưa có đề nghị chi phí cần bạn phản hồi.</p> : null}
    </section>
  );
}
