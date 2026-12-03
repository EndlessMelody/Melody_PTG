import type { PortfolioProject, PromotionContent } from '../../lib/portal/types';
import { Field } from './ui';
export default function ProjectEditor({
  projects,
  frozenIds,
  portfolio,
  quotes,
  gear,
  update,
  upload,
}: {
  projects: PortfolioProject[];
  frozenIds: string[];
  portfolio: PromotionContent['portfolio'];
  quotes: PromotionContent['quotes'];
  gear: PromotionContent['gear'];
  update: (projects: PortfolioProject[]) => void;
  upload: (onUpload: (url: string) => void) => React.ReactNode;
}) {
  function change(i: number, patch: Partial<PortfolioProject>) {
    update(projects.map((p, j) => (i === j ? { ...p, ...patch } : p)));
  }
  return (
    <section className="p-card p-stack">
      <div>
        <h3>Câu chuyện / bộ ảnh</h3>
        <p>
          Chọn ảnh thật và viết câu chuyện của anh. Đường dẫn được giữ nguyên sau lần xuất bản đầu.
        </p>
      </div>
      {projects.map((p, i) => (
        <details key={p.id} className="p-editor-item" open>
          <summary>{p.title || 'Bộ ảnh mới'}</summary>
          <div className="p-actions">
            <button
              type="button"
              className="p-button p-button--quiet"
              disabled={i === 0}
              onClick={() => {
                const next = [...projects];
                [next[i - 1], next[i]] = [next[i]!, next[i - 1]!];
                update(next);
              }}
            >
              Đưa bộ ảnh lên trước
            </button>
            <button
              type="button"
              className="p-button p-button--quiet"
              disabled={i === projects.length - 1}
              onClick={() => {
                const next = [...projects];
                [next[i + 1], next[i]] = [next[i]!, next[i + 1]!];
                update(next);
              }}
            >
              Đưa bộ ảnh xuống sau
            </button>
          </div>
          <Field label="Tên bộ ảnh">
            <input
              value={p.title}
              maxLength={200}
              onChange={(e) => change(i, { title: e.target.value })}
            />
          </Field>
          <Field
            label="Đường dẫn bộ ảnh"
            hint={frozenIds.includes(p.id) ? 'Đường dẫn đã xuất bản được giữ nguyên.' : undefined}
          >
            <input
              value={p.slug}
              disabled={frozenIds.includes(p.id)}
              maxLength={100}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              onChange={(e) => change(i, { slug: e.target.value })}
            />
          </Field>
          <div className="p-form-grid">
            <Field label="Thể loại">
              <input
                value={p.category}
                maxLength={60}
                onChange={(e) => change(i, { category: e.target.value })}
              />
            </Field>
            <Field label="Mood / cảm xúc">
              <input
                value={p.mood}
                maxLength={100}
                onChange={(e) => change(i, { mood: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Gói gợi ý">
            <select
              value={p.recommended}
              onChange={(e) =>
                change(i, { recommended: e.target.value as PortfolioProject['recommended'] })
              }
            >
              <option value="">Cần tư vấn</option>
              <option value="fes">FES</option>
              <option value="studio">Studio</option>
              <option value="outdoor">Outdoor</option>
            </select>
          </Field>
          {p.cover ? <img className="p-asset-preview" src={p.cover} alt={p.title} /> : null}
          {gear.length > 0 ? (
            <fieldset>
              <legend>Thiết bị dùng trong bộ ảnh</legend>
              {gear.map((item) => (
                <label className="p-project-choice" key={item.id}>
                  <input
                    type="checkbox"
                    checked={p.gearIds?.includes(item.id) || false}
                    onChange={(e) =>
                      change(i, {
                        gearIds: e.target.checked
                          ? [...(p.gearIds || []), item.id]
                          : (p.gearIds || []).filter((id) => id !== item.id),
                      })
                    }
                  />
                  {item.name || 'Thiết bị chưa đặt tên'}
                </label>
              ))}
            </fieldset>
          ) : null}
          {upload((url) => change(i, { cover: url }))}
          <div className="p-form-grid">
            {(['x', 'y'] as const).map((axis) => (
              <Field key={axis} label={`Vị trí ảnh bìa ${axis === 'x' ? 'ngang' : 'dọc'} (%)`}>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={p.focal[axis]}
                  onChange={(e) =>
                    change(i, { focal: { ...p.focal, [axis]: Number(e.target.value) } })
                  }
                />
              </Field>
            ))}
          </div>
          <Field label="Câu chuyện bộ ảnh">
            <textarea
              rows={5}
              maxLength={10000}
              value={p.story}
              onChange={(e) => change(i, { story: e.target.value })}
            />
          </Field>
          <section className="p-editor-comparisons">
            <h4>Trước và sau hậu kỳ</h4>
            <p>Chỉ chọn ảnh công khai đã có quyền sử dụng; không tự lấy từ album khách.</p>
            {p.comparisons.map((pair, j) => (
              <div className="p-editor-item" key={pair.id}>
                {(['before', 'after'] as const).map((side) => (
                  <Field
                    key={side}
                    label={side === 'before' ? 'Ảnh trước hậu kỳ' : 'Ảnh sau hậu kỳ'}
                  >
                    <select
                      value={pair[side]}
                      onChange={(e) =>
                        change(i, {
                          comparisons: p.comparisons.map((v, k) =>
                            j === k ? { ...v, [side]: e.target.value } : v,
                          ),
                        })
                      }
                    >
                      <option value="">Chọn ảnh đã upload</option>
                      {portfolio.map((photo) => (
                        <option value={photo.url} key={photo.url}>
                          {photo.title || photo.alt || 'Ảnh chưa đặt tên'}
                        </option>
                      ))}
                    </select>
                  </Field>
                ))}
                <Field label="Mô tả cặp ảnh so sánh">
                  <input
                    maxLength={600}
                    value={pair.alt}
                    onChange={(e) =>
                      change(i, {
                        comparisons: p.comparisons.map((v, k) =>
                          j === k ? { ...v, alt: e.target.value } : v,
                        ),
                      })
                    }
                  />
                </Field>
                <Field label="Melody đã hoàn thiện những gì">
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={pair.note}
                    onChange={(e) =>
                      change(i, {
                        comparisons: p.comparisons.map((v, k) =>
                          j === k ? { ...v, note: e.target.value } : v,
                        ),
                      })
                    }
                  />
                </Field>
                <button
                  className="p-button p-button--quiet"
                  onClick={() =>
                    change(i, { comparisons: p.comparisons.filter((_, k) => j !== k) })
                  }
                >
                  Bỏ cặp so sánh
                </button>
              </div>
            ))}
            <button
              className="p-button p-button--quiet"
              disabled={p.comparisons.length >= 8}
              onClick={() =>
                change(i, {
                  comparisons: [
                    ...p.comparisons,
                    { id: crypto.randomUUID(), before: '', after: '', alt: '', note: '' },
                  ],
                })
              }
            >
              Thêm cặp trước / sau
            </button>
          </section>
          <Field label="Chuẩn bị cho concept — mỗi dòng một ý">
            <textarea
              rows={3}
              value={p.preparation.join('\n')}
              onChange={(e) => change(i, { preparation: e.target.value.split('\n') })}
            />
          </Field>
          <fieldset>
            <legend>Chọn ảnh từ portfolio hiện có</legend>
            {portfolio.map((photo) => (
              <label key={photo.url} className="p-project-choice">
                <input
                  type="checkbox"
                  checked={p.photos.some((a) => a.url === photo.url)}
                  onChange={(e) =>
                    change(i, {
                      photos: e.target.checked
                        ? [...p.photos, { url: photo.url, alt: photo.alt }]
                        : p.photos.filter((a) => a.url !== photo.url),
                    })
                  }
                />
                <img src={photo.url} alt="" />
                {photo.title}
              </label>
            ))}
          </fieldset>
          {p.photos.map((photo, j) => (
            <div className="p-row" key={photo.url}>
              <span>{photo.alt}</span>
              <button
                className="p-button p-button--quiet"
                disabled={j === 0}
                onClick={() => {
                  const next = [...p.photos];
                  [next[j - 1], next[j]] = [next[j]!, next[j - 1]!];
                  change(i, { photos: next });
                }}
              >
                Lên trên
              </button>
            </div>
          ))}
          <fieldset>
            <legend>Feedback được phép công khai</legend>
            {quotes.map((q, j) => (
              <label className="p-project-choice" key={j}>
                <input
                  type="checkbox"
                  checked={p.feedback.some((f) => f.quote === q.quote)}
                  onChange={(e) =>
                    change(i, {
                      feedback: e.target.checked
                        ? [...p.feedback, { name: q.name, quote: q.quote }]
                        : p.feedback.filter((f) => f.quote !== q.quote),
                    })
                  }
                />
                {q.name}: {q.quote}
              </label>
            ))}
          </fieldset>
          <button
            type="button"
            className="p-button p-button--danger"
            onClick={() => update(projects.filter((_, j) => j !== i))}
          >
            Gỡ bộ ảnh khỏi website
          </button>
        </details>
      ))}
      <button
        className="p-button"
        onClick={() =>
          update([
            ...projects,
            {
              id: crypto.randomUUID(),
              gearIds: [],
              comparisons: [],
              slug: `bo-anh-${crypto.randomUUID().slice(0, 8)}`,
              title: '',
              category: '',
              mood: '',
              cover: '',
              focal: { x: 50, y: 50 },
              story: '',
              preparation: [],
              photos: [],
              feedback: [],
              recommended: '',
            },
          ])
        }
      >
        Thêm câu chuyện bộ ảnh
      </button>
    </section>
  );
}
