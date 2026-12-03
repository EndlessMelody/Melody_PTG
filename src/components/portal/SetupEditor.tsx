import type { ReactNode } from 'react';
import type { PromotionContent } from '../../lib/portal/types';
import { Field } from './ui';

export default function SetupEditor({
  content,
  change,
  upload,
}: {
  content: PromotionContent;
  change: (fn: (content: PromotionContent) => void) => void;
  upload: (onUpload: (url: string) => void, label: string) => ReactNode;
}) {
  return (
    <section className="p-card p-stack">
      <h3>Setup thiết bị tương tác</h3>
      <p>
        Upload ảnh hậu trường của một setup thật. Chọn thiết bị rồi đặt điểm trên ảnh bằng hai thanh
        vị trí; chọn các bộ ảnh được chụp với setup này.
      </p>
      {content.about.setups.map((setup, i) => (
        <details key={setup.id} className="p-editor-item" open>
          <summary>{setup.title || 'Setup mới'}</summary>
          <Field label="Tên setup">
            <input
              value={setup.title}
              maxLength={200}
              onChange={(e) =>
                change((c) => {
                  c.about.setups[i]!.title = e.target.value;
                })
              }
            />
          </Field>
          <Field label="Mô tả ảnh setup">
            <input
              value={setup.alt}
              maxLength={600}
              onChange={(e) =>
                change((c) => {
                  c.about.setups[i]!.alt = e.target.value;
                })
              }
            />
          </Field>
          <Field label="Câu chuyện ánh sáng">
            <textarea
              value={setup.caption}
              maxLength={2000}
              rows={3}
              onChange={(e) =>
                change((c) => {
                  c.about.setups[i]!.caption = e.target.value;
                })
              }
            />
          </Field>
          {setup.image ? (
            <div className="p-setup-preview">
              <img src={setup.image} alt={setup.alt || 'Ảnh setup đang chọn'} />
              {setup.points.map((point, j) => (
                <span key={point.id} style={{ left: `${point.x}%`, top: `${point.y}%` }}>
                  {j + 1}
                </span>
              ))}
            </div>
          ) : null}
          {upload(
            (url) =>
              change((c) => {
                const item = c.about.setups.find((s) => s.id === setup.id);
                if (item) item.image = url;
              }),
            'Upload ảnh setup',
          )}
          <fieldset>
            <legend>Thiết bị trong setup (tối đa 8 điểm)</legend>
            {content.gear.map((gear) => (
              <label className="p-project-choice" key={gear.id}>
                <input
                  type="checkbox"
                  checked={setup.points.some((p) => p.gearId === gear.id)}
                  disabled={
                    setup.points.length >= 8 && !setup.points.some((p) => p.gearId === gear.id)
                  }
                  onChange={(e) =>
                    change((c) => {
                      const item = c.about.setups[i]!;
                      item.points = e.target.checked
                        ? [
                            ...item.points,
                            { id: crypto.randomUUID(), gearId: gear.id, x: 50, y: 50 },
                          ]
                        : item.points.filter((p) => p.gearId !== gear.id);
                    })
                  }
                />
                {gear.name || 'Thiết bị chưa đặt tên'}
              </label>
            ))}
          </fieldset>
          {setup.points.map((point, j) => (
            <div className="p-form-grid" key={point.id}>
              {(['x', 'y'] as const).map((axis) => (
                <Field
                  key={axis}
                  label={`${j + 1}. ${content.gear.find((g) => g.id === point.gearId)?.name || 'Thiết bị'} — ${axis === 'x' ? 'ngang' : 'dọc'} (%)`}
                >
                  <input
                    type="range"
                    min={3}
                    max={97}
                    value={point[axis]}
                    onChange={(e) =>
                      change((c) => {
                        c.about.setups[i]!.points[j]![axis] = Number(e.target.value);
                      })
                    }
                  />
                </Field>
              ))}
            </div>
          ))}
          <fieldset>
            <legend>Bộ ảnh thành phẩm</legend>
            {content.projects.map((project) => (
              <label className="p-project-choice" key={project.id}>
                <input
                  type="checkbox"
                  checked={setup.projectIds.includes(project.id)}
                  onChange={(e) =>
                    change((c) => {
                      const item = c.about.setups[i]!;
                      item.projectIds = e.target.checked
                        ? [...item.projectIds, project.id]
                        : item.projectIds.filter((id) => id !== project.id);
                    })
                  }
                />
                {project.title || project.slug}
              </label>
            ))}
          </fieldset>
          <div className="p-actions">
            <button
              type="button"
              className="p-button p-button--quiet"
              disabled={i === 0}
              onClick={() =>
                change((c) => {
                  [c.about.setups[i - 1], c.about.setups[i]] = [
                    c.about.setups[i]!,
                    c.about.setups[i - 1]!,
                  ];
                })
              }
            >
              Đưa setup lên trước
            </button>
            <button
              type="button"
              className="p-button p-button--quiet"
              onClick={() =>
                change((c) => {
                  c.about.setups.splice(i, 1);
                })
              }
            >
              Gỡ setup
            </button>
          </div>
        </details>
      ))}
      <button
        type="button"
        className="p-button"
        disabled={content.about.setups.length >= 6}
        onClick={() =>
          change((c) => {
            c.about.setups.push({
              id: crypto.randomUUID(),
              title: '',
              image: '',
              alt: '',
              caption: '',
              points: [],
              projectIds: [],
            });
          })
        }
      >
        Thêm setup
      </button>
    </section>
  );
}
