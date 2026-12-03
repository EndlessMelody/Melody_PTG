import { useEffect, useMemo, useRef, useState } from 'react';
import type { BookingDetail, Moodboard } from '../../lib/portal/types';
import {
  emptyUpgrade,
  type SessionPreferences,
  type ClientAccount,
} from '../../lib/portal/client-upgrade';
import { api, ActionButton, Field, Notice } from './ui';
import { useAutosave } from './useAutosave';
import AutosaveNotice from './AutosaveNotice';
import { attachmentUrl, detailUrl, uploadClientFile, type UpgradeProps } from './upgrade-ui';
type Photo = Omit<Moodboard['items'][number], 'note'>;
export const preferenceLabels: Record<keyof SessionPreferences, string> = {
  angles: 'Góc mặt và phong cách yêu thích',
  retouch: 'Mức retouch mong muốn',
  preserve: 'Chi tiết muốn giữ tự nhiên',
  boundaries: 'Điều bạn không thoải mái khi chụp',
};
const brief = (d: BookingDetail) => ({
  items: (d.booking.moodboard?.items || []).map(({ key, note }) => ({ key, note })),
  note: d.booking.moodboard?.note || '',
  preferences: d.upgrade?.preferences || emptyUpgrade().preferences,
});
export default function PreparationEditor({ detail, admin, command, refresh }: UpgradeProps) {
  const b = detail.booking,
    u = { ...emptyUpgrade(), ...detail.upgrade };
  const editable = ['discussion', 'awaiting_deposit', 'confirmed'].includes(b.status);
  const [library, setLibrary] = useState<Photo[]>([]),
    [error, setError] = useState(''),
    [query, setQuery] = useState(''),
    [page, setPage] = useState(0);
  const [uploaded, setUploaded] = useState<Photo[]>([]),
    [profile, setProfile] = useState<ClientAccount | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const editor = useAutosave({
    initial: brief(detail),
    version: u.brief_version,
    storageKey: `brief:${admin ? 'admin' : 'client'}:${detail.draft_scope}`,
    enabled: editable,
    save: (data, expected_version) =>
      api<{ version: number }>(`/api/${admin ? 'admin' : 'client'}/command`, {
        action: 'brief_save',
        bookingId: b.id,
        data: { ...data, expected_version },
      }),
    reload: async () => {
      const current = await api<BookingDetail>(detailUrl(b.id, admin));
      await refresh();
      return { value: brief(current), version: current.upgrade?.brief_version || 0 };
    },
  });
  const editorRef = useRef(editor);
  editorRef.current = editor;
  useEffect(() => {
    if (!admin)
      api<{ account: ClientAccount | null }>('/api/client/account')
        .then((d) => setProfile(d.account))
        .catch(() => {});
  }, [admin]);
  const photos = useMemo(
    () => new Map([...(b.moodboard?.items || []), ...library, ...uploaded].map((p) => [p.key, p])),
    [b.moodboard, library, uploaded],
  );
  const blocked = !editable || !editor.ready || editor.blocked || !!editor.recovery;
  const changed = editor.getVersion() !== u.brief_approved_version;
  const visible = library.filter((p) =>
    `${p.title} ${p.alt}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  async function loadLibrary() {
    setShowLibrary(!showLibrary);
    if (!library.length) {
      try {
        setLibrary(
          (await api<{ photos: Photo[] }>(`/api/${admin ? 'admin' : 'client'}/library`)).photos,
        );
      } catch (e) {
        setError((e as Error).message);
      }
    }
  }
  return (
    <section className="ui-card p-stack p-brief-editor" aria-label="Brief buổi chụp">
      <div className="p-section-head">
        <div>
          <p className="p-eyebrow">CÙNG CHUẨN BỊ</p>
          <h3>Moodboard & mong muốn của bạn</h3>
        </div>
        <span className="ui-badge">
          {!changed
            ? 'Đã thống nhất'
            : u.brief_submitted_version === u.brief_version
              ? 'Chờ Melody xác nhận'
              : 'Bản nháp'}
        </span>
      </div>
      <p>Chọn tối đa 8 ảnh và ghi điều bạn muốn thử. Các mong muốn bên dưới đều có thể bỏ qua.</p>
      <AutosaveNotice<ReturnType<typeof brief>>
        controller={editor}
        label="Brief buổi chụp"
        describe={(v) => JSON.stringify(v, null, 2)}
        load={async () => {
          const current = await api<BookingDetail>(detailUrl(b.id, admin));
          return {
            value: brief(current),
            version: current.upgrade?.brief_version || 0,
            editable: ['discussion', 'awaiting_deposit', 'confirmed'].includes(
              current.booking.status,
            ),
          };
        }}
      />
      <small role="status">{editor.state}</small>
      {error ? <Notice kind="error">{error}</Notice> : null}
      <Field label="Ý tưởng chung">
        <textarea
          rows={2}
          maxLength={1400}
          disabled={blocked}
          value={editor.value.note}
          onChange={(e) => editor.change({ ...editor.value, note: e.target.value })}
        />
      </Field>
      <div className="p-moodboard-grid">
        {editor.value.items.map((item, index) => {
          const photo = photos.get(item.key);
          return (
            <article key={item.key} className="p-brief-photo">
              {photo ? (
                <img
                  src={
                    item.key.startsWith('attachment:')
                      ? attachmentUrl(item.key.slice(11), b.id, admin)
                      : photo.url
                  }
                  alt={photo.alt}
                  loading="lazy"
                  width="240"
                  height="180"
                />
              ) : null}
              <Field label={`Ghi chú ảnh ${index + 1}`}>
                <textarea
                  rows={2}
                  maxLength={500}
                  disabled={blocked}
                  value={item.note}
                  onChange={(e) =>
                    editor.change({
                      ...editor.value,
                      items: editor.value.items.map((p) =>
                        p.key === item.key ? { ...p, note: e.target.value } : p,
                      ),
                    })
                  }
                />
              </Field>
              <button
                type="button"
                className="ui-button ui-button--quiet"
                disabled={blocked}
                onClick={() =>
                  editor.change({
                    ...editor.value,
                    items: editor.value.items.filter((p) => p.key !== item.key),
                  })
                }
              >
                Bỏ ảnh {index + 1}
              </button>
            </article>
          );
        })}
      </div>
      {editable ? (
        <>
          <div className="p-actions">
            <ActionButton disabled={blocked} onClick={loadLibrary}>
              {showLibrary ? 'Đóng thư viện' : 'Chọn ảnh thư viện'}
            </ActionButton>
            <label className="p-field">
              <span>Ảnh tham khảo riêng · tối đa 3 MB</span>
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                disabled={blocked || editor.value.items.length >= 8}
              />
            </label>
            <ActionButton
              disabled={blocked || editor.value.items.length >= 8}
              onClick={async () => {
                const file = fileInput.current?.files?.[0];
                if (!file) throw new Error('Hãy chọn ảnh tham khảo.');
                const item = await uploadClientFile(file, b.id, admin, 'moodboard');
                const key = `attachment:${item.id}`;
                setUploaded((a) => [
                  ...a,
                  {
                    key,
                    url: attachmentUrl(item.id, b.id, admin),
                    title: item.filename,
                    alt: item.filename,
                  },
                ]);
                const current = editorRef.current.value;
                if (current.items.length >= 8)
                  throw new Error('Moodboard đã đủ 8 ảnh. Hãy bỏ một ảnh trước khi thêm.');
                editorRef.current.change({
                  ...current,
                  items: [...current.items, { key, note: '' }],
                });
                if (fileInput.current) fileInput.current.value = '';
              }}
            >
              Thêm ảnh riêng
            </ActionButton>
          </div>
          {showLibrary ? (
            <div className="p-library-panel">
              <Field label="Tìm ảnh thư viện">
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(0);
                  }}
                />
              </Field>
              <div className="p-library-grid">
                {visible.slice(page * 8, page * 8 + 8).map((p) => (
                  <button
                    type="button"
                    key={p.key}
                    disabled={
                      blocked ||
                      editor.value.items.length >= 8 ||
                      editor.value.items.some((i) => i.key === p.key)
                    }
                    onClick={() =>
                      editor.change({
                        ...editor.value,
                        items: [...editor.value.items, { key: p.key, note: '' }],
                      })
                    }
                  >
                    <img src={p.url} alt={p.alt} loading="lazy" width="160" height="120" />
                    <span>{p.title}</span>
                  </button>
                ))}
              </div>
              <div className="p-pagination">
                <button
                  type="button"
                  className="ui-button"
                  disabled={!page}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Trước
                </button>
                <span>
                  {page + 1}/{Math.max(1, Math.ceil(visible.length / 8))}
                </span>
                <button
                  type="button"
                  className="ui-button"
                  disabled={(page + 1) * 8 >= visible.length}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Sau
                </button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
      <details className="p-preferences" open>
        <summary>Mong muốn cho buổi chụp · không bắt buộc</summary>
        <div className="p-form-grid">
          {(Object.keys(preferenceLabels) as (keyof SessionPreferences)[]).map((key) => (
            <Field label={preferenceLabels[key]} key={key}>
              <textarea
                rows={2}
                maxLength={1000}
                disabled={blocked}
                value={editor.value.preferences[key]}
                onChange={(e) =>
                  editor.change({
                    ...editor.value,
                    preferences: { ...editor.value.preferences, [key]: e.target.value },
                  })
                }
              />
            </Field>
          ))}
        </div>
      </details>
      {!admin && profile ? (
        <div className="p-actions">
          <ActionButton
            disabled={blocked}
            onClick={async () =>
              editor.change({ ...editor.value, preferences: profile.preferences })
            }
          >
            Dùng sở thích đã lưu
          </ActionButton>
          <ActionButton
            disabled={blocked}
            onClick={async () => {
              await editor.flush();
              setProfile(
                await api<ClientAccount>('/api/client/account/save', {
                  expected_version: profile.version,
                  preferences: editor.value.preferences,
                  notifications: profile.notifications,
                }),
              );
            }}
          >
            Lưu làm sở thích cho lần sau
          </ActionButton>
        </div>
      ) : null}
      {editable ? (
        <div className="p-actions">
          <ActionButton
            disabled={blocked}
            onClick={async () => {
              await editor.flush();
              await refresh();
            }}
          >
            Lưu brief
          </ActionButton>
          {!admin ? (
            <ActionButton
              disabled={blocked}
              onClick={async () => {
                await editor.flush();
                await command('brief_submit', { expected_version: editor.getVersion() });
              }}
            >
              Gửi brief để thống nhất
            </ActionButton>
          ) : u.brief_submitted_version === u.brief_version &&
            u.brief_approved_version !== u.brief_version ? (
            <ActionButton
              disabled={blocked}
              onClick={async () => {
                await editor.flush();
                await command('brief_approve', { expected_version: editor.getVersion() });
              }}
            >
              Xác nhận brief đã thống nhất
            </ActionButton>
          ) : null}
        </div>
      ) : (
        <Notice>Brief được giữ lại để tham khảo trong quá trình chụp và hậu kỳ.</Notice>
      )}
    </section>
  );
}
