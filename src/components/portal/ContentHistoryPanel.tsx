import { useState } from 'react';
import { dateTime, type ContentHistory, type PromotionContent } from '../../lib/portal/types';
import { contentChanges } from '../../lib/portal/content-diff';
import { ActionButton, Field, Notice, api } from './ui';
import PreviewFrame from './PreviewFrame';
export default function ContentHistoryPanel({
  draft,
  restore,
}: {
  draft: PromotionContent;
  restore: (id: string) => Promise<void>;
}) {
  const [data, setData] = useState<{ total: number; items: ContentHistory[] } | null>(null),
    [offset, setOffset] = useState(0),
    [selected, setSelected] = useState<ContentHistory | null>(null),
    [viewport, setViewport] = useState('mobile'),
    [projectSlug, setProjectSlug] = useState(''),
    [error, setError] = useState('');
  const load = async (next = 0) => {
    try {
      setData(await api(`/api/admin/content-history?offset=${next}`));
      setOffset(next);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa tải được lịch sử.');
    }
  };
  const diffs = selected?.content ? contentChanges(draft, selected.content) : [];
  return (
    <details
      className="p-card p-history-panel"
      onToggle={(e) => {
        if (e.currentTarget.open && !data) void load();
      }}
    >
      <summary>Lịch sử bản nháp & khôi phục</summary>
      <p>
        Tự lưu vẫn hoạt động sau 800 ms. Điểm khôi phục tự động cách nhau ít nhất 5 phút; luôn lưu
        trước xuất bản hoặc khôi phục. Giữ tối đa 50 điểm trong 90 ngày.
      </p>
      {error ? <Notice kind="error">{error}</Notice> : null}
      <div className="p-history-list">
        {data?.items.map((h) => (
          <button
            className="p-history-row"
            key={h.id}
            onClick={async () => {
              try {
                setSelected(await api(`/api/admin/content-history?id=${h.id}`));
                setProjectSlug('');
                setError('');
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Không tải được bản này.');
              }
            }}
          >
            <strong>{dateTime(h.created_at)}</strong>
            <span>
              {(
                {
                  autosave: 'Điểm khôi phục tự động',
                  publish: 'Trước xuất bản',
                  before_restore: 'Trước khôi phục',
                } as Record<string, string>
              )[h.reason] || h.reason}
            </span>
            <small>{h.actor.replace(/^admin:/, '')}</small>
          </button>
        ))}
      </div>
      {data && !data.items.length ? (
        <p>Chưa có điểm khôi phục. Hệ thống sẽ lưu khi nội dung thay đổi.</p>
      ) : null}
      <div className="p-actions">
        <button
          className="p-button p-button--quiet"
          disabled={offset === 0}
          onClick={() => void load(Math.max(0, offset - 20))}
        >
          Trước
        </button>
        <button
          className="p-button p-button--quiet"
          disabled={!data || offset + 20 >= data.total}
          onClick={() => void load(offset + 20)}
        >
          Tiếp
        </button>
      </div>
      {selected?.content ? (
        <section className="p-stack">
          <h3>Đối chiếu bản {dateTime(selected.created_at)}</h3>
          {diffs.length ? (
            <div className="p-history-diff">
              {diffs.map((d, i) => (
                <article key={i}>
                  <h4>{d.label}</h4>
                  <div className="p-two-col">
                    <div>
                      <small>Bản nháp hiện tại</small>
                      <p className="p-prewrap">{d.current}</p>
                    </div>
                    <div>
                      <small>Bản được chọn</small>
                      <p className="p-prewrap">{d.previous}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p>Nội dung giống bản nháp hiện tại.</p>
          )}
          <Notice>
            Khôi phục tạo bản nháp mới. URL project đã cố định được giữ nguyên và nội dung chưa được
            xuất bản.
          </Notice>
          <ActionButton
            onClick={async () => {
              await restore(selected.id);
              setSelected(null);
              await load(0);
            }}
          >
            Khôi phục bản này thành bản nháp
          </ActionButton>
          <Field label="Kích thước bản lịch sử">
            <select value={viewport} onChange={(e) => setViewport(e.target.value)}>
              <option value="mobile">Mobile</option>
              <option value="tablet">Tablet</option>
              <option value="desktop">Desktop</option>
            </select>
          </Field>
          <Field label="Trang trong bản lịch sử">
            <select value={projectSlug} onChange={(e) => setProjectSlug(e.target.value)}>
              <option value="">Trang chủ</option>
              <option value="page:about">Behind the lens / Thiết bị</option>
              <option value="page:sample">Portfolio / Ảnh mẫu</option>
              {selected.content.projects.map((p) => (
                <option key={p.id} value={p.slug}>
                  {p.title || p.slug}
                </option>
              ))}
            </select>
          </Field>
          <PreviewFrame
            viewport={viewport}
            revision={0}
            snapshotId={selected.id}
            projectSlug={projectSlug.startsWith('page:') ? undefined : projectSlug}
            page={
              projectSlug.startsWith('page:')
                ? (projectSlug.slice(5) as 'about' | 'sample')
                : undefined
            }
          />
        </section>
      ) : null}
    </details>
  );
}
