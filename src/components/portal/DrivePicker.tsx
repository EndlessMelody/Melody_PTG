import { useEffect, useState } from 'react';
import { api, ActionButton, Field, Notice } from './ui';
import type { PromotionContent } from '../../lib/portal/types';
type Asset = { id: string; filename: string; url: string; mode?: string };
type Library = { configured: boolean; checkedAt?: number; photos: Asset[]; sample: Asset[] };
export default function DrivePicker({
  onSelect,
  details,
  onDetails,
}: {
  onSelect?: (url: string) => void;
  details?: PromotionContent['drivePhotoDetails'];
  onDetails?: (details: NonNullable<PromotionContent['drivePhotoDetails']>) => void;
}) {
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api<Library>('/api/admin/drive')
      .then((value) => {
        if (active) setLibrary(value);
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <details className="p-editor-item">
      <summary>
        Google Drive · {onDetails ? 'Thư viện & mô tả ảnh Sample' : 'Chọn từ promotion'}
      </summary>
      {error ? <Notice kind="error">{error}</Notice> : null}
      {!library && !error ? <p>Đang đọc thư viện…</p> : null}
      {library?.configured === false ? (
        <p>
          Cấu hình MELODY_DRIVE_API_KEY và MELODY_DRIVE_ROOT_ID trên máy chủ, bật Drive API và chia
          sẻ thư mục gốc ở chế độ “Anyone with the link / Viewer”.
        </p>
      ) : null}
      <ActionButton
        onClick={async () => {
          try {
            const value = await api<Library>('/api/admin/drive', {});
            setLibrary(value);
            setError('');
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        Làm mới từ Drive
      </ActionButton>
      {library?.checkedAt ? (
        <p>
          Đã kiểm tra:{' '}
          {new Date(library.checkedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}.
          Ảnh công khai được cache tối đa 5 phút.
        </p>
      ) : null}
      <div className="drive-picker-grid">
        {(onDetails ? library?.sample : library?.photos)?.map((photo) => (
          <article key={photo.id} className="p-stack">
            <img
              src={`${photo.url}?size=thumb`}
              alt={photo.filename}
              loading="lazy"
              width="160"
              height="160"
            />
            <span>
              {photo.filename}
              {photo.mode ? ` · ${photo.mode}` : ''}
            </span>
            {onSelect ? (
              <button
                type="button"
                className="p-button p-button--quiet"
                onClick={() => onSelect(photo.url)}
              >
                Dùng ảnh này
              </button>
            ) : null}
            {onDetails
              ? (['title', 'alt', 'credit'] as const).map((key) => (
                  <Field
                    key={key}
                    label={key === 'title' ? 'Tên ảnh' : key === 'alt' ? 'Mô tả ảnh' : 'Credit'}
                  >
                    <input
                      maxLength={key === 'alt' ? 600 : 200}
                      value={details?.[photo.id]?.[key] || ''}
                      onChange={(event) =>
                        onDetails({
                          ...details,
                          [photo.id]: {
                            title: '',
                            alt: '',
                            credit: '',
                            ...details?.[photo.id],
                            [key]: event.target.value,
                          },
                        })
                      }
                    />
                  </Field>
                ))
              : null}
          </article>
        ))}
      </div>
      {library?.configured && !(onDetails ? library.sample : library.photos).length ? (
        <p>Thư mục này chưa có ảnh hỗ trợ.</p>
      ) : null}
    </details>
  );
}
