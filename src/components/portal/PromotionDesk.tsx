import { useState } from 'react';
import type { AdminOverview } from '../../lib/portal/types';
import type { Action } from '../../lib/portal/validation';
import { dateTime, money } from '../../lib/portal/types';
import {
  campaignConfigSchema,
  campaignState,
  emptyStudio,
  type Campaign,
  type FacebookPost,
} from '../../lib/portal/operations';
import { studioDay } from '../../lib/portal/studio';
import {
  ActionButton,
  Empty,
  Field,
  Form,
  Notice,
  iso,
  localDate,
  number,
  value,
  uploadPhoto,
} from './ui';
import StudioChart from './StudioChart';
type Command = (action: Action, data: unknown) => Promise<unknown>;
const campaignLabels: Record<string, string> = {
  draft: 'Bản nháp',
  active: 'Đã xuất bản',
  paused: 'Tạm dừng',
  scheduled: 'Đã lên lịch',
  running: 'Đang chạy',
  ended: 'Đã kết thúc',
  full: 'Hết suất',
};
export function CampaignDesk({ overview, command }: { overview: AdminOverview; command: Command }) {
  const studio = overview.studio || emptyStudio();
  const [editing, setEditing] = useState<Campaign | 'new' | null>(null);
  const existing = editing && editing !== 'new' ? editing : null;
  const config = existing?.draft;
  return (
    <div className="p-stack">
      <div className="studio-page-heading">
        <div>
          <p className="p-eyebrow">PROMOTION / CAMPAIGN</p>
          <h1>Một lý do để hẹn nhau.</h1>
          <p>Lên lịch ưu đãi, giới hạn suất và theo dõi những booking đã mang về.</p>
        </div>
        <button className="p-button" type="button" onClick={() => setEditing('new')}>
          + Tạo campaign
        </button>
      </div>
      {editing ? (
        <section className="p-card">
          <div className="p-section-head">
            <h2>{existing ? 'Chỉnh bản nháp campaign' : 'Campaign mới'}</h2>
            <button
              className="p-button p-button--quiet"
              type="button"
              onClick={() => {
                if (
                  !document.querySelector('form[data-studio-dirty="true"]') ||
                  confirm('Bỏ bản sửa campaign chưa lưu?')
                )
                  setEditing(null);
              }}
            >
              Đóng biểu mẫu
            </button>
          </div>
          <Form
            key={existing?.id || 'new'}
            label="Lưu nháp campaign"
            onSave={async (f) => {
              const config = campaignConfigSchema.parse({
                name: value(f, 'name'),
                description: value(f, 'description'),
                startsAt: iso(f, 'startsAt'),
                endsAt: iso(f, 'endsAt'),
                modes: f.getAll('modes'),
                people: number(f, 'people'),
                capacity: value(f, 'capacity') ? number(f, 'capacity') : null,
                discountKind: value(f, 'discountKind'),
                discount: number(f, 'discount'),
                bonusSolo: number(f, 'bonusSolo'),
                bonusCouple: number(f, 'bonusCouple'),
                featured: f.has('featured'),
              });
              await command('campaign_save', {
                ...(existing ? { id: existing.id } : {}),
                expected_version: existing?.version || 0,
                config,
              });
              setEditing(null);
            }}
          >
            <div className="p-form-grid">
              <Field label="Tên campaign">
                <input name="name" required maxLength={180} defaultValue={config?.name} />
              </Field>
              <Field label="Áp dụng số người">
                <select name="people" defaultValue={config?.people || 0}>
                  <option value="0">Solo & Couple</option>
                  <option value="1">Solo</option>
                  <option value="2">Couple</option>
                </select>
              </Field>
              <Field label="Bắt đầu campaign (UTC+7)">
                <input
                  name="startsAt"
                  type="datetime-local"
                  required
                  defaultValue={
                    config ? localDate(config.startsAt) : `${studioDay(Date.now())}T00:00`
                  }
                />
              </Field>
              <Field label="Kết thúc campaign (UTC+7)">
                <input
                  name="endsAt"
                  type="datetime-local"
                  required
                  defaultValue={
                    config
                      ? localDate(config.endsAt)
                      : `${studioDay(Date.now() + 7 * 86400000)}T23:59`
                  }
                />
              </Field>
              <Field label="Giới hạn suất (trống = không giới hạn)">
                <input
                  name="capacity"
                  type="number"
                  min="1"
                  max="100000"
                  defaultValue={config?.capacity || ''}
                />
              </Field>
              <Field label="Loại giảm giá">
                <select name="discountKind" defaultValue={config?.discountKind || 'fixed'}>
                  <option value="fixed">Giảm tiền (VNĐ)</option>
                  <option value="percent">Giảm phần trăm (%)</option>
                </select>
              </Field>
              <Field label="Mức giảm">
                <input
                  name="discount"
                  type="number"
                  min="0"
                  max="1000000000"
                  required
                  defaultValue={config?.discount || 0}
                />
              </Field>
              <Field label="Tặng thêm ảnh solo">
                <input
                  name="bonusSolo"
                  type="number"
                  min="0"
                  max="2000"
                  required
                  defaultValue={config?.bonusSolo || 0}
                />
              </Field>
              <Field label="Tặng thêm ảnh couple">
                <input
                  name="bonusCouple"
                  type="number"
                  min="0"
                  max="2000"
                  required
                  defaultValue={config?.bonusCouple || 0}
                />
              </Field>
            </div>
            <fieldset className="studio-fieldset">
              <legend>Không gian áp dụng</legend>
              {[
                ['fes', 'FES'],
                ['studio', 'Studio'],
                ['outdoor', 'Outdoor'],
              ].map(([mode, label]) => (
                <label className="studio-check" key={mode}>
                  <input
                    type="checkbox"
                    name="modes"
                    value={mode}
                    defaultChecked={
                      config ? config.modes.includes(mode as 'fes' | 'studio' | 'outdoor') : true
                    }
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <Field label="Nội dung banner campaign">
              <textarea
                name="description"
                maxLength={1000}
                rows={3}
                defaultValue={config?.description}
              />
            </Field>
            <label className="studio-check">
              <input type="checkbox" name="featured" defaultChecked={config?.featured} />
              Giới thiệu campaign này trên trang chủ
            </label>
            <Notice>
              Suất được giữ khi tạo booking. Mỗi booking dùng một campaign; giảm giá và ảnh tặng
              được lưu cùng báo giá. Lưu nháp chưa thay đổi ưu đãi đang công khai.
            </Notice>
          </Form>
        </section>
      ) : null}
      {!studio.campaigns.length ? (
        <Empty title="Chưa có campaign. Tạo đợt nhận lịch đầu tiên nhé." />
      ) : (
        <div className="studio-campaign-grid">
          {studio.campaigns.map((c) => {
            const state = campaignState(c),
              cfg = c.published || c.draft;
            return (
              <article className="p-card studio-campaign-card" key={c.id}>
                <div className="p-section-head">
                  <span
                    className={`studio-status ${state === 'running' ? 'is-done' : 'is-waiting'}`}
                  >
                    {campaignLabels[state]}
                  </span>
                  {cfg.featured ? <span className="p-badge">Trang chủ</span> : null}
                </div>
                <h2>{cfg.name}</h2>
                <p>{cfg.description}</p>
                <div className="studio-offer">
                  {cfg.discount
                    ? `−${cfg.discountKind === 'percent' ? `${cfg.discount}%` : money(cfg.discount)}`
                    : 'Ưu đãi ảnh'}
                  {cfg.bonusSolo || cfg.bonusCouple ? (
                    <small>
                      + {cfg.bonusSolo} solo · {cfg.bonusCouple} couple
                    </small>
                  ) : null}
                </div>
                <p className="p-muted">
                  {dateTime(cfg.startsAt)} → {dateTime(cfg.endsAt)}
                </p>
                <div className="studio-campaign-stats">
                  <span>
                    <strong>
                      {c.used}
                      {cfg.capacity ? `/${cfg.capacity}` : ''}
                    </strong>
                    suất đã dùng
                  </span>
                  <span>
                    <strong>{money(c.received)}</strong>thực thu
                  </span>
                </div>
                {JSON.stringify(c.draft) !== JSON.stringify(c.published) ? (
                  <p className="p-eyebrow">Có bản nháp chưa xuất bản</p>
                ) : null}
                <div className="p-actions">
                  <button
                    className="p-button p-button--quiet"
                    type="button"
                    onClick={() => setEditing(c)}
                  >
                    Chỉnh nháp
                  </button>
                  <ActionButton
                    onClick={() =>
                      command('campaign_publish', { id: c.id, expected_version: c.version })
                    }
                  >
                    {c.status === 'paused' ? 'Chạy lại từ bản nháp' : 'Xuất bản campaign'}
                  </ActionButton>
                  {c.status === 'active' ? (
                    <ActionButton
                      onClick={() =>
                        command('campaign_pause', { id: c.id, expected_version: c.version })
                      }
                    >
                      Tạm dừng
                    </ActionButton>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PostEditor({
  post,
  overview,
  save,
  close,
}: {
  post: FacebookPost | null;
  overview: AdminOverview;
  save: Command;
  close: () => void;
}) {
  const [thumbnail, setThumbnail] = useState(post?.thumbnail || '');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  return (
    <section className="p-card">
      <div className="p-section-head">
        <h2>{post ? 'Sửa bài đang theo dõi' : 'Theo dõi bài Facebook'}</h2>
        <button
          className="p-button p-button--quiet"
          type="button"
          onClick={() => {
            if (
              !document.querySelector('form[data-studio-dirty="true"]') ||
              confirm('Bỏ thay đổi bài Facebook chưa lưu?')
            )
              close();
          }}
        >
          Đóng biểu mẫu
        </button>
      </div>
      <Form
        label="Lưu bài Facebook"
        onSave={async (f) => {
          if (uploading) throw new Error('Đang upload thumbnail.');
          const url = new URL(value(f, 'url'));
          url.searchParams.delete('fbclid');
          url.hash = '';
          await save('facebook_save', {
            ...(post ? { id: post.id } : {}),
            expected_version: post?.version || 0,
            post: {
              url: url.href,
              title: value(f, 'title'),
              posted_on: value(f, 'posted_on'),
              campaign_id: value(f, 'campaign_id') || null,
              thumbnail,
              note: value(f, 'note'),
            },
          });
          close();
        }}
      >
        <div className="p-form-grid">
          <Field label="Link bài Facebook">
            <input name="url" type="url" required defaultValue={post?.url} />
          </Field>
          <Field label="Tiêu đề bài theo dõi">
            <input name="title" required maxLength={250} defaultValue={post?.title} />
          </Field>
          <Field label="Ngày đăng bài">
            <input
              name="posted_on"
              type="date"
              required
              defaultValue={post?.posted_on || studioDay(Date.now())}
            />
          </Field>
          <Field label="Campaign của bài">
            <select name="campaign_id" defaultValue={post?.campaign_id || ''}>
              <option value="">Không gắn campaign</option>
              {overview.studio?.campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.draft.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Thumbnail tùy chọn">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              disabled={uploading}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setUploading(true);
                setError('');
                try {
                  const result = await uploadPhoto(file);
                  setThumbnail(result.url || '');
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Chưa upload được ảnh.');
                } finally {
                  setUploading(false);
                }
              }}
            />
          </Field>
        </div>
        {thumbnail ? (
          <div className="studio-background-preview">
            <img src={thumbnail} alt="Thumbnail bài Facebook" />
            <button
              type="button"
              className="p-button p-button--quiet"
              onClick={() => setThumbnail('')}
            >
              Bỏ thumbnail
            </button>
          </div>
        ) : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
        <Field label="Ghi chú bài Facebook">
          <textarea name="note" maxLength={3000} defaultValue={post?.note} />
        </Field>
      </Form>
    </section>
  );
}
export function FacebookDesk({ overview, command }: { overview: AdminOverview; command: Command }) {
  const studio = overview.studio || emptyStudio();
  const [editing, setEditing] = useState<FacebookPost | 'new' | null>(null),
    [archived, setArchived] = useState(false);
  const posts = studio.posts.filter((p) => p.archived === archived),
    active = studio.posts.filter((p) => !p.archived);
  const metrics = [
    ['reactions', 'Reactions'],
    ['comments', 'Bình luận'],
    ['shares', 'Chia sẻ'],
    ['reach', 'Reach'],
    ['clicks', 'Lượt nhấp'],
  ] as const;
  return (
    <div className="p-stack">
      <div className="studio-page-heading">
        <div>
          <p className="p-eyebrow">PROMOTION / FACEBOOK</p>
          <h1>Những bài đang mang khách về.</h1>
          <p>{active.length}/5 bài đang theo dõi · Số liệu nhập thủ công, có lịch sử cập nhật.</p>
        </div>
        <div className="p-actions">
          <a
            className="p-button p-button--quiet"
            href="https://business.facebook.com/latest/inbox/all"
            target="_blank"
            rel="noopener noreferrer"
          >
            Inbox Facebook ↗
          </a>
          <button
            className="p-button"
            type="button"
            disabled={active.length >= 5}
            onClick={() => setEditing('new')}
          >
            + Dán link bài
          </button>
        </div>
      </div>
      {editing ? (
        <PostEditor
          key={editing === 'new' ? 'new' : editing.id}
          post={editing === 'new' ? null : editing}
          overview={overview}
          save={command}
          close={() => setEditing(null)}
        />
      ) : null}
      <div className="p-filter" role="group" aria-label="Trạng thái bài Facebook">
        <button type="button" aria-pressed={!archived} onClick={() => setArchived(false)}>
          Đang theo dõi ({active.length}/5)
        </button>
        <button type="button" aria-pressed={archived} onClick={() => setArchived(true)}>
          Đã lưu trữ
        </button>
      </div>
      {!posts.length ? (
        <Empty
          title={archived ? 'Chưa có bài lưu trữ.' : 'Dán link để bắt đầu theo dõi tối đa 5 bài.'}
        />
      ) : (
        <div className="studio-facebook-grid">
          {posts.map((p) => {
            const latest = p.snapshots[0],
              previous = p.snapshots[1];
            const stale = !latest || Date.now() - Date.parse(latest.created_at) > 7 * 86400000;
            return (
              <article className="p-card studio-post-card" key={p.id}>
                {p.thumbnail ? (
                  <img
                    className="studio-post-thumbnail"
                    src={p.thumbnail}
                    alt={p.title}
                    loading="lazy"
                  />
                ) : null}
                <div className="p-section-head">
                  <span className="p-eyebrow">FACEBOOK · NHẬP THỦ CÔNG</span>
                  {stale && !p.archived ? (
                    <span className="studio-status is-waiting">Cần cập nhật số liệu</span>
                  ) : null}
                </div>
                <h2>
                  <a href={p.url} target="_blank" rel="noopener noreferrer">
                    {p.title} ↗
                  </a>
                </h2>
                <p className="p-muted">
                  Đăng {p.posted_on} ·{' '}
                  {p.campaign_id
                    ? studio.campaigns.find((c) => c.id === p.campaign_id)?.draft.name
                    : 'Chưa gắn campaign'}
                </p>
                <p>{p.note}</p>
                <div className="studio-post-metrics">
                  {metrics.map(([id, label]) => (
                    <div key={id}>
                      <small>{label}</small>
                      <strong>
                        {latest?.[id] === null || latest?.[id] === undefined
                          ? '—'
                          : new Intl.NumberFormat('vi').format(latest[id]!)}
                      </strong>
                      {latest?.[id] != null && previous?.[id] != null ? (
                        <span>
                          {latest[id]! - previous[id]! >= 0 ? '+' : ''}
                          {latest[id]! - previous[id]!} so với lần trước
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
                <p className="p-muted">
                  {latest ? `Cập nhật ${dateTime(latest.created_at)}` : 'Chưa nhập số liệu'} ·{' '}
                  {p.bookings} booking gắn nguồn · {money(p.received)} thực thu
                </p>
                {p.snapshots.filter((s) => s.reactions !== null).length > 0 ? (
                  <StudioChart
                    title={`Reactions đã nhập của ${p.title}`}
                    rows={[...p.snapshots]
                      .reverse()
                      .filter((s) => s.reactions !== null)
                      .map((s) => ({ label: dateTime(s.created_at), values: [s.reactions!] }))}
                    series={[{ label: 'Reactions đã nhập', color: '#c4b5fd' }]}
                  />
                ) : null}
                <details>
                  <summary>Nhập mốc số liệu mới</summary>
                  <Form
                    key={latest?.id || 'stats'}
                    label="Lưu mốc số liệu"
                    onSave={(f) =>
                      command('facebook_stats', {
                        id: p.id,
                        request_key: crypto.randomUUID(),
                        stats: Object.fromEntries(
                          metrics.map(([id]) => [id, value(f, id) === '' ? null : number(f, id)]),
                        ),
                      })
                    }
                  >
                    <div className="p-form-grid">
                      {metrics.map(([id, label]) => (
                        <Field label={label} key={id}>
                          <input
                            name={id}
                            type="number"
                            min="0"
                            max="1000000000"
                            defaultValue={latest?.[id] ?? ''}
                          />
                        </Field>
                      ))}
                    </div>
                  </Form>
                </details>
                <details>
                  <summary>Lịch sử số liệu ({p.snapshots.length})</summary>
                  <div className="p-table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Thời điểm nhập</th>
                          {metrics.map(([id, label]) => (
                            <th key={id}>{label}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {p.snapshots.map((s) => (
                          <tr key={s.id}>
                            <td>{dateTime(s.created_at)}</td>
                            {metrics.map(([id]) => (
                              <td key={id}>{s[id] ?? '—'}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
                <div className="p-actions">
                  <button
                    className="p-button p-button--quiet"
                    type="button"
                    onClick={() => setEditing(p)}
                  >
                    Chỉnh thông tin
                  </button>
                  <ActionButton
                    disabled={p.archived && active.length >= 5}
                    onClick={() =>
                      command('facebook_archive', {
                        id: p.id,
                        expected_version: p.version,
                        archived: !p.archived,
                      })
                    }
                  >
                    {p.archived ? 'Theo dõi lại' : 'Lưu trữ bài'}
                  </ActionButton>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
