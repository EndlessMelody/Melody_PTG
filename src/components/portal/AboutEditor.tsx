import type { ReactNode } from 'react';
import type { GearItem, PromotionContent } from '../../lib/portal/types';
import { gearCategoryLabels } from '../../lib/promotion';
import { Field, Notice } from './ui';
import SetupEditor from './SetupEditor';

export default function AboutEditor({
  content,
  change,
  upload,
}: {
  content: PromotionContent;
  change: (fn: (content: PromotionContent) => void) => void;
  upload: (onUpload: (url: string) => void, label: string) => ReactNode;
}) {
  const { about, gear } = content;
  function updateGear(id: string, patch: Partial<GearItem>) {
    change((c) => {
      c.gear = c.gear.map((g) => (g.id === id ? { ...g, ...patch } : g));
    });
  }
  return (
    <>
      <Notice>
        Ảnh chân dung, hậu trường, thiết bị và setup giờ tải lên ở tab <strong>Ảnh website</strong>:
        kéo-thả là ảnh tự lên Google Drive đúng vị trí. Ảnh chọn ở đây chỉ dùng khi vị trí đó chưa
        có ảnh Drive.
      </Notice>
      <section className="p-card p-stack">
        <h3>Về Melody</h3>
        <p>Lời giới thiệu được dùng chung trên trang chủ và trang Behind the lens.</p>
        <Field label="Lời giới thiệu chung">
          <textarea
            rows={5}
            maxLength={5000}
            value={content.introduction}
            onChange={(e) =>
              change((c) => {
                c.introduction = e.target.value;
              })
            }
          />
        </Field>
        <Field label="Câu chuyện của mình">
          <textarea
            rows={6}
            maxLength={10000}
            value={about.story}
            onChange={(e) =>
              change((c) => {
                c.about.story = e.target.value;
              })
            }
          />
        </Field>
        <Field label="Cách mình chụp">
          <textarea
            rows={5}
            maxLength={5000}
            value={about.approach}
            onChange={(e) =>
              change((c) => {
                c.about.approach = e.target.value;
              })
            }
          />
        </Field>
        {about.portrait ? (
          <div>
            <img
              className="p-asset-preview"
              src={about.portrait}
              alt={about.portraitAlt || 'Ảnh chân dung đang chọn'}
            />
            <button
              className="p-button p-button--quiet"
              type="button"
              onClick={() =>
                change((c) => {
                  c.about.portrait = '';
                })
              }
            >
              Bỏ ảnh chân dung
            </button>
          </div>
        ) : null}
        {upload(
          (url) =>
            change((c) => {
              c.about.portrait = url;
            }),
          'Upload ảnh chân dung / giới thiệu',
        )}
        <Field label="Mô tả ảnh chân dung">
          <input
            value={about.portraitAlt}
            maxLength={600}
            onChange={(e) =>
              change((c) => {
                c.about.portraitAlt = e.target.value;
              })
            }
          />
        </Field>
      </section>
      <section className="p-card p-stack">
        <h3>Thiết bị đi cùng mình</h3>
        <p>
          Giới thiệu thiết bị thật và cách anh sử dụng. Chọn thiết bị của từng bộ ảnh trong mục
          Portfolio.
        </p>
        {gear.map((item, index) => (
          <details className="p-editor-item" key={item.id} open>
            <summary>{item.name || 'Thiết bị mới'}</summary>
            <Field label="Tên thiết bị">
              <input
                value={item.name}
                maxLength={200}
                onChange={(e) => updateGear(item.id, { name: e.target.value })}
              />
            </Field>
            <Field label="Nhóm thiết bị">
              <select
                value={item.category}
                onChange={(e) =>
                  updateGear(item.id, { category: e.target.value as GearItem['category'] })
                }
              >
                {Object.entries(gearCategoryLabels).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Mình dùng thiết bị này như thế nào">
              <textarea
                rows={4}
                value={item.description}
                maxLength={2000}
                onChange={(e) => updateGear(item.id, { description: e.target.value })}
              />
            </Field>
            {item.image ? (
              <div>
                <img
                  className="p-asset-preview"
                  src={item.image}
                  alt={item.name || 'Thiết bị đang chọn'}
                />
                <button
                  type="button"
                  className="p-button p-button--quiet"
                  onClick={() => updateGear(item.id, { image: '' })}
                >
                  Bỏ ảnh thiết bị
                </button>
              </div>
            ) : null}
            {upload((url) => updateGear(item.id, { image: url }), 'Upload ảnh thiết bị')}
            <div className="p-actions">
              <button
                className="p-button p-button--quiet"
                type="button"
                disabled={index === 0}
                onClick={() =>
                  change((c) => {
                    [c.gear[index - 1], c.gear[index]] = [c.gear[index]!, c.gear[index - 1]!];
                  })
                }
              >
                Đưa lên trước
              </button>
              <button
                className="p-button p-button--quiet"
                type="button"
                disabled={index === gear.length - 1}
                onClick={() =>
                  change((c) => {
                    [c.gear[index + 1], c.gear[index]] = [c.gear[index]!, c.gear[index + 1]!];
                  })
                }
              >
                Đưa xuống sau
              </button>
              <button
                className="p-button p-button--quiet"
                type="button"
                onClick={() =>
                  change((c) => {
                    c.gear = c.gear.filter((g) => g.id !== item.id);
                    c.projects.forEach((p) => {
                      p.gearIds = (p.gearIds || []).filter((id) => id !== item.id);
                    });
                    c.about.setups.forEach((s) => {
                      s.points = s.points.filter((p) => p.gearId !== item.id);
                    });
                  })
                }
              >
                Gỡ thiết bị
              </button>
            </div>
          </details>
        ))}
        <button
          className="p-button"
          type="button"
          disabled={gear.length >= 40}
          onClick={() =>
            change((c) => {
              c.gear.push({
                id: crypto.randomUUID(),
                category: 'camera',
                name: '',
                image: '',
                description: '',
              });
            })
          }
        >
          Thêm thiết bị
        </button>
      </section>
      <SetupEditor content={content} change={change} upload={upload} />
      <section className="p-card p-stack">
        <h3>Ngoài khung hình / Hậu trường</h3>
        <p>Những khoảnh khắc và setup trong buổi chụp được phép chia sẻ công khai.</p>
        {about.behindScenes.map((photo, index) => (
          <div className="p-editor-item" key={photo.id}>
            <img
              className="p-asset-preview"
              src={photo.url}
              alt={photo.alt || 'Ảnh hậu trường đang chọn'}
            />
            <Field label="Mô tả ảnh hậu trường">
              <input
                value={photo.alt}
                maxLength={600}
                onChange={(e) =>
                  change((c) => {
                    c.about.behindScenes[index]!.alt = e.target.value;
                  })
                }
              />
            </Field>
            <Field label="Chuyện phía sau bức ảnh">
              <textarea
                rows={3}
                value={photo.caption}
                maxLength={1000}
                onChange={(e) =>
                  change((c) => {
                    c.about.behindScenes[index]!.caption = e.target.value;
                  })
                }
              />
            </Field>
            <div className="p-actions">
              <button
                className="p-button p-button--quiet"
                type="button"
                disabled={index === 0}
                onClick={() =>
                  change((c) => {
                    [c.about.behindScenes[index - 1], c.about.behindScenes[index]] = [
                      c.about.behindScenes[index]!,
                      c.about.behindScenes[index - 1]!,
                    ];
                  })
                }
              >
                Đưa lên trước
              </button>
              <button
                className="p-button p-button--quiet"
                type="button"
                onClick={() =>
                  change((c) => {
                    c.about.behindScenes.splice(index, 1);
                  })
                }
              >
                Gỡ ảnh hậu trường
              </button>
            </div>
          </div>
        ))}
        {about.behindScenes.length < 12
          ? upload(
              (url) =>
                change((c) => {
                  c.about.behindScenes.push({ id: crypto.randomUUID(), url, alt: '', caption: '' });
                }),
              'Thêm ảnh hậu trường',
            )
          : null}
      </section>
    </>
  );
}
