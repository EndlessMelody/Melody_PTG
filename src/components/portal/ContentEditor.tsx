import { useEffect, useState } from 'react';
import { useAutosave } from './useAutosave';
import { contentDraftSchema, contentSchema } from '../../lib/portal/validation';
import { defaultContent } from '../../lib/portal/defaults';
import ProjectEditor from './ProjectEditor';
import PreviewFrame from './PreviewFrame';
import ContentHistoryPanel from './ContentHistoryPanel';
import AboutEditor from './AboutEditor';
import type { PromotionContent } from '../../lib/portal/types';
import { ActionButton, Field, Form, Notice, Tabs, uploadPhoto } from './ui';
import { api } from './ui';
import DrivePicker from './DrivePicker';
import EnglishEditor from './EnglishEditor';
import WebsiteImages from './WebsiteImages';
import BackgroundColorsEditor from './BackgroundColorsEditor';
import type { PreflightIssue } from '../../lib/portal/operations';
const contentSections = [
  'images',
  'general',
  'about',
  'pricing',
  'rules',
  'faq',
  'portfolio',
  'quotes',
  'settings',
  'english',
  'drive',
];
function currentSection() {
  if (typeof window === 'undefined') return 'general';
  const section = new URLSearchParams(location.search).get('section') || 'general';
  return contentSections.includes(section) ? section : 'general';
}
function AssetUpload({ onUpload, label }: { onUpload: (url: string) => void; label: string }) {
  return (
    <div className="p-stack">
      <DrivePicker onSelect={onUpload} />
      <Form
        label={label}
        onSave={async (f) => {
          const file = f.get('asset');
          if (!(file instanceof File) || !file.size) throw new Error('Hãy chọn ảnh.');
          const result = await uploadPhoto(file);
          onUpload(result.url!);
        }}
      >
        <Field label="Ảnh JPG / PNG / WebP / AVIF">
          <input
            name="asset"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            required
          />
        </Field>
      </Form>
    </div>
  );
}
export default function ContentEditor({
  initial,
  onPublish,
  version,
  draftRevision,
  publishedProjects,
  hasDraft,
  importedAssets,
}: {
  initial: PromotionContent;
  onPublish: () => Promise<void>;
  version: number;
  draftRevision: number;
  publishedProjects: PromotionContent['projects'];
  hasDraft: boolean;
  importedAssets: { id: string; url: string; filename: string; credit: string }[];
}) {
  const autosave = useAutosave<PromotionContent>({
    initial: contentDraftSchema.parse({ ...defaultContent(), ...initial }),
    version: draftRevision,
    initialSaved: hasDraft,
    storageKey: 'cms:admin',
    normalize: (content) => contentDraftSchema.parse({ ...defaultContent(), ...content }),
    reload: async () => {
      const current = await api<{ draft: PromotionContent; draft_revision: number }>(
        '/api/admin/data',
      );
      return {
        value: contentDraftSchema.parse({ ...defaultContent(), ...current.draft }),
        version: current.draft_revision,
      };
    },
    save: (content, expected_version) =>
      api('/api/admin/command', { action: 'content_save', data: { content, expected_version } }),
  });
  const draft = autosave.value;
  const [tab, setTab] = useState(currentSection);
  useEffect(() => {
    const sync = () => setTab(currentSection());
    window.addEventListener('melody:studio-location', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('melody:studio-location', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);
  const [viewport, setViewport] = useState('desktop');
  const [previewProject, setPreviewProject] = useState('');
  const [previewVersion, setPreviewVersion] = useState(0);
  const [showSlots, setShowSlots] = useState(false);
  const [requestedSlot, setRequestedSlot] = useState('');
  // A spot label clicked inside the preview (see slot-labels.ts) opens that spot in Ảnh website.
  useEffect(() => {
    const open = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      const data = e.data as { type?: string; slot?: string };
      if (data?.type !== 'melody:drive-slot' || typeof data.slot !== 'string') return;
      setTab('images');
      setRequestedSlot(data.slot);
      const url = new URL(location.href);
      url.searchParams.set('section', 'images');
      history.replaceState({}, '', url);
    };
    window.addEventListener('message', open);
    return () => window.removeEventListener('message', open);
  }, []);
  const [preflight, setPreflight] = useState<{ revision: number; issues: PreflightIssue[] } | null>(
    null,
  );
  const [allowedRevision, setAllowedRevision] = useState(-1);
  async function runPreflight() {
    await save();
    const result = await api<{ revision: number; issues: PreflightIssue[] }>(
      '/api/admin/preflight',
    );
    setPreflight(result);
    return result;
  }
  const [server, setServer] = useState<{ draft: PromotionContent; draft_revision: number } | null>(
    null,
  );
  useEffect(() => {
    if (autosave.state === 'Đã lưu') setPreviewVersion(autosave.getVersion());
  }, [autosave.state]);
  function change(fn: (c: PromotionContent) => void) {
    const next = structuredClone(draft);
    fn(next);
    autosave.change(next);
  }
  async function save() {
    await autosave.flush();
    setPreviewVersion((v) => v + 1);
  }
  return (
    <div className="p-cms-layout">
      <div className="p-stack p-cms-editor">
        <div className="p-section-head">
          <div>
            <h1>Promotion & nội dung website</h1>
            <p>
              Phiên bản công khai: {version || 'chưa xuất bản'} · {autosave.state}
            </p>
          </div>
          <div className="p-actions">
            <ActionButton onClick={save}>Lưu bản nháp</ActionButton>
            <a
              className="p-button p-button--quiet"
              href="/admin/preview/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Xem nháp đã lưu
            </a>
            <ActionButton
              onClick={async () => {
                const review = await runPreflight();
                if (review.issues.some((issue) => issue.severity === 'error'))
                  throw new Error('Hãy sửa các lỗi trong kiểm tra trước xuất bản.');
                if (
                  review.issues.some((issue) => issue.severity === 'warning') &&
                  allowedRevision !== review.revision
                )
                  throw new Error('Hãy xem checklist và xác nhận các cảnh báo trước khi xuất bản.');
                const valid = contentSchema.safeParse(draft);
                if (!valid.success)
                  throw new Error(
                    'Chưa thể xuất bản: ' +
                      valid.error.issues
                        .map((i) => i.path.join('.') + ': ' + i.message)
                        .slice(0, 4)
                        .join('; '),
                  );
                await api('/api/admin/command', {
                  action: 'content_publish',
                  data: { expected_version: review.revision },
                });
                await onPublish();
              }}
            >
              Lưu & xuất bản
            </ActionButton>
          </div>
        </div>
        {autosave.storageWarning ? <Notice kind="error">{autosave.storageWarning}</Notice> : null}
        {autosave.recovery ? (
          <Notice>
            Có bản nháp chưa đồng bộ trên thiết bị.{' '}
            <button className="p-button" onClick={() => autosave.restore(true)}>
              Khôi phục bản trên thiết bị
            </button>{' '}
            <button className="p-button p-button--quiet" onClick={() => autosave.restore(false)}>
              Dùng bản máy chủ
            </button>
          </Notice>
        ) : null}
        {autosave.blocked ? (
          <section className="p-card">
            <h3>Bản nháp đã thay đổi ở nơi khác</h3>
            <ActionButton onClick={async () => setServer(await api('/api/admin/data'))}>
              Tải bản máy chủ để đối chiếu
            </ActionButton>
            {server ? (
              <>
                <div className="p-two-col">
                  <details>
                    <summary>Bản trên thiết bị</summary>
                    <pre>{JSON.stringify(draft, null, 2)}</pre>
                  </details>
                  <details>
                    <summary>Bản máy chủ</summary>
                    <pre>{JSON.stringify(server.draft, null, 2)}</pre>
                  </details>
                </div>
                <button
                  className="p-button"
                  onClick={() =>
                    autosave.resolve(
                      {
                        value: contentDraftSchema.parse({ ...defaultContent(), ...server.draft }),
                        version: server.draft_revision,
                      },
                      false,
                    )
                  }
                >
                  Dùng bản máy chủ
                </button>{' '}
                <button
                  className="p-button p-button--quiet"
                  onClick={() => {
                    autosave.resolve({ value: server.draft, version: server.draft_revision }, true);
                    setServer(null);
                  }}
                >
                  Lưu bản trên thiết bị thay bản máy chủ
                </button>
              </>
            ) : null}
          </section>
        ) : null}
        <Notice>
          Chỉ nội dung được xuất bản mới hiển thị cho khách. Bảng giá và điều khoản mới không thay
          đổi booking đã chốt.
        </Notice>
        <section className="p-card studio-preflight">
          <div className="p-section-head">
            <div>
              <p className="p-eyebrow">KIỂM TRA TRƯỚC XUẤT BẢN</p>
              <h2>Website đã sẵn sàng chưa?</h2>
            </div>
            <ActionButton onClick={runPreflight}>Chạy kiểm tra bản nháp</ActionButton>
          </div>
          {preflight ? (
            <>
              <p>
                Đã kiểm tra bản nháp phiên bản {preflight.revision} ·{' '}
                {preflight.issues.filter((i) => i.severity === 'error').length} lỗi ·{' '}
                {preflight.issues.filter((i) => i.severity === 'warning').length} cảnh báo
              </p>
              {preflight.issues.map((issue, index) => (
                <div
                  className={`p-notice p-notice--${issue.severity === 'error' ? 'error' : 'info'}`}
                  key={index}
                >
                  <span>
                    {issue.severity === 'error' ? 'Cần sửa' : 'Lưu ý'}: {issue.message}
                  </span>
                  <button
                    type="button"
                    className="studio-text-button"
                    onClick={() => {
                      const section = contentSections.includes(issue.section)
                        ? issue.section
                        : 'general';
                      setTab(section);
                      const url = new URL(location.href);
                      url.searchParams.set('section', section);
                      history.replaceState({}, '', url);
                      window.dispatchEvent(new Event('melody:studio-tab'));
                    }}
                  >
                    Mở mục cần sửa →
                  </button>
                </div>
              ))}
              {preflight.issues.some((i) => i.severity === 'warning') ? (
                <label className="studio-check">
                  <input
                    type="checkbox"
                    checked={allowedRevision === preflight.revision}
                    onChange={(e) => setAllowedRevision(e.target.checked ? preflight.revision : -1)}
                  />
                  Đã xem cảnh báo và vẫn muốn xuất bản phiên bản này
                </label>
              ) : (
                <Notice kind="success">Bản nháp đã qua kiểm tra.</Notice>
              )}
            </>
          ) : (
            <p>Kiểm tra nội dung, ảnh mẫu và quyền sử dụng trước khi đưa lên website.</p>
          )}
        </section>
        <ContentHistoryPanel
          draft={draft}
          restore={async (id) => {
            await save();
            const result = await api<{ version: number }>('/api/admin/command', {
              action: 'content_restore',
              data: { id, expected_version: autosave.getVersion() },
            });
            const current = await api<{ draft: PromotionContent }>('/api/admin/data');
            autosave.resolve(
              {
                value: contentDraftSchema.parse({ ...defaultContent(), ...current.draft }),
                version: result.version,
              },
              false,
            );
            setPreviewVersion((v) => v + 1);
            await onPublish();
          }}
        />
        <Tabs
          active={tab}
          onChange={(section) => {
            setTab(section);
            const url = new URL(location.href);
            url.searchParams.set('section', section);
            history.replaceState({}, '', url);
            window.dispatchEvent(new Event('melody:studio-tab'));
          }}
          items={[
            { id: 'images', label: 'Ảnh website' },
            { id: 'general', label: 'Giới thiệu' },
            { id: 'about', label: 'Về Melody & thiết bị' },
            { id: 'pricing', label: 'Gói chụp' },
            { id: 'rules', label: 'Quy định' },
            { id: 'faq', label: 'FAQ' },
            { id: 'portfolio', label: 'Portfolio / Ảnh mẫu' },
            { id: 'quotes', label: 'Feedback' },
            { id: 'settings', label: 'Liên hệ & nhận tiền' },
            { id: 'english', label: 'English' },
            { id: 'drive', label: 'Google Drive' },
          ]}
        />
        {tab === 'images' ? (
          <WebsiteImages
            requestedSlot={requestedSlot}
            onChanged={() => setPreviewVersion((v) => v + 1)}
          />
        ) : null}
        {tab === 'english' ? (
          <EnglishEditor
            content={draft}
            update={(value) =>
              change((c) => {
                c.english = value;
              })
            }
          />
        ) : null}
        {tab === 'drive' ? (
          <DrivePicker
            details={draft.drivePhotoDetails}
            onDetails={(value) =>
              change((c) => {
                c.drivePhotoDetails = value;
              })
            }
          />
        ) : null}
        {tab === 'about' ? (
          <AboutEditor
            content={draft}
            change={change}
            upload={(onUpload, label) => <AssetUpload label={label} onUpload={onUpload} />}
          />
        ) : null}
        {tab === 'portfolio' ? (
          <ProjectEditor
            projects={draft.projects}
            frozenIds={publishedProjects.map((p) => p.id)}
            portfolio={draft.portfolio}
            quotes={draft.quotes}
            gear={draft.gear}
            update={(projects) =>
              change((c) => {
                c.projects = projects;
                c.featuredProjectIds = c.featuredProjectIds.filter((id) =>
                  projects.some((p) => p.id === id),
                );
                c.heroProjectIds = c.heroProjectIds.filter((id) =>
                  projects.some((p) => p.id === id),
                );
                c.about.setups.forEach((s) => {
                  s.projectIds = s.projectIds.filter((id) => projects.some((p) => p.id === id));
                });
              })
            }
            upload={(onUpload) => <AssetUpload label="Upload ảnh bìa bộ ảnh" onUpload={onUpload} />}
          />
        ) : null}
        {tab === 'general' ? (
          <section className="p-card p-stack">
            <BackgroundColorsEditor
              value={draft.background}
              onChange={(colors) =>
                change((c) => {
                  c.background = colors;
                })
              }
            />
            <h3>Trang promotion</h3>
            <div className="p-form-grid">
              {(['x', 'y'] as const).map((axis) => (
                <Field
                  key={axis}
                  label={`Điểm trọng tâm hero ${axis === 'x' ? 'ngang' : 'dọc'} (%)`}
                >
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={draft.heroFocal[axis]}
                    onChange={(e) =>
                      change((c) => {
                        c.heroFocal[axis] = Number(e.target.value);
                      })
                    }
                  />
                </Field>
              ))}
            </div>
            <Field label="Tiêu đề hero">
              <input
                value={draft.heroTitle}
                maxLength={200}
                onChange={(e) =>
                  change((c) => {
                    c.heroTitle = e.target.value;
                  })
                }
              />
            </Field>
            <Field label="Lời giới thiệu đầu trang">
              <textarea
                rows={3}
                value={draft.heroDescription}
                onChange={(e) =>
                  change((c) => {
                    c.heroDescription = e.target.value;
                  })
                }
              />
            </Field>
            <Field label="Behind the lens">
              <textarea
                rows={5}
                value={draft.introduction}
                onChange={(e) =>
                  change((c) => {
                    c.introduction = e.target.value;
                  })
                }
              />
            </Field>
            {draft.heroImage ? (
              <div className="p-asset-preview">
                <img src={draft.heroImage} alt="Ảnh hero đang chọn" />
                <button
                  type="button"
                  className="p-button p-button--quiet"
                  onClick={() =>
                    change((c) => {
                      c.heroImage = '';
                    })
                  }
                >
                  Bỏ ảnh hero
                </button>
              </div>
            ) : null}
            <AssetUpload
              label="Dùng ảnh này làm hero"
              onUpload={(url) =>
                change((c) => {
                  c.heroImage = url;
                })
              }
            />
            <h3>Concept trên hero</h3>
            <p>
              Chọn tối đa 5 bộ ảnh và sắp xếp thứ tự. Khi chưa chọn, hero dùng các bộ nổi bật; chưa
              có bộ ảnh thì dùng ảnh hero riêng.
            </p>
            {draft.projects.map((project) => (
              <label className="p-project-choice" key={project.id}>
                <input
                  type="checkbox"
                  checked={draft.heroProjectIds.includes(project.id)}
                  disabled={
                    draft.heroProjectIds.length >= 5 && !draft.heroProjectIds.includes(project.id)
                  }
                  onChange={(e) =>
                    change((c) => {
                      c.heroProjectIds = e.target.checked
                        ? [...c.heroProjectIds, project.id]
                        : c.heroProjectIds.filter((id) => id !== project.id);
                    })
                  }
                />
                {project.title || project.slug}
              </label>
            ))}
            {draft.heroProjectIds.map((id, index) => (
              <div className="p-row" key={id}>
                <span>{draft.projects.find((p) => p.id === id)?.title}</span>
                <button
                  type="button"
                  className="p-button p-button--quiet"
                  disabled={index === 0}
                  onClick={() =>
                    change((c) => {
                      [c.heroProjectIds[index - 1], c.heroProjectIds[index]] = [
                        c.heroProjectIds[index]!,
                        c.heroProjectIds[index - 1]!,
                      ];
                    })
                  }
                >
                  Đưa concept lên trước
                </button>
              </div>
            ))}
            <h3>Đợt nhận lịch / concept nổi bật</h3>
            <Field label="Nội dung banner (để trống để ẩn)">
              <input
                value={draft.banner.text}
                maxLength={400}
                onChange={(e) =>
                  change((c) => {
                    c.banner.text = e.target.value;
                  })
                }
              />
            </Field>
            <div className="p-form-grid">
              <Field label="Bắt đầu (giờ Việt Nam)">
                <input
                  type="datetime-local"
                  value={
                    draft.banner.start
                      ? new Date(Date.parse(draft.banner.start) + 7 * 3600000)
                          .toISOString()
                          .slice(0, 16)
                      : ''
                  }
                  onChange={(e) =>
                    change((c) => {
                      c.banner.start = e.target.value
                        ? new Date(e.target.value + ':00+07:00').toISOString()
                        : '';
                    })
                  }
                />
              </Field>
              <Field label="Kết thúc (giờ Việt Nam)">
                <input
                  type="datetime-local"
                  value={
                    draft.banner.end
                      ? new Date(Date.parse(draft.banner.end) + 7 * 3600000)
                          .toISOString()
                          .slice(0, 16)
                      : ''
                  }
                  onChange={(e) =>
                    change((c) => {
                      c.banner.end = e.target.value
                        ? new Date(e.target.value + ':00+07:00').toISOString()
                        : '';
                    })
                  }
                />
              </Field>
            </div>
          </section>
        ) : null}
        {tab === 'pricing' ? (
          <>
            {(['fes', 'studio', 'outdoor'] as const).map((mode) => (
              <section className="p-card p-stack" key={mode}>
                <h3>{draft.pricing[mode].label}</h3>
                <Field label="Giới thiệu gói chụp">
                  <textarea
                    value={draft.pricing[mode].intro}
                    rows={3}
                    onChange={(e) =>
                      change((c) => {
                        c.pricing[mode].intro = e.target.value;
                      })
                    }
                  />
                </Field>
                <div className="p-two-col">
                  {draft.catalog[mode].map((p, i) => (
                    <div key={i}>
                      <h4>{i === 0 ? 'Solo' : 'Couple'}</h4>
                      <Field label="Giá gói (VNĐ)">
                        <input
                          type="number"
                          min="1"
                          max="1000000000"
                          value={p.amount}
                          onChange={(e) =>
                            change((c) => {
                              c.catalog[mode][i]!.amount = Number(e.target.value);
                            })
                          }
                        />
                      </Field>
                      <Field label="Số ảnh solo retouch">
                        <input
                          type="number"
                          min="0"
                          max="2000"
                          value={p.solo}
                          onChange={(e) =>
                            change((c) => {
                              c.catalog[mode][i]!.solo = Number(e.target.value);
                            })
                          }
                        />
                      </Field>
                      <Field label="Số ảnh couple retouch">
                        <input
                          type="number"
                          min="0"
                          max="2000"
                          value={p.couple}
                          onChange={(e) =>
                            change((c) => {
                              c.catalog[mode][i]!.couple = Number(e.target.value);
                            })
                          }
                        />
                      </Field>
                    </div>
                  ))}
                </div>
                <Field label="Lưu ý — mỗi dòng một ý">
                  <textarea
                    rows={5}
                    value={draft.pricing[mode].notes.join('\n')}
                    onChange={(e) =>
                      change((c) => {
                        c.pricing[mode].notes = e.target.value.split('\n');
                      })
                    }
                  />
                </Field>
              </section>
            ))}
            <section className="p-card">
              <Field label="Giá retouch thêm (VNĐ/ảnh)">
                <input
                  type="number"
                  min="0"
                  value={draft.extraRate}
                  onChange={(e) =>
                    change((c) => {
                      c.extraRate = Number(e.target.value);
                    })
                  }
                />
              </Field>
              <p>Giá và số ảnh hiển thị trên website sẽ đồng bộ từ các trường số này khi lưu.</p>
            </section>
          </>
        ) : null}
        {tab === 'rules' ? (
          <>
            <section className="p-card">
              <Field label="5 điều cần nhớ — mỗi dòng một ý">
                <textarea
                  rows={6}
                  value={draft.essentials.join('\n')}
                  onChange={(e) =>
                    change((c) => {
                      c.essentials = e.target.value.split('\n');
                    })
                  }
                />
              </Field>
              <Field label="Checklist chuẩn bị — mỗi dòng một mục">
                <textarea
                  rows={6}
                  value={draft.preparation.join('\n')}
                  onChange={(e) =>
                    change((c) => {
                      c.preparation = e.target.value.split('\n');
                    })
                  }
                />
              </Field>
            </section>
            {draft.rules.map((g, i) => (
              <section className="p-card" key={g.id}>
                <h3>{g.title}</h3>
                <Field label="Tên mục">
                  <input
                    value={g.title}
                    onChange={(e) =>
                      change((c) => {
                        c.rules[i]!.title = e.target.value;
                      })
                    }
                  />
                </Field>
                <Field label="Tóm tắt">
                  <input
                    value={g.summary}
                    onChange={(e) =>
                      change((c) => {
                        c.rules[i]!.summary = e.target.value;
                      })
                    }
                  />
                </Field>
                <Field label="Nội dung — mỗi dòng một điều khoản">
                  <textarea
                    rows={10}
                    value={g.items.join('\n')}
                    onChange={(e) =>
                      change((c) => {
                        c.rules[i]!.items = e.target.value.split('\n');
                      })
                    }
                  />
                </Field>
              </section>
            ))}
          </>
        ) : null}
        {tab === 'faq' ? (
          <section className="p-card">
            <h3>Những câu hỏi thường gặp</h3>
            {draft.faqs.map((q, i) => (
              <div className="p-editor-item" key={i}>
                <div className="p-form-grid">
                  <Field label="Chủ đề">
                    <select
                      value={q.topic || 'prepare'}
                      onChange={(e) =>
                        change((c) => {
                          c.faqs[i]!.topic = e.target.value as 'prepare' | 'photos' | 'delivery';
                        })
                      }
                    >
                      <option value="prepare">Chuẩn bị & đặt lịch</option>
                      <option value="photos">Ảnh & retouch</option>
                      <option value="delivery">Bàn giao & riêng tư</option>
                    </select>
                  </Field>
                  <Field label="Điều khoản liên quan">
                    <select
                      value={q.ruleId || 'booking'}
                      onChange={(e) =>
                        change((c) => {
                          c.faqs[i]!.ruleId = e.target.value;
                        })
                      }
                    >
                      {draft.rules.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Field label={`Câu hỏi ${i + 1}`}>
                  <input
                    value={q.question}
                    onChange={(e) =>
                      change((c) => {
                        c.faqs[i]!.question = e.target.value;
                      })
                    }
                  />
                </Field>
                <Field label="Trả lời">
                  <textarea
                    rows={4}
                    value={q.answer}
                    onChange={(e) =>
                      change((c) => {
                        c.faqs[i]!.answer = e.target.value;
                      })
                    }
                  />
                </Field>
                <button
                  type="button"
                  className="p-button p-button--quiet"
                  onClick={() =>
                    change((c) => {
                      c.faqs.splice(i, 1);
                    })
                  }
                >
                  Bỏ câu hỏi
                </button>
              </div>
            ))}
            <button
              type="button"
              className="p-button p-button--quiet"
              onClick={() =>
                change((c) => {
                  c.faqs.push({ question: '', answer: '', topic: 'prepare', ruleId: 'booking' });
                })
              }
            >
              Thêm câu hỏi
            </button>
          </section>
        ) : null}
        {tab === 'portfolio' ? (
          <section className="p-card p-stack">
            <h3>Chọn bộ ảnh chủ lực</h3>
            <p>Chọn tối đa 6 bộ và sắp xếp theo thứ tự kể chuyện trên trang chủ.</p>
            {draft.projects.map((p) => (
              <label className="p-project-choice" key={p.id}>
                <input
                  type="checkbox"
                  checked={draft.featuredProjectIds.includes(p.id)}
                  disabled={
                    !draft.featuredProjectIds.includes(p.id) && draft.featuredProjectIds.length >= 6
                  }
                  onChange={(e) =>
                    change((c) => {
                      c.featuredProjectIds = e.target.checked
                        ? [...c.featuredProjectIds, p.id]
                        : c.featuredProjectIds.filter((id) => id !== p.id);
                    })
                  }
                />
                {p.title || 'Bộ ảnh chưa đặt tên'}
              </label>
            ))}
            {draft.featuredProjectIds.map((id, i) => (
              <div className="p-row" key={id}>
                <span>
                  {i + 1}. {draft.projects.find((p) => p.id === id)?.title}
                </span>
                <button
                  className="p-button p-button--quiet"
                  disabled={i === 0}
                  onClick={() =>
                    change((c) => {
                      [c.featuredProjectIds[i - 1], c.featuredProjectIds[i]] = [
                        c.featuredProjectIds[i]!,
                        c.featuredProjectIds[i - 1]!,
                      ];
                    })
                  }
                >
                  Đưa bộ lên trước
                </button>
              </div>
            ))}
            <h3>Ảnh cho demo khách hàng</h3>
            <p>Chọn tối đa 12 ảnh công khai. Vị trí chưa có ảnh dùng khung minh họa ghi rõ DEMO.</p>
            {draft.portfolio.map((p) => (
              <label className="p-project-choice" key={`demo:${p.url}`}>
                <input
                  type="checkbox"
                  checked={draft.demoPhotos.some((d) => d.url === p.url)}
                  disabled={
                    !draft.demoPhotos.some((d) => d.url === p.url) && draft.demoPhotos.length >= 12
                  }
                  onChange={(e) =>
                    change((c) => {
                      c.demoPhotos = e.target.checked
                        ? [...c.demoPhotos, { url: p.url, alt: p.alt }]
                        : c.demoPhotos.filter((d) => d.url !== p.url);
                    })
                  }
                />
                <img src={p.url} alt="" />
                {p.title}
              </label>
            ))}
            {importedAssets.length ? (
              <>
                <h3>Ảnh khách đã cho phép, Melody đã đưa vào thư viện</h3>
                {importedAssets
                  .filter((a) => !draft.portfolio.some((p) => p.url === a.url))
                  .map((a) => (
                    <article className="p-project-choice" key={a.id}>
                      <img src={a.url} alt="" />
                      <span>
                        {a.filename} · {a.credit || 'Không ghi tên'}
                      </span>
                      <button
                        className="p-button p-button--quiet"
                        onClick={() =>
                          change((c) => {
                            c.portfolio.push({
                              url: a.url,
                              title: a.filename,
                              alt: '',
                              category: 'Portrait',
                              credit: a.credit,
                            });
                          })
                        }
                      >
                        Thêm ảnh vào bản nháp
                      </button>
                    </article>
                  ))}
              </>
            ) : null}
            <h3>Những bộ ảnh được phép giới thiệu</h3>
            <p>
              Upload ảnh dành riêng cho promotion. Album riêng của khách không được tự động đưa vào
              đây.
            </p>
            <AssetUpload
              label="Thêm ảnh vào bản nháp"
              onUpload={(url) =>
                change((c) => {
                  c.portfolio.push({ url, title: '', alt: '', category: 'Cosplay', credit: '' });
                })
              }
            />
            {draft.portfolio.map((p, i) => (
              <div key={p.url} className="p-editor-photo">
                <img
                  src={p.url}
                  alt={p.alt || 'Ảnh đang chỉnh nội dung'}
                  width="240"
                  height="300"
                />
                <div>
                  <Field label="Tên bộ ảnh / concept">
                    <input
                      value={p.title}
                      onChange={(e) =>
                        change((c) => {
                          c.portfolio[i]!.title = e.target.value;
                        })
                      }
                    />
                  </Field>
                  <Field label="Mô tả ảnh">
                    <input
                      value={p.alt}
                      onChange={(e) =>
                        change((c) => {
                          c.portfolio[i]!.alt = e.target.value;
                        })
                      }
                    />
                  </Field>
                  <Field label="Thể loại">
                    <input
                      value={p.category}
                      onChange={(e) =>
                        change((c) => {
                          c.portfolio[i]!.category = e.target.value;
                        })
                      }
                    />
                  </Field>
                  <Field label="Credit đã thống nhất">
                    <input
                      value={p.credit}
                      onChange={(e) =>
                        change((c) => {
                          c.portfolio[i]!.credit = e.target.value;
                        })
                      }
                    />
                  </Field>
                  <div className="p-actions">
                    <button
                      type="button"
                      className="p-button p-button--quiet"
                      disabled={i === 0}
                      onClick={() =>
                        change((c) => {
                          [c.portfolio[i - 1], c.portfolio[i]] = [
                            c.portfolio[i]!,
                            c.portfolio[i - 1]!,
                          ];
                        })
                      }
                    >
                      Đưa lên trước
                    </button>
                    <button
                      type="button"
                      className="p-button p-button--quiet"
                      onClick={() =>
                        change((c) => {
                          c.portfolio.splice(i, 1);
                        })
                      }
                    >
                      Bỏ khỏi promotion
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </section>
        ) : null}
        {tab === 'quotes' ? (
          <section className="p-card">
            <h3>Lời nhắn sau buổi chụp</h3>
            <p>Chỉ đăng feedback thật đã được khách đồng ý.</p>
            {draft.quotes.map((q, i) => (
              <div className="p-editor-item" key={i}>
                <Field label="Tên khách">
                  <input
                    value={q.name}
                    onChange={(e) =>
                      change((c) => {
                        c.quotes[i]!.name = e.target.value;
                      })
                    }
                  />
                </Field>
                <Field label="Lời nhắn">
                  <textarea
                    rows={3}
                    value={q.quote}
                    onChange={(e) =>
                      change((c) => {
                        c.quotes[i]!.quote = e.target.value;
                      })
                    }
                  />
                </Field>
                <Field label="Bối cảnh / bộ ảnh">
                  <input
                    value={q.context}
                    onChange={(e) =>
                      change((c) => {
                        c.quotes[i]!.context = e.target.value;
                      })
                    }
                  />
                </Field>
                <Field label="Link chia sẻ (tùy chọn)">
                  <input
                    type="url"
                    value={q.sourceUrl || ''}
                    onChange={(e) =>
                      change((c) => {
                        c.quotes[i]!.sourceUrl = e.target.value;
                      })
                    }
                  />
                </Field>
                <button
                  className="p-button p-button--quiet"
                  type="button"
                  onClick={() =>
                    change((c) => {
                      c.quotes.splice(i, 1);
                    })
                  }
                >
                  Bỏ feedback
                </button>
              </div>
            ))}
            <button
              className="p-button p-button--quiet"
              type="button"
              onClick={() =>
                change((c) => {
                  c.quotes.push({ name: '', quote: '', context: '', sourceUrl: '' });
                })
              }
            >
              Thêm feedback
            </button>
          </section>
        ) : null}
        {tab === 'settings' ? (
          <section className="p-card p-stack">
            <h3>Kênh liên hệ & nhận thanh toán</h3>
            {(
              [
                ['facebook', 'Facebook'],
                ['instagram', 'Instagram'],
                ['zalo', 'Zalo'],
                ['bank', 'Ngân hàng'],
                ['account', 'Số tài khoản'],
                ['accountName', 'Chủ tài khoản'],
              ] as const
            ).map(([key, label]) => (
              <Field label={label} key={key}>
                <input
                  value={draft.settings[key]}
                  onChange={(e) =>
                    change((c) => {
                      c.settings[key] = e.target.value;
                    })
                  }
                />
              </Field>
            ))}
            {draft.settings.qrImage ? (
              <div className="p-asset-preview">
                <img src={draft.settings.qrImage} alt="QR nhận tiền" />
                <button
                  type="button"
                  className="p-button p-button--quiet"
                  onClick={() =>
                    change((c) => {
                      c.settings.qrImage = '';
                    })
                  }
                >
                  Bỏ QR
                </button>
              </div>
            ) : null}
            <AssetUpload
              label="Dùng ảnh này làm QR nhận tiền"
              onUpload={(url) =>
                change((c) => {
                  c.settings.qrImage = url;
                })
              }
            />
          </section>
        ) : null}
      </div>
      <aside className="p-cms-preview">
        <div className="p-section-head">
          <h2>Xem nháp đã lưu</h2>
          <ActionButton onClick={save}>Lưu & cập nhật preview</ActionButton>
        </div>
        <Field label="Kích thước preview">
          <select value={viewport} onChange={(e) => setViewport(e.target.value)}>
            <option value="desktop">Desktop</option>
            <option value="tablet">Tablet</option>
            <option value="mobile">Mobile</option>
          </select>
        </Field>
        <label className="website-labels-toggle">
          <input
            type="checkbox"
            checked={showSlots}
            onChange={(e) => setShowSlots(e.target.checked)}
          />
          Hiện nhãn ảnh (tên file của từng vị trí)
        </label>
        <Field label="Trang đang preview">
          <select value={previewProject} onChange={(e) => setPreviewProject(e.target.value)}>
            <option value="">Trang chủ</option>
            <option value="page:about">Behind the lens / Thiết bị</option>
            <option value="page:sample">Portfolio / Ảnh mẫu</option>
            {draft.projects.map((p) => (
              <option key={p.id} value={p.slug}>
                {p.title || p.slug}
              </option>
            ))}
          </select>
        </Field>
        <PreviewFrame
          viewport={viewport}
          revision={previewVersion}
          slots={showSlots}
          page={
            previewProject.startsWith('page:')
              ? (previewProject.slice(5) as 'about' | 'sample')
              : undefined
          }
          projectSlug={previewProject.startsWith('page:') ? undefined : previewProject}
        />
      </aside>
    </div>
  );
}
