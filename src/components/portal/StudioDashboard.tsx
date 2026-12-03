import { useState } from 'react';
import type { AdminOverview } from '../../lib/portal/types';
import { dateTime, money } from '../../lib/portal/types';
import { campaignState, emptyStudio } from '../../lib/portal/operations';
import { studioQueues, type StudioInbox, type StudioTask } from '../../lib/portal/studio';
import StudioIcon from './StudioIcon';
import { ActionButton, Empty, Notice } from './ui';
import { Button, Card } from '../system/ui';
import { WorkspacePanel, WorkspacePanels } from './WorkspacePreferences';
function TaskRow({ task }: { task: StudioTask }) {
  return (
    <a href={task.href} className={`studio-task ${task.overdue ? 'is-overdue' : ''}`}>
      <span className={`studio-task-mark ${task.kind === 'shoot' ? 'is-shoot' : ''}`}>
        <StudioIcon
          name={task.overdue ? 'alert' : task.kind === 'shoot' ? 'calendar' : 'bookings'}
          size={18}
        />
      </span>
      <span className="studio-task-copy">
        <strong>
          {task.name}
          <small>{task.code}</small>
        </strong>
        <span>{task.title}</span>
      </span>
      <span className="studio-task-time">
        {task.due ? (
          <>
            <span className={`studio-status ${task.overdue ? 'is-overdue' : ''}`}>
              {task.overdue ? 'Quá hạn' : 'Đến hạn'}
            </span>
            <time dateTime={task.due}>{dateTime(task.due)}</time>
          </>
        ) : (
          <span className="studio-status is-waiting">Chờ xử lý</span>
        )}
      </span>
      <span className="studio-task-action">
        {task.action}
        <StudioIcon name="arrow" size={17} />
      </span>
    </a>
  );
}
export default function StudioDashboard({
  overview,
  inbox,
  updatedAt,
  refresh,
}: {
  overview: AdminOverview;
  inbox: StudioInbox | null;
  updatedAt: number;
  refresh: () => Promise<void>;
}) {
  const [filter, setFilter] = useState('all');
  const [now] = useState(() => Date.now());
  const data = studioQueues(overview, inbox, updatedAt || now);
  const studio = overview.studio || emptyStudio();
  const ready = overview.bookings.filter((b) => b.status === 'selecting' && b.selection_locked);
  const month = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 7);
  const received = overview.payments
    .filter((p) => new Date(Date.parse(p.created_at) + 7 * 3600000).toISOString().startsWith(month))
    .reduce((s, p) => s + (p.kind === 'payment' ? p.amount : -p.amount), 0);
  const costs = studio.expenses
    .filter((e) => e.status === 'active' && e.paid_on.startsWith(month))
    .reduce((s, e) => s + e.amount, 0);
  const debt = overview.bookings
    .filter((b) => !['cancelled', 'completed'].includes(b.status))
    .reduce((s, b) => s + Math.max(0, b.total - b.paid), 0);
  const own = data.own.filter((task) => {
    if (filter === 'overdue') return task.overdue;
    if (filter === 'today') return task.rank === 1;
    if (filter === 'pending') return task.rank === 2;
    return true;
  });
  const stats = [
    {
      label: 'Buổi chụp hôm nay',
      value: data.stats.today,
      href: '/admin/?view=bookings&queue=today',
      icon: 'calendar',
      tone: 'lilac',
    },
    {
      label: 'Việc quá hạn',
      value: data.stats.overdue,
      href: '/admin/?view=bookings&queue=overdue',
      icon: 'alert',
      tone: 'rose',
    },
    {
      label: 'Chờ anh phản hồi',
      value: inbox ? data.stats.pending : '—',
      href: '/admin/?view=inbox',
      icon: 'inbox',
      tone: 'amber',
    },
    {
      label: 'Hạn hậu kỳ · 7 ngày tới',
      value: data.stats.retouchWeek,
      href: '/admin/?view=bookings&queue=retouch-week',
      icon: 'clock',
      tone: 'mint',
    },
  ];
  return (
    <div className="p-stack studio-dashboard">
      <div className="studio-page-heading">
        <div>
          <p className="p-eyebrow">MELODY / BÀN LÀM VIỆC</p>
          <h1>Hôm nay, mình làm gì?</h1>
          <p>Một nơi để theo dõi buổi chụp, những người đang chờ và từng hạn bàn giao.</p>
        </div>
        <div className="studio-updated">
          <span>
            {updatedAt
              ? `Cập nhật ${new Date(updatedAt).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })}`
              : 'Đang cập nhật…'}
          </span>
          <ActionButton className="p-button p-button--quiet" onClick={refresh}>
            Làm mới
          </ActionButton>
        </div>
      </div>
      <div className="studio-metrics">
        {stats.map((stat) => (
          <a className={`studio-metric tone-${stat.tone}`} href={stat.href} key={stat.label}>
            <span className="studio-metric-icon">
              <StudioIcon name={stat.icon} />
            </span>
            <span>{stat.label}</span>
            <strong>{stat.value}</strong>
            <span className="studio-metric-link">
              Xem chi tiết <StudioIcon name="arrow" size={16} />
            </span>
          </a>
        ))}
      </div>
      {!inbox ? (
        <Notice>
          Chưa tải được hộp việc. Các hạn booking vẫn hiển thị; mở Hộp việc hoặc bấm Làm mới để kiểm
          tra phản hồi mới.
        </Notice>
      ) : null}
      <WorkspacePanels>
        <WorkspacePanel id="tasks">
          <Card as="section" className="studio-action-list">
            <div className="p-section-head">
              <div>
                <p className="p-eyebrow">ƯU TIÊN CỦA STUDIO</p>
                <h2>
                  Anh cần xử lý <span className="studio-count">{data.own.length}</span>
                </h2>
              </div>
              <a href="/admin/?view=inbox">Mở hộp việc →</a>
            </div>
            <div
              className="p-filter studio-task-filters"
              role="group"
              aria-label="Lọc việc cần làm"
            >
              {[
                ['all', 'Tất cả'],
                ['overdue', 'Quá hạn'],
                ['today', 'Hôm nay'],
                ['pending', 'Chờ xử lý'],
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
            {own.length ? (
              own.slice(0, 12).map((task) => <TaskRow key={task.id} task={task} />)
            ) : (
              <Empty title="Không có việc trong bộ lọc này.">
                Anh có thể xem lịch hoặc tiếp nhận một yêu cầu mới.
              </Empty>
            )}
            {own.length > 12 ? (
              <a className="studio-list-more" href="/admin/?view=bookings">
                Mở danh sách booking để xem thêm →
              </a>
            ) : null}
          </Card>
        </WorkspacePanel>
        <WorkspacePanel id="waiting">
          <Card as="section" className="studio-waiting">
            <div className="p-section-head">
              <div>
                <p className="p-eyebrow">GIỮ NHỊP CÙNG KHÁCH</p>
                <h2>
                  Đang chờ khách <span className="studio-count">{data.waiting.length}</span>
                </h2>
              </div>
            </div>
            {data.waiting.length ? (
              data.waiting.slice(0, 6).map((task) => (
                <a className="studio-waiting-item" key={task.id} href={task.href}>
                  <span className={`studio-status ${task.overdue ? 'is-overdue' : 'is-waiting'}`}>
                    {task.overdue
                      ? 'Đã quá hạn'
                      : task.kind === 'payment'
                        ? 'Chờ đặt cọc'
                        : task.kind === 'selection'
                          ? 'Chờ chọn ảnh'
                          : 'Chờ khách'}
                  </span>
                  <strong>{task.name}</strong>
                  <span>{task.title}</span>
                  {task.due ? <small>{dateTime(task.due)}</small> : null}
                </a>
              ))
            ) : (
              <Empty title="Chưa có việc đang chờ khách." />
            )}
          </Card>
        </WorkspacePanel>
        <WorkspacePanel id="calendar">
          <Card as="section" className="studio-week">
            <p className="p-eyebrow">LỊCH SẮP TỚI</p>
            <h2>Chuẩn bị cho buổi chụp.</h2>
            <p>Xem các buổi đã chốt, thời gian di chuyển và khoảng bận trước khi nhận lịch mới.</p>
            <Button variant="quiet" href="/admin/?view=calendar">
              <StudioIcon name="calendar" size={18} />
              Mở lịch chụp
            </Button>
          </Card>
        </WorkspacePanel>
        <WorkspacePanel id="promotion">
          <Card as="section" className="studio-promotion-panel">
            <p className="p-eyebrow">NỘI DUNG CỦA MELODY</p>
            <h2>Giữ website luôn mới.</h2>
            <p>Cập nhật bản nháp, xem trước rồi xuất bản khi anh sẵn sàng.</p>
            <div className="studio-promotion-shortcuts">
              {[
                [
                  'portfolio',
                  'Ảnh mẫu & bộ ảnh',
                  `${overview.published?.projects.length || 0} bộ ảnh`,
                  'content',
                ],
                ['pricing', 'Bảng giá & gói chụp', 'Giá, số ảnh, phụ phí', 'reports'],
                ['rules', 'Quy định & điều khoản', 'Cọc, đổi lịch, bàn giao', 'bookings'],
                ['general', 'Trang promotion', 'Hero, giới thiệu, điểm nhấn', 'external'],
              ].map(([tab, label, hint, icon]) => (
                <a href={`/admin/?view=content&section=${tab}`} key={tab}>
                  <StudioIcon name={icon!} size={18} />
                  <span>
                    <strong>{label}</strong>
                    <small>{hint}</small>
                  </span>
                  <StudioIcon name="arrow" size={16} />
                </a>
              ))}
            </div>
          </Card>
        </WorkspacePanel>
        <WorkspacePanel id="ready">
          <Card as="section">
            <p className="p-eyebrow">CHUYỂN SANG HẬU KỲ</p>
            <h2>{ready.length} bộ ảnh đã sẵn sàng.</h2>
            {ready.slice(0, 4).map((b) => (
              <a
                className="studio-waiting-item"
                key={b.id}
                href={`/admin/?view=workspace&workfilter=ready&booking=${b.id}&panel=photos`}
              >
                <strong>{b.name}</strong>
                <span>{b.concept || b.quote.label}</span>
                <small>
                  {b.extra_approved
                    ? `Ảnh thêm đã xác nhận: ${money(b.extra_approved)}`
                    : 'Trong định mức gói'}
                </small>
              </a>
            ))}
            <a href="/admin/?view=workspace&workfilter=ready">Mở danh sách sẵn sàng hậu kỳ →</a>
          </Card>
        </WorkspacePanel>
        <WorkspacePanel id="revenue">
          <Card as="section">
            <p className="p-eyebrow">THÁNG NÀY</p>
            <h2>{money(received - costs)}</h2>
            <p>
              Thu nhập ròng · Thực thu {money(received)} − chi phí {money(costs)}
            </p>
            <div className="studio-lobby-debt">
              <span>Còn phải thu hiện tại</span>
              <strong>{money(debt)}</strong>
            </div>
            <a href="/admin/?view=reports">Xem biểu đồ & chi phí →</a>
          </Card>
        </WorkspacePanel>
        <WorkspacePanel id="campaigns">
          <Card as="section">
            <p className="p-eyebrow">ĐANG NHẬN LỊCH</p>
            <h2>Campaign của studio.</h2>
            {studio.campaigns
              .filter((c) => ['running', 'scheduled'].includes(campaignState(c)))
              .map((c) => (
                <a className="studio-waiting-item" key={c.id} href="/admin/?view=campaigns">
                  <strong>{c.published!.name}</strong>
                  <span>
                    {c.used}/{c.published!.capacity || '∞'} suất · {money(c.received)} thực thu
                  </span>
                </a>
              ))}
            <a href="/admin/?view=campaigns">Quản lý campaign →</a>
          </Card>
        </WorkspacePanel>
        <WorkspacePanel id="reminders">
          <Card as="section">
            <p className="p-eyebrow">GIỮ NHỊP CÙNG KHÁCH</p>
            <h2>Trợ lý vận hành.</h2>
            <p>
              {studio.settings.enabled
                ? 'Đang nhắc tự động trong portal.'
                : 'Nhắc tự động đang tạm dừng.'}
            </p>
            <p>
              {studio.reminders.length} tin nhắc gần đây ·{' '}
              {
                studio.posts.filter(
                  (p) =>
                    !p.archived &&
                    (!p.snapshots.length ||
                      Date.now() - Date.parse(p.snapshots[0]!.created_at) > 7 * 86400000),
                ).length
              }{' '}
              bài Facebook cần cập nhật số liệu.
            </p>
            <div className="p-actions">
              <a href="/admin/?view=settings">Lịch nhắc & tạm dừng →</a>
              <a href="/admin/?view=facebook">Cập nhật bài Facebook →</a>
            </div>
          </Card>
        </WorkspacePanel>
      </WorkspacePanels>
    </div>
  );
}
