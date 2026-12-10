import type { Action } from '../../lib/portal/validation';
import { dateTime, type BookingDetail } from '../../lib/portal/types';
import { ActionButton, Field, Form, Notice, api, value } from './ui';
const labels = {
  pending: 'Chờ Melody duyệt',
  approved: 'Đã cho phép giới thiệu',
  declined: 'Melody chưa sử dụng',
  withdrawal_pending: 'Đang chờ Melody gỡ',
  withdrawn: 'Đã rút đồng ý',
};
export default function DeliveryExperience({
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
  const { booking: b, proofs, consents = [], feedback = [] } = detail;
  const media = (id: string) =>
    `/api/${admin ? 'admin' : 'client'}/media/${id}?proof=1&booking=${b.id}`;
  const cover = proofs.find((p) => p.id === b.delivery_cover) || proofs[0];
  const latest = proofs.filter(
    (p, i) => proofs.findIndex((other) => other.photo_id === p.photo_id) === i,
  );
  return (
    <div className="p-stack">
      {b.delivered_at || admin ? (
        <section className="ui-card p-delivery-cover">
          {cover ? (
            <img
              data-protected-media
              draggable={false}
              src={media(cover.id)}
              alt={b.delivery_title || b.concept || 'Bộ ảnh đã hoàn thiện'}
              loading="lazy"
            />
          ) : null}
          <div>
            <p className="p-eyebrow">MELODY / YOUR STORY</p>
            <h2>{b.delivery_title || b.concept || 'Những khung hình dành riêng cho bạn.'}</h2>
            {b.delivery_note ? (
              <p className="p-prewrap">{b.delivery_note}</p>
            ) : (
              <p>Cảm ơn bạn đã cùng Melody tạo nên câu chuyện này.</p>
            )}
            {b.drive_url && (admin || ['delivered', 'completed'].includes(b.status)) ? (
              <a className="ui-button" href={b.drive_url} target="_blank" rel="noopener noreferrer">
                Tải bộ ảnh từ Google Drive
              </a>
            ) : null}
            {b.delivered_at ? (
              <p>
                Bàn giao {dateTime(b.delivered_at)}. Hãy tải về và sao lưu trong khoảng 01 tháng.
              </p>
            ) : null}
          </div>
        </section>
      ) : null}
      {admin ? (
        <section className="ui-card">
          <h3>Chăm chút trang bàn giao</h3>
          <Form
            label="Lưu trang bàn giao"
            onSave={(f) =>
              command('delivery_presentation', {
                title: value(f, 'title'),
                note: value(f, 'note'),
                cover: value(f, 'cover') || null,
              })
            }
          >
            <Field label="Tên bộ ảnh bàn giao">
              <input name="title" maxLength={200} defaultValue={b.delivery_title} />
            </Field>
            <Field label="Lời nhắn riêng cho khách">
              <textarea name="note" rows={3} maxLength={3000} defaultValue={b.delivery_note} />
            </Field>
            <Field label="Ảnh bìa bàn giao">
              <select name="cover" defaultValue={b.delivery_cover || ''}>
                <option value="">Bản duyệt mới nhất</option>
                {proofs.map((p) => (
                  <option value={p.id} key={p.id}>
                    {detail.photos.find((f) => f.id === p.photo_id)?.filename} · Bản {p.version}
                  </option>
                ))}
              </select>
            </Field>
          </Form>
        </section>
      ) : null}
      {b.delivered_at ? (
        <>
          <section className="ui-card">
            <h3>Một lời nhắn sau buổi chụp</h3>
            <p>Góp ý chỉ dành cho bạn và Melody, không tự đăng thành đánh giá công khai.</p>
            {feedback.map((f) => (
              <article className="p-thread-item" key={f.id}>
                <p className="p-prewrap">{f.body}</p>
                <small>{dateTime(f.created_at)}</small>
                {f.response ? (
                  <p>Melody: {f.response}</p>
                ) : admin ? (
                  <Form
                    label="Phản hồi góp ý"
                    onSave={(form) =>
                      command('feedback_resolve', { id: f.id, response: value(form, 'response') })
                    }
                  >
                    <Field label="Lời phản hồi góp ý">
                      <textarea name="response" required maxLength={3000} />
                    </Field>
                  </Form>
                ) : null}
              </article>
            ))}
            {!admin ? (
              <Form
                reset
                label="Gửi góp ý riêng"
                onSave={(f) =>
                  command('feedback_create', {
                    body: value(f, 'body'),
                    request_key: value(f, 'request_key'),
                  })
                }
              >
                <input type="hidden" name="request_key" defaultValue={crypto.randomUUID()} />
                <Field label="Góp ý sau buổi chụp">
                  <textarea name="body" rows={3} maxLength={2000} required />
                </Field>
              </Form>
            ) : null}
          </section>
          <section className="ui-card">
            <h3>Những ảnh bạn cho phép Melody giới thiệu</h3>
            <p>
              Bạn chọn riêng từng bản retouch và cách ghi credit để Melody duyệt sử dụng trên
              website. Mặc định không công khai. Muốn dùng bản khác cần lựa chọn lại.
            </p>
            {latest.length === 0 ? (
              <Notice>
                Chưa có bản duyệt để chọn. Hãy nhắn Melody nếu bạn muốn giới thiệu bộ ảnh.
              </Notice>
            ) : null}
            {latest.map((p) => {
              const c = consents.find((c) => c.proof_id === p.id);
              const name =
                detail.photos.find((f) => f.id === p.photo_id)?.filename || 'Ảnh retouch';
              return (
                <article className="p-consent-item" key={`${p.id}:${c?.version || 0}`}>
                  <img
                    data-protected-media
                    draggable={false}
                    src={media(p.id)}
                    alt={`${name} · bản ${p.version}`}
                    width="180"
                    height="220"
                    loading="lazy"
                  />
                  <div>
                    <h4>
                      {name} · Bản {p.version}
                    </h4>
                    <p>{c ? labels[c.status] : 'Chưa cho phép công khai'}</p>
                    {c?.response ? <p>Melody: {c.response}</p> : null}
                    {!admin ? (
                      <>
                        <Form
                          label="Lưu quyền giới thiệu ảnh"
                          onSave={(f) =>
                            command('consent_save', {
                              proof_id: p.id,
                              credit: value(f, 'credit'),
                              allow: f.get('allow') === 'on',
                              expected_version: c?.version || 0,
                            })
                          }
                        >
                          <label className="p-check-row">
                            <input
                              type="checkbox"
                              name="allow"
                              defaultChecked={!!c && ['pending', 'approved'].includes(c.status)}
                            />{' '}
                            Cho phép giới thiệu đúng bản ảnh này trên website Melody
                          </label>
                          <Field label="Tên / credit được phép hiển thị">
                            <input
                              name="credit"
                              maxLength={180}
                              defaultValue={c?.credit || ''}
                              placeholder="Có thể dùng biệt danh hoặc để trống"
                            />
                          </Field>
                        </Form>
                        {c?.status === 'approved' ? (
                          <p>
                            Bỏ lựa chọn và lưu để gửi yêu cầu gỡ. Ảnh đã đăng sẽ chờ Melody gỡ và
                            xác nhận.
                          </p>
                        ) : null}
                      </>
                    ) : c ? (
                      <>
                        <p>Credit: {c.credit || 'Không ghi tên'}</p>
                        {c.status === 'pending' || c.status === 'withdrawal_pending' ? (
                          <Form
                            label="Xác nhận xử lý quyền ảnh"
                            onSave={(f) =>
                              command('consent_resolve', {
                                id: c.id,
                                expected_version: c.version,
                                status: value(f, 'status'),
                                response: value(f, 'response'),
                              })
                            }
                          >
                            <Field label="Kết quả quyền sử dụng ảnh">
                              <select name="status">
                                {c.status === 'withdrawal_pending' ? (
                                  <option value="withdrawn">
                                    Đã gỡ khỏi bản website đã xuất bản
                                  </option>
                                ) : (
                                  <>
                                    <option value="approved">Duyệt giới thiệu trên website</option>
                                    <option value="declined">Chưa sử dụng ảnh</option>
                                  </>
                                )}
                              </select>
                            </Field>
                            <Field label="Phản hồi về quyền sử dụng">
                              <textarea name="response" required maxLength={3000} />
                            </Field>
                          </Form>
                        ) : null}
                        {c.status === 'approved' ? (
                          <ActionButton
                            onClick={async () => {
                              await api('/api/admin/import-proof', {
                                bookingId: b.id,
                                consentId: c.id,
                              });
                              await refresh();
                            }}
                          >
                            Đưa bản này vào thư viện promotion
                          </ActionButton>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </article>
              );
            })}
            {consents
              .filter((c) => !latest.some((p) => p.id === c.proof_id))
              .map((c) => (
                <article key={c.id} className="p-thread-item">
                  <a href={media(c.proof_id)} target="_blank" rel="noopener noreferrer">
                    Xem đúng bản ảnh đã chọn quyền sử dụng
                  </a>
                  <p>
                    {
                      detail.photos.find(
                        (p) => p.id === proofs.find((proof) => proof.id === c.proof_id)?.photo_id,
                      )?.filename
                    }{' '}
                    · Bản duyệt {proofs.find((p) => p.id === c.proof_id)?.version}:{' '}
                    {labels[c.status]} · {c.credit}
                  </p>
                  {!admin && ['approved', 'pending'].includes(c.status) ? (
                    <ActionButton
                      onClick={() =>
                        command('consent_save', {
                          proof_id: c.proof_id,
                          credit: c.credit,
                          allow: false,
                          expected_version: c.version,
                        })
                      }
                    >
                      Rút đồng ý bản cũ này
                    </ActionButton>
                  ) : null}
                  {admin && c.status === 'approved' ? (
                    <ActionButton
                      onClick={async () => {
                        await api('/api/admin/import-proof', { bookingId: b.id, consentId: c.id });
                        await refresh();
                      }}
                    >
                      Đưa bản cũ này vào thư viện promotion
                    </ActionButton>
                  ) : null}
                  {admin && c.status === 'pending' ? (
                    <Form
                      label="Xử lý quyền bản cũ"
                      onSave={(f) =>
                        command('consent_resolve', {
                          id: c.id,
                          expected_version: c.version,
                          status: value(f, 'status'),
                          response: value(f, 'response'),
                        })
                      }
                    >
                      <Field label="Kết quả quyền bản cũ">
                        <select name="status">
                          <option value="approved">Duyệt giới thiệu trên website</option>
                          <option value="declined">Chưa sử dụng ảnh</option>
                        </select>
                      </Field>
                      <Field label="Phản hồi quyền bản cũ">
                        <textarea name="response" required maxLength={3000} />
                      </Field>
                    </Form>
                  ) : null}
                  {admin && c.status === 'withdrawal_pending' ? (
                    <Form
                      label="Xác nhận đã gỡ bản cũ"
                      onSave={(f) =>
                        command('consent_resolve', {
                          id: c.id,
                          expected_version: c.version,
                          status: 'withdrawn',
                          response: value(f, 'response'),
                        })
                      }
                    >
                      <Field label="Phản hồi về bản cũ">
                        <textarea name="response" required />
                      </Field>
                    </Form>
                  ) : null}
                </article>
              ))}
          </section>
        </>
      ) : null}
    </div>
  );
}
