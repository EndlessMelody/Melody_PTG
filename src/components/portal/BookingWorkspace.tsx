import { useEffect, useState } from 'react';
import ProofReview from './ProofReview';
import { useBookingTab } from './useBookingTab';
import {
  dateTime,
  money,
  statusLabels,
  transitions,
  type BookingDetail,
  type PromotionContent,
} from '../../lib/portal/types';
import type { Action } from '../../lib/portal/validation';
import {
  ActionButton,
  CopyButton,
  Empty,
  Field,
  Form,
  Notice,
  Tabs,
  iso,
  localDate,
  number,
  value,
} from './ui';
import { Badge, Button, Card } from '../system/ui';
import { statusTone } from './statusTone';
import DarkroomCull from './DarkroomCull';
import PhotoPicker from './PhotoPicker';
import SessionCompanion from './SessionCompanion';
import DeliveryExperience from './DeliveryExperience';
import RetouchDesk from './RetouchDesk';
import MoodboardSummary from './MoodboardSummary';
import { StudioBookingHeader, StudioBookingTabs } from './StudioBookingHeader';
import { prepareStudioNavigation } from './studio-navigation';
import PreparationEditor, { preferenceLabels } from './PreparationEditor';
import SampleReview from './SampleReview';
import ChargeProposals from './ChargeProposals';
import Conversation from './Conversation';
import CompanionPanel from './CompanionPanel';
import ClientAccessSettings from './ClientAccessSettings';
import { clientTasks } from '../../lib/portal/client-upgrade';
import { flushDrafts } from './useAutosave';
type Props = {
  detail: BookingDetail;
  admin: boolean;
  command: (a: Action, data?: unknown) => Promise<unknown>;
  refresh: () => Promise<void>;
  preparation: string[];
  payment: PromotionContent['settings'];
};
const nextSteps: Record<string, string> = {
  discussion: 'Cùng thống nhất concept, thời gian và phạm vi buổi chụp.',
  awaiting_deposit: 'Kiểm tra báo giá và chuyển khoản cọc để Melody xác nhận lịch.',
  confirmed: 'Hoàn thành checklist và xem lại lịch hẹn trước buổi chụp.',
  shot: 'Melody đang chuẩn bị JPG preview để bạn chọn ảnh.',
  selecting: 'Chọn frame yêu thích, thêm ghi chú và chốt danh sách retouch.',
  retouching: 'Melody đang hoàn thiện những frame bạn đã chọn.',
  delivered: 'Tải ảnh từ Drive và kiểm tra. Bạn có thể gửi yêu cầu chỉnh sửa theo thỏa thuận.',
  completed: 'Câu chuyện đã hoàn tất. Nhớ giữ một bản sao ảnh của bạn nhé.',
  cancelled: 'Booking đã hủy. Trao đổi với Melody nếu còn khoản thanh toán cần xử lý.',
};
export default function BookingWorkspace({
  detail,
  admin,
  command,
  refresh,
  preparation,
  payment,
}: Props) {
  const [rawTab, setRawTab] = useBookingTab(admin);
  const tab = admin && rawTab === 'more' ? 'overview' : rawTab;
  useEffect(() => {
    if (!admin) document.querySelector('.p-client-main')?.scrollTo({ top: 0, behavior: 'instant' });
  }, [tab, admin]);
  const [tabError, setTabError] = useState('');
  function setTab(next: string) {
    if (!admin) {
      void flushDrafts()
        .then(async () => {
          await refresh();
          setTabError('');
          setRawTab(next);
        })
        .catch((e: Error) => setTabError(e.message));
      return;
    }
    void prepareStudioNavigation()
      .then(async () => {
        // Autosave writes directly to the API. Refresh the shared snapshot before
        // an editor unmounts so reopening it uses the saved value and version.
        await refresh();
        setTabError('');
        setRawTab(next);
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>('.studio-booking-tabs')
            ?.scrollIntoView({ block: 'start', behavior: 'instant' }),
        );
      })
      .catch((error: Error) => setTabError(error.message));
  }
  const [templateKind, setTemplateKind] = useState('status');
  const [messageDraft, setMessageDraft] = useState<string | null>(null);
  const b = detail.booking;
  const [selectionCount, setSelectionCount] = useState(detail.selections.length);
  const tasks = [...new Set([...preparation, ...(b.session_checklist || [])])];
  const template = `Chào ${b.name}, Melody cập nhật booking ${b.code}: ${statusLabels[b.status]}.\nLịch: ${dateTime(b.starts_at)}. Địa điểm: ${b.location || 'đang trao đổi'}.\n${nextSteps[b.status]}\nMở portal tại ${typeof window === 'undefined' ? '' : window.location.origin}/client/ bằng mã truy cập đã được gửi riêng.`;
  const suggestedTemplate =
    templateKind === 'status'
      ? template
      : templateKind === 'deposit'
        ? `Chào ${b.name}, mức cọc booking ${b.code} là ${money(b.quote.deposit)}. Còn cần chuyển ${money(Math.max(0, b.quote.deposit - b.paid))}. Melody xác nhận lịch sau khi kiểm tra giao dịch.`
        : templateKind === 'selection'
          ? `Chào ${b.name}, hạn chọn ảnh booking ${b.code}: ${dateTime(b.selection_due)}. Nếu cần thêm thời gian hãy nhắn Melody nhé.`
          : `Chào ${b.name}, album ${b.code}: ${b.drive_url || '[thêm link Drive]'}. Bạn nhớ tải về và sao lưu trong khoảng 01 tháng từ ngày bàn giao nhé.`;
  // The client's next-step card points at one tab; on that tab it would only push the work down.
  const nextTab =
    (
      {
        awaiting_deposit: 'payments',
        confirmed: 'prepare',
        selecting: 'photos',
        delivered: 'delivery',
        completed: 'delivery',
      } as Record<string, string>
    )[b.status] || 'messages';
  return (
    <div
      className={`p-stack p-workspace ${!admin ? 'is-client' : ''} ${tab === 'photos' ? 'is-photo-focus' : ''}`}
    >
      {tabError ? <Notice kind="error">{tabError}</Notice> : null}
      {admin ? (
        <StudioBookingHeader booking={b} nextStep={nextSteps[b.status] || ''} onTab={setTab} />
      ) : (
        <>
          <header className="p-booking-header">
            <div>
              <p className="p-eyebrow">
                {b.code} · {b.quote.label}
              </p>
              <h1>{b.concept || 'Câu chuyện sắp bắt đầu.'}</h1>
              <p>
                {b.name} · {dateTime(b.starts_at)}
              </p>
            </div>
            <Badge tone={statusTone[b.status]}>{statusLabels[b.status]}</Badge>
          </header>
          {nextTab === tab ? null : (
            <div className="p-next">
              <span aria-hidden="true">✦</span>
              <div>
                <strong>{admin ? 'Bước tiếp theo' : 'Một chút chuẩn bị cho bước tiếp theo'}</strong>
                <p>{nextSteps[b.status]}</p>
                {!admin ? (
                  <Button onClick={() => setTab(nextTab)}>
                    {(
                      {
                        awaiting_deposit: 'Xem thông tin cọc',
                        confirmed: 'Chuẩn bị buổi chụp',
                        selecting: 'Chọn ảnh retouch',
                        delivered: 'Nhận ảnh & xem bản duyệt',
                        completed: 'Mở album đã bàn giao',
                      } as Record<string, string>
                    )[b.status] || 'Trao đổi với Melody'}
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </>
      )}
      {admin ? (
        <div className="p-admin-toolbar">
          {transitions[b.status].length ? (
            <details className="p-card studio-progress-editor">
              <summary>Cập nhật tiến độ</summary>{' '}
              <Form
                className="p-inline-form"
                onSave={(f) => command('booking_status', { status: value(f, 'status') })}
                label="Cập nhật tiến độ"
              >
                <Field label="Chuyển sang">
                  <select name="status" key={b.status}>
                    {transitions[b.status].map((s) => (
                      <option key={s} value={s}>
                        {statusLabels[s]}
                      </option>
                    ))}
                  </select>
                </Field>
              </Form>
            </details>
          ) : null}
          <details className="p-card">
            <summary>Soạn tin cập nhật cho khách</summary>
            <Field label="Tình huống">
              <select
                value={templateKind}
                onChange={(e) => {
                  setTemplateKind(e.target.value);
                  setMessageDraft(null);
                }}
              >
                <option value="status">Cập nhật tiến độ</option>
                <option value="deposit">Nhắc cọc</option>
                <option value="selection">Nhắc chọn ảnh</option>
                <option value="delivery">Bàn giao & sao lưu</option>
              </select>
            </Field>
            <Field label="Tin nhắn trước khi sao chép">
              <textarea
                rows={5}
                value={messageDraft ?? suggestedTemplate}
                onChange={(e) => setMessageDraft(e.target.value)}
              />
            </Field>
            <CopyButton text={messageDraft ?? suggestedTemplate} label="Sao chép tin đã soạn" />
          </details>
        </div>
      ) : null}
      {admin ? (
        <StudioBookingTabs
          tab={tab}
          onTab={setTab}
          selectionCount={selectionCount}
          messageCount={detail.messages.length}
        />
      ) : (
        <div className="p-desktop-tabs">
          <Tabs
            active={tab}
            onChange={setTab}
            items={[
              { id: 'overview', label: 'Thông tin' },
              { id: 'prepare', label: 'Chuẩn bị' },
              { id: 'photos', label: 'Chọn ảnh', count: selectionCount },
              ...(admin ? [{ id: 'retouch', label: 'Bàn hậu kỳ' }] : []),
              { id: 'payments', label: 'Thanh toán' },
              { id: 'delivery', label: 'Bàn giao & chỉnh sửa' },
              { id: 'messages', label: 'Trao đổi', count: detail.messages.length },
              { id: 'activity', label: 'Cập nhật' },
            ]}
          />
        </div>
      )}
      {!admin ? (
        <>
          <nav className="p-mobile-nav" aria-label="Điều hướng khách hàng">
            {[
              ['overview', 'Tổng quan'],
              ['photos', 'Ảnh'],
              ['messages', 'Trao đổi'],
              ['more', 'Thêm'],
            ].map(([id, label]) => (
              <button
                type="button"
                key={id}
                aria-current={
                  tab === id ||
                  (id === 'more' && ['prepare', 'payments', 'delivery', 'activity'].includes(tab))
                    ? 'page'
                    : undefined
                }
                onClick={() => setTab(id!)}
              >
                {label}
              </button>
            ))}
          </nav>
          {tab === 'photos' ? (
            <button className="ui-button p-photo-back" onClick={() => setTab('overview')}>
              Về tổng quan booking
            </button>
          ) : null}
          {tab === 'more' ? (
            <section className="ui-card p-more-menu">
              <h2>Buổi chụp của bạn</h2>
              {[
                ['prepare', 'Checklist chuẩn bị'],
                ['payments', 'Thanh toán'],
                ['delivery', 'Bàn giao & chỉnh sửa'],
                ['activity', 'Các cập nhật'],
              ].map(([id, label]) => (
                <button className="ui-button ui-button--quiet" key={id} onClick={() => setTab(id!)}>
                  {label}
                </button>
              ))}
            </section>
          ) : null}
        </>
      ) : null}
      {tab === 'overview' && !admin ? (
        <ol className="p-timeline" aria-label="Hành trình buổi chụp">
          {[
            ['discussion', 'Trao đổi'],
            ['awaiting_deposit', 'Cọc & giữ lịch'],
            ['confirmed', 'Chuẩn bị'],
            ['shot', 'Đã chụp'],
            ['selecting', 'Chọn ảnh'],
            ['retouching', 'Hậu kỳ'],
            ['delivered', 'Nhận ảnh'],
          ].map(([id, label], i) => {
            const stages = [
              'discussion',
              'awaiting_deposit',
              'confirmed',
              'shot',
              'selecting',
              'retouching',
              'delivered',
              'completed',
            ];
            return (
              <li
                key={id}
                aria-current={b.status === id ? 'step' : undefined}
                className={stages.indexOf(b.status) > i ? 'is-done' : ''}
              >
                <span aria-hidden="true">{stages.indexOf(b.status) > i ? '✓' : '○'}</span>
                {label}
              </li>
            );
          })}
        </ol>
      ) : null}
      {tab === 'overview' ? (
        <>
          {!admin ? <SessionCompanion booking={b} /> : null}
          {!admin && clientTasks(detail).length ? (
            <Card as="section" className="p-client-tasks">
              <h3>Việc cần bạn phản hồi</h3>
              {clientTasks(detail).map((t) => (
                <Button key={t.id} variant="quiet" onClick={() => setTab(t.tab)}>
                  <span>{t.title}</span>
                  {t.due ? <small>Hạn {dateTime(t.due)}</small> : null}
                </Button>
              ))}
            </Card>
          ) : null}
          <MoodboardSummary board={b.moodboard} admin={admin} booking={b.id} />
          <div className="p-two-col">
            <Card as="section">
              <h3>Buổi chụp của bạn</h3>
              <dl className="p-definition">
                <div>
                  <dt>Thời gian</dt>
                  <dd>
                    {dateTime(b.starts_at)}
                    <br />
                    {b.ends_at ? `Đến ${dateTime(b.ends_at)}` : ''}
                  </dd>
                </div>
                <div>
                  <dt>Địa điểm</dt>
                  <dd>{b.location || 'Cùng trao đổi thêm'}</dd>
                </div>
                <div>
                  <dt>Người tham gia</dt>
                  <dd>{b.people === 2 ? 'Couple / Đôi' : 'Solo / Đơn'}</dd>
                </div>
                <div>
                  <dt>Liên hệ</dt>
                  <dd>
                    {b.contact} · {b.channel}
                  </dd>
                </div>
                <div>
                  <dt>Reference</dt>
                  <dd>
                    {b.reference ? (
                      <a href={b.reference} target="_blank" rel="noopener noreferrer">
                        Mở tài liệu tham khảo
                      </a>
                    ) : (
                      'Chưa có link tham khảo'
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Hậu kỳ dự kiến</dt>
                  <dd>{dateTime(b.retouch_due)}</dd>
                </div>
              </dl>
            </Card>
            <Card as="section">
              <h3>Phạm vi đã thống nhất</h3>
              <p className="p-big-number">{money(b.total)}</p>
              <p>{b.quote.label}</p>
              <ul className="p-list">
                <li>
                  {b.quote.solo} ảnh solo{b.quote.couple ? ` + ${b.quote.couple} ảnh couple` : ''}{' '}
                  retouch · Toàn bộ JPG
                </li>
                <li>Ảnh thêm: {money(b.quote.extraRate)}/ảnh</li>
                <li>Tối đa {b.quote.revisionLimit} đợt chỉnh sửa trong phạm vi thỏa thuận</li>
                <li>{b.quote.exclusions}</li>
              </ul>
              {b.extra_approved > 0 ? (
                <p>Retouch bổ sung đã xác nhận: {money(b.extra_approved)}</p>
              ) : null}
              <details>
                <summary>Quy định áp dụng cho booking này</summary>
                {b.quote.rules.map((g) => (
                  <div key={g.id}>
                    <h4>{g.title}</h4>
                    <ul>
                      {g.items.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </details>
            </Card>
          </div>
          {admin ? (
            <section className="ui-card">
              <h3>Thông tin vận hành</h3>
              <Form
                key={`${b.id}-${b.starts_at}`}
                onSave={(f) =>
                  command('booking_update', {
                    concept: value(f, 'concept'),
                    location: value(f, 'location'),
                    reference: value(f, 'reference'),
                    starts_at: iso(f, 'starts_at'),
                    ends_at: iso(f, 'ends_at'),
                    retouch_due: iso(f, 'retouch_due'),
                    internal_notes: value(f, 'internal_notes'),
                  })
                }
              >
                <div className="p-form-grid">
                  <Field label="Concept">
                    <input name="concept" defaultValue={b.concept} maxLength={2000} />
                  </Field>
                  <Field label="Địa điểm">
                    <input name="location" defaultValue={b.location} maxLength={300} />
                  </Field>
                  <Field label="Bắt đầu (giờ Việt Nam)">
                    <input
                      name="starts_at"
                      type="datetime-local"
                      defaultValue={localDate(b.starts_at)}
                      readOnly={!['discussion', 'awaiting_deposit', 'cancelled'].includes(b.status)}
                    />
                  </Field>
                  <Field label="Kết thúc (giờ Việt Nam)">
                    <input
                      name="ends_at"
                      type="datetime-local"
                      defaultValue={localDate(b.ends_at)}
                      readOnly={!['discussion', 'awaiting_deposit', 'cancelled'].includes(b.status)}
                    />
                  </Field>
                  <Field label="Link reference">
                    <input name="reference" type="url" defaultValue={b.reference} />
                  </Field>
                  <Field label="Hạn hậu kỳ dự kiến">
                    <input
                      name="retouch_due"
                      type="datetime-local"
                      defaultValue={localDate(b.retouch_due)}
                    />
                  </Field>
                </div>
                <Field label="Ghi chú nội bộ — chỉ quản trị thấy">
                  <textarea
                    name="internal_notes"
                    rows={3}
                    maxLength={10000}
                    defaultValue={b.internal_notes}
                  />
                </Field>
              </Form>
            </section>
          ) : null}
          {admin && ['discussion', 'awaiting_deposit'].includes(b.status) ? (
            <section className="ui-card">
              <h3>Chốt báo giá</h3>
              <p>
                Bản giá và quy định được giữ riêng theo booking. Sau khi xác nhận lịch, báo giá cơ
                sở được khóa.
              </p>
              <Form
                onSave={(f) =>
                  command('quote_update', {
                    quote: {
                      ...b.quote,
                      label: value(f, 'label'),
                      amount: number(f, 'amount'),
                      deposit: number(f, 'deposit'),
                      solo: number(f, 'solo'),
                      couple: number(f, 'couple'),
                      exclusions: value(f, 'exclusions'),
                    },
                  })
                }
              >
                <div className="p-form-grid">
                  <Field label="Tên gói / thỏa thuận">
                    <input name="label" defaultValue={b.quote.label} required />
                  </Field>
                  <Field label="Giá cơ sở (VNĐ)">
                    <input
                      name="amount"
                      type="number"
                      min="1"
                      max="1000000000"
                      defaultValue={b.quote.amount}
                      required
                    />
                  </Field>
                  <Field label="Mức cọc đã trao đổi (VNĐ)">
                    <input
                      name="deposit"
                      type="number"
                      min="1"
                      max={b.quote.amount}
                      defaultValue={b.quote.deposit}
                      required
                    />
                  </Field>
                  <Field label="Ảnh solo">
                    <input
                      name="solo"
                      type="number"
                      min="0"
                      max="2000"
                      defaultValue={b.quote.solo}
                      required
                    />
                  </Field>
                  <Field label="Ảnh couple">
                    <input
                      name="couple"
                      type="number"
                      min="0"
                      max="2000"
                      defaultValue={b.quote.couple}
                      required
                    />
                  </Field>
                  <Field label="Ngoài gói / ghi chú báo giá">
                    <textarea
                      name="exclusions"
                      defaultValue={b.quote.exclusions}
                      maxLength={5000}
                    />
                  </Field>
                </div>
              </Form>
            </section>
          ) : null}
          <section className="ui-card">
            <h3>Đổi hoặc hủy lịch</h3>
            <p>
              Đổi lịch báo trước ít nhất 03 ngày, tối đa 01 lần theo quy định. Yêu cầu cần Melody
              xác nhận; việc hủy không tự động hoàn tiền.
            </p>
            {detail.changes.map((c) => (
              <article className="p-thread-item" key={c.id}>
                <div className="p-row">
                  <strong>{c.kind === 'reschedule' ? 'Đổi lịch' : 'Hủy lịch'}</strong>
                  <span className="ui-badge">
                    {c.status === 'open'
                      ? 'Chờ phản hồi'
                      : c.status === 'accepted'
                        ? 'Đã chấp nhận'
                        : 'Không chấp nhận'}
                  </span>
                </div>
                <p className="p-prewrap">{c.body}</p>
                {c.response ? <p>Melody: {c.response}</p> : null}
                {admin && c.status === 'open' ? (
                  <Form
                    onSave={(f) =>
                      command('change_resolve', {
                        id: c.id,
                        status: value(f, 'status'),
                        response: value(f, 'response'),
                        starts_at: iso(f, 'starts_at'),
                        ends_at: iso(f, 'ends_at'),
                      })
                    }
                    label="Phản hồi yêu cầu"
                  >
                    <div className="p-form-grid">
                      <Field label="Kết quả">
                        <select name="status">
                          <option value="accepted">Chấp nhận</option>
                          <option value="rejected">Không chấp nhận</option>
                        </select>
                      </Field>
                      {c.kind === 'reschedule' ? (
                        <>
                          <Field label="Giờ bắt đầu mới">
                            <input name="starts_at" type="datetime-local" />
                          </Field>
                          <Field label="Giờ kết thúc mới">
                            <input name="ends_at" type="datetime-local" />
                          </Field>
                        </>
                      ) : null}
                    </div>
                    <Field label="Phản hồi / lý do ngoại lệ">
                      <textarea name="response" rows={2} minLength={1} maxLength={5000} required />
                    </Field>
                  </Form>
                ) : null}
              </article>
            ))}
            {['discussion', 'awaiting_deposit', 'confirmed'].includes(b.status) &&
            !detail.changes.some((c) => c.status === 'open') ? (
              <Form
                reset
                onSave={(f) =>
                  command('change_create', { kind: value(f, 'kind'), body: value(f, 'body') })
                }
                label="Gửi yêu cầu"
              >
                <Field label="Nội dung yêu cầu">
                  <select name="kind">
                    <option value="reschedule">Đổi lịch</option>
                    <option value="cancel">Hủy lịch</option>
                  </select>
                </Field>
                <Field label="Lý do và thời gian mong muốn">
                  <textarea name="body" rows={3} maxLength={5000} required />
                </Field>
              </Form>
            ) : null}
          </section>
        </>
      ) : null}
      {admin && tab === 'prepare' ? (
        <>
          {' '}
          {admin ? (
            <section className="ui-card">
              <h3>Lời dặn cho ngày chụp</h3>
              <Form
                label="Lưu chuẩn bị riêng của concept"
                onSave={(f) =>
                  command('session_update', {
                    note: value(f, 'note'),
                    checklist: value(f, 'checklist')
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              >
                <Field label="Lời dặn riêng">
                  <textarea name="note" rows={3} maxLength={3000} defaultValue={b.session_note} />
                </Field>
                <Field label="Checklist riêng — tối đa 10 dòng">
                  <textarea
                    name="checklist"
                    rows={4}
                    defaultValue={(b.session_checklist || []).join('\n')}
                  />
                </Field>
              </Form>
            </section>
          ) : null}
        </>
      ) : null}
      {tab === 'prepare' ? (
        <section className="ui-card">
          <h3>Một checklist nhỏ, cho buổi chụp thật thoải mái.</h3>
          <p>Tiến độ được lưu theo booking để bạn quay lại bất cứ lúc nào.</p>
          <Form
            onSave={(f) => command('checklist', { checklist: f.getAll('task').map(String) })}
            label="Lưu checklist"
          >
            <div className="p-checklist">
              {tasks.map((item, i) => (
                <label key={`${i}:${item}`}>
                  <input
                    type="checkbox"
                    name="task"
                    value={item}
                    defaultChecked={b.checklist.includes(item)}
                  />
                  <span>{item}</span>
                </label>
              ))}
            </div>
          </Form>
          <div className="p-note">
            Concept và reference hiện tại:{' '}
            <p className="p-prewrap">{b.concept || 'Cùng trao đổi thêm ở mục Trao đổi nhé.'}</p>
            {b.reference ? (
              <a href={b.reference} target="_blank" rel="noopener noreferrer">
                Mở reference
              </a>
            ) : null}
          </div>
        </section>
      ) : null}
      {tab === 'prepare' ? (
        <PreparationEditor detail={detail} admin={admin} command={command} refresh={refresh} />
      ) : null}
      {tab === 'prepare' && admin ? (
        <SampleReview detail={detail} admin={admin} command={command} refresh={refresh} />
      ) : null}
      <div hidden={tab !== 'photos'}>
        <PhotoPicker
          key={`${b.id}:${detail.draft_scope}`}
          detail={detail}
          admin={admin}
          command={command}
          refresh={refresh}
          onSelectionCount={setSelectionCount}
        />
      </div>
      {tab === 'photos' ? (
        <CompanionPanel detail={detail} admin={admin} command={command} refresh={refresh} />
      ) : null}
      {tab === 'cull' && admin ? <DarkroomCull detail={detail} command={command} /> : null}
      {tab === 'retouch' && admin ? (
        <>
          {Object.values(detail.upgrade?.preferences || {}).some(Boolean) ? (
            <details className="ui-card">
              <summary>Mong muốn của khách khi hậu kỳ</summary>
              {Object.entries(detail.upgrade?.preferences || {})
                .filter(([, text]) => text)
                .map(([key, text]) => (
                  <div key={key}>
                    <h4>{preferenceLabels[key as keyof typeof preferenceLabels]}</h4>
                    <p className="p-prewrap">{text}</p>
                  </div>
                ))}
            </details>
          ) : null}
          <RetouchDesk detail={detail} refresh={refresh} />
          <SampleReview detail={detail} admin={admin} command={command} refresh={refresh} />
        </>
      ) : null}
      {tab === 'payments' ? (
        <>
          <ChargeProposals detail={detail} admin={admin} command={command} refresh={refresh} />
          {admin
            ? detail.payment_notices
                ?.filter((n) => n.status === 'pending')
                .map((n) => (
                  <section className="ui-card" key={n.id}>
                    <h3>Báo chuyển khoản đang chờ đối soát</h3>
                    <p>
                      {dateTime(n.created_at)}. Ghi nhận giao dịch ngân hàng ở phần bên dưới trước
                      khi xác minh.
                    </p>
                    <Form
                      label="Hoàn tất đối soát thông báo"
                      onSave={(f) =>
                        command('payment_notice_resolve', {
                          id: n.id,
                          payment_id: value(f, 'payment_id') || null,
                          reason: value(f, 'reason'),
                        })
                      }
                    >
                      <Field label="Giao dịch đã kiểm tra">
                        <select name="payment_id">
                          <option value="">Chưa tìm thấy giao dịch — từ chối thông báo</option>
                          {detail.payments
                            .filter((p) => p.kind === 'payment')
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {money(p.amount)} · {p.note} · {dateTime(p.created_at)}
                              </option>
                            ))}
                        </select>
                      </Field>
                      <Field label="Kết quả kiểm tra ngân hàng">
                        <textarea name="reason" required maxLength={1000} />
                      </Field>
                    </Form>
                  </section>
                ))
            : null}
          <div className="p-stats">
            <div className="p-stat">
              <span>Giá trị đã chốt</span>
              <strong>{money(b.total)}</strong>
            </div>
            <div className="p-stat">
              <span>Đã thu sau hoàn tiền</span>
              <strong>{money(b.paid)}</strong>
            </div>
            <div className="p-stat">
              <span>Còn cần thanh toán</span>
              <strong>{money(Math.max(0, b.total - b.paid))}</strong>
            </div>
          </div>
          <section className="ui-card">
            <h3>Chuyển khoản cho buổi chụp</h3>
            <p>
              Mức cọc để giữ lịch: <strong>{money(b.quote.deposit)}</strong>. Lịch chỉ được giữ sau
              khi Melody xác nhận đã nhận đủ cọc.
            </p>
            {payment.bank && payment.account ? (
              <div className="p-bank">
                <dl className="p-definition">
                  <div>
                    <dt>Ngân hàng</dt>
                    <dd>{payment.bank}</dd>
                  </div>
                  <div>
                    <dt>Số tài khoản</dt>
                    <dd>{payment.account}</dd>
                  </div>
                  <div>
                    <dt>Chủ tài khoản</dt>
                    <dd>{payment.accountName}</dd>
                  </div>
                  <div>
                    <dt>Nội dung</dt>
                    <dd>{b.code}</dd>
                  </div>
                </dl>
                {payment.qrImage ? (
                  <img
                    src={payment.qrImage}
                    alt="QR chuyển khoản cho Melody"
                    width="220"
                    height="220"
                  />
                ) : null}
                <CopyButton
                  text={`${payment.bank}\n${payment.account}\n${payment.accountName}\nNội dung: ${b.code}`}
                  label="Sao chép thông tin chuyển khoản"
                />
              </div>
            ) : (
              <Notice>Melody sẽ gửi thông tin chuyển khoản qua kênh đã trao đổi.</Notice>
            )}
            {!admin ? (
              <ActionButton onClick={() => command('payment_notice')}>
                Tôi đã chuyển khoản, nhờ Melody kiểm tra
              </ActionButton>
            ) : null}
          </section>
          {admin ? (
            <section className="ui-card">
              <h3>Ghi nhận khoản thu / hoàn tiền</h3>
              <p>
                Kiểm tra giao dịch ngân hàng trước khi xác nhận. Thông báo “đã chuyển” của khách
                chưa được tính là tiền đã thu.
              </p>
              <Form
                key={detail.payments.length}
                reset
                onSave={(f) =>
                  command('payment_create', {
                    amount: number(f, 'amount'),
                    kind: value(f, 'kind'),
                    note: value(f, 'note'),
                    request_key: value(f, 'request_key'),
                  })
                }
                label="Xác nhận giao dịch"
              >
                <input type="hidden" name="request_key" defaultValue={crypto.randomUUID()} />
                <div className="p-form-grid">
                  <Field label="Loại giao dịch">
                    <select name="kind">
                      <option value="payment">Khoản thu</option>
                      <option value="refund">Hoàn tiền</option>
                    </select>
                  </Field>
                  <Field label="Số tiền (VNĐ)">
                    <input name="amount" type="number" min="1" max="1000000000" required />
                  </Field>
                </div>
                <Field label="Nội dung / mã giao dịch ngân hàng">
                  <input name="note" maxLength={1000} required />
                </Field>
              </Form>
            </section>
          ) : null}
          <section className="ui-card">
            <h3>Khoản ngoài gói đã thỏa thuận</h3>
            <p>
              Chi phí địa điểm, di chuyển hoặc hạng mục bổ sung được xác nhận riêng. Giá gói và điều
              khoản ban đầu vẫn được giữ nguyên.
            </p>
            {(detail.charges || []).map((c) => (
              <article className="p-thread-item" key={c.id}>
                <div className="p-row">
                  <strong>{c.title}</strong>
                  <span>
                    {money(c.amount)} · {c.status === 'active' ? 'Đã xác nhận' : 'Đã hủy'}
                  </span>
                </div>
                <p>{c.note}</p>
                {c.reason ? <p>Lý do hủy: {c.reason}</p> : null}
                {admin && c.status === 'active' ? (
                  <details>
                    <summary>Hủy khoản ngoài gói</summary>
                    <Form
                      onSave={(f) =>
                        command('charge_void', { id: c.id, reason: value(f, 'reason') })
                      }
                      label="Xác nhận hủy khoản này"
                    >
                      <Field label="Lý do hủy">
                        <input name="reason" maxLength={2000} required />
                      </Field>
                    </Form>
                  </details>
                ) : null}
              </article>
            ))}
            {b.paid > b.total ? (
              <Notice>
                Số đã thu đang cao hơn giá trị hiện tại {money(b.paid - b.total)}. Melody sẽ cùng
                khách đối chiếu khoản chênh lệch.
              </Notice>
            ) : null}
          </section>
          <section className="ui-card">
            <h3>Lịch sử thanh toán</h3>
            {detail.payments.length ? (
              <div className="p-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Thời điểm</th>
                      <th>Giao dịch</th>
                      <th>Số tiền</th>
                      <th>Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.payments.map((p) => (
                      <tr key={p.id}>
                        <td>{dateTime(p.created_at)}</td>
                        <td>{p.kind === 'payment' ? 'Khoản thu' : 'Hoàn tiền'}</td>
                        <td>{money(p.amount)}</td>
                        <td>{p.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="Chưa có giao dịch được xác nhận." />
            )}
          </section>
        </>
      ) : null}
      {tab === 'delivery' ? (
        <>
          <SampleReview detail={detail} admin={admin} command={command} refresh={refresh} />
          <DeliveryExperience detail={detail} admin={admin} command={command} refresh={refresh} />
          <ProofReview detail={detail} admin={admin} command={command} refresh={refresh} />
          {admin ? (
            <section className="ui-card">
              <h3>Link bàn giao Google Drive</h3>
              {b.drive_url && (admin || ['delivered', 'completed'].includes(b.status)) ? (
                <>
                  <a
                    className="ui-button"
                    href={b.drive_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Mở album Google Drive
                  </a>
                  <p>
                    Bàn giao: {dateTime(b.delivered_at)}. Link được lưu khoảng 01 tháng từ ngày bàn
                    giao; bạn hãy tải về và sao lưu.
                  </p>
                </>
              ) : (
                <Empty title="Ảnh đang trên hành trình hoàn thiện." />
              )}
              {admin ? (
                <Form
                  onSave={(f) => command('delivery_update', { drive_url: value(f, 'drive_url') })}
                  label="Lưu link bàn giao"
                >
                  <Field
                    label="Link Google Drive"
                    hint="Kiểm tra quyền chia sẻ trước khi gửi khách."
                  >
                    <input
                      name="drive_url"
                      type="url"
                      placeholder="https://drive.google.com/…"
                      defaultValue={b.drive_url}
                      required
                    />
                  </Field>
                </Form>
              ) : null}
            </section>
          ) : null}
          <section className="ui-card">
            <h3>Chỉnh sửa sau bàn giao</h3>
            <p>
              Tối đa {b.quote.revisionLimit} đợt trong phạm vi đã thống nhất. Ghi tên file và gom
              các điều chỉnh vào cùng một đợt.
            </p>
            {detail.revisions.map((r) => (
              <article key={r.id} className="p-thread-item">
                <div className="p-row">
                  <strong>Yêu cầu chỉnh sửa</strong>
                  <span className="ui-badge">
                    {r.status === 'open'
                      ? 'Chờ xử lý'
                      : r.status === 'done'
                        ? 'Đã xử lý'
                        : 'Ngoài phạm vi'}
                  </span>
                </div>
                <p className="p-prewrap">{r.body}</p>
                <small>{dateTime(r.created_at)}</small>
                {r.response ? <p>Melody: {r.response}</p> : null}
                {admin && r.status === 'open' ? (
                  <Form
                    onSave={(f) =>
                      command('revision_resolve', {
                        id: r.id,
                        status: value(f, 'status'),
                        response: value(f, 'response'),
                      })
                    }
                    label="Phản hồi chỉnh sửa"
                  >
                    <Field label="Kết quả">
                      <select name="status">
                        <option value="done">Đã hoàn thành chỉnh sửa</option>
                        <option value="rejected">Ngoài phạm vi, đã trao đổi</option>
                      </select>
                    </Field>
                    <Field label="Phản hồi">
                      <textarea name="response" required maxLength={5000} rows={2} />
                    </Field>
                  </Form>
                ) : null}
              </article>
            ))}
          </section>
        </>
      ) : null}
      {tab === 'messages' ? (
        <Conversation detail={detail} admin={admin} command={command} refresh={refresh} />
      ) : null}
      {tab === 'activity' && admin ? (
        <ClientAccessSettings detail={detail} admin={admin} command={command} refresh={refresh} />
      ) : null}
      {tab === 'activity' ? (
        <section className="ui-card">
          <div className="p-section-head">
            <h3>Cập nhật của booking</h3>
            <ActionButton onClick={() => command('notifications_read')}>
              Đánh dấu đã đọc
            </ActionButton>
          </div>
          {detail.notifications.length ? (
            <div className="p-activity">
              {['unread', 'read'].map((group) => (
                <section key={group}>
                  <h4>{group === 'unread' ? 'Chưa đọc' : 'Đã đọc'}</h4>
                  {detail.notifications
                    .filter((n) => (group === 'unread' ? !n.read_at : !!n.read_at))
                    .map((n) => (
                      <article key={n.id} className={n.read_at ? '' : 'is-unread'}>
                        <span aria-hidden="true" />
                        <div>
                          <p>{n.title}</p>
                          <small>{dateTime(n.created_at)}</small>
                          <div>
                            <button
                              className="ui-button ui-button--quiet"
                              onClick={() =>
                                setTab(
                                  /chọn ảnh|preview/.test(n.title)
                                    ? 'photos'
                                    : /giao dịch|chuyển khoản|thanh toán|chi phí|khoản.*bổ sung/.test(
                                          n.title,
                                        )
                                      ? 'payments'
                                      : /bàn giao|chỉnh sửa|sao lưu|mẫu|retouch/.test(n.title)
                                        ? 'delivery'
                                        : /lời nhắn/.test(n.title)
                                          ? 'messages'
                                          : /brief/.test(n.title)
                                            ? 'prepare'
                                            : 'overview',
                                )
                              }
                            >
                              Xem chi tiết liên quan
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                </section>
              ))}
            </div>
          ) : (
            <Empty title="Chưa có cập nhật." />
          )}
        </section>
      ) : null}
    </div>
  );
}
