import { useEffect, useState } from 'react';
import { api, ActionButton, CopyButton, Notice } from './ui';

type SlotAsset = { id: string; filename: string; modifiedTime: string; url: string };
type Slot = { name: string; label: string; file: SlotAsset | null; duplicates: SlotAsset[] };
type Library = {
  configured: boolean;
  checkedAt?: number;
  slots: Slot[];
  unmatched?: SlotAsset[];
};

const time = (value: number | string) =>
  new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

/**
 * Checklist of About-page spots filled by file name from Drive `promotion/`.
 * Studio only reads Drive here; renaming or adding files happens in Google Drive itself.
 */
export default function DriveSlots() {
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api<Library>('/api/admin/drive')
      .then((value) => active && setLibrary(value))
      .catch((e: Error) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, []);
  const refresh = async () => {
    try {
      setLibrary(await api<Library>('/api/admin/drive', {}));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const filled = library?.slots.filter((slot) => slot.file).length ?? 0;
  return (
    <section className="p-card p-stack drive-slots">
      <div className="drive-slots__head">
        <div>
          <h3>Ảnh từ Google Drive theo tên file</h3>
          <p>
            Thả ảnh vào thư mục <strong>promotion/</strong> trên Drive và đặt{' '}
            <strong>đúng tên</strong> như bên dưới (đuôi .jpg, .png, .webp hoặc .avif đều được,
            không phân biệt hoa thường). Website tự hiển thị ảnh ở đúng vị trí đó, ưu tiên hơn ảnh
            upload trong Studio. Đổi tên hoặc xoá file trên Drive để gỡ.
          </p>
        </div>
        <ActionButton onClick={refresh}>Kiểm tra lại Drive</ActionButton>
      </div>
      {error ? <Notice kind="error">{error}</Notice> : null}
      {!library && !error ? <p>Đang đọc thư mục promotion/…</p> : null}
      {library?.configured === false ? (
        <Notice>
          Chưa cấu hình thư viện Drive công khai (MELODY_DRIVE_API_KEY và MELODY_DRIVE_ROOT_ID).
        </Notice>
      ) : null}
      {library?.configured ? (
        <p className="drive-slots__meta">
          {filled}/{library.slots.length} vị trí đã có ảnh
          {library.checkedAt ? ` · kiểm tra lúc ${time(library.checkedAt)}` : ''}. Website cập nhật
          trong khoảng 5 phút.
        </p>
      ) : null}
      {library?.configured ? (
        <ul className="drive-slots__list">
          {library.slots.map((slot) => (
            <li key={slot.name} className={slot.file ? 'is-filled' : 'is-empty'}>
              {slot.file ? (
                <img
                  src={`${slot.file.url}?size=thumb`}
                  alt=""
                  width="72"
                  height="72"
                  loading="lazy"
                />
              ) : (
                <span className="drive-slots__placeholder" aria-hidden="true">
                  +
                </span>
              )}
              <div className="drive-slots__body">
                <span className="drive-slots__label">{slot.label}</span>
                <code>{slot.name}.jpg</code>
                <span className="drive-slots__status">
                  {slot.file
                    ? `Đang hiển thị: ${slot.file.filename}`
                    : 'Chưa có ảnh — website dùng ảnh upload trong Studio (nếu có).'}
                </span>
                {slot.duplicates.length ? (
                  <Notice>
                    {slot.duplicates.length} file trùng tên (
                    {slot.duplicates.map((f) => f.filename).join(', ')}). Website dùng file sửa gần
                    nhất; hãy đổi tên hoặc xoá các file còn lại.
                  </Notice>
                ) : null}
              </div>
              <CopyButton text={slot.name} label="Chép tên" />
            </li>
          ))}
        </ul>
      ) : null}
      {library?.unmatched?.length ? (
        <details className="p-editor-item">
          <summary>
            {library.unmatched.length} ảnh khác trong promotion/ không khớp vị trí nào
          </summary>
          <p>
            Các ảnh này không tự hiển thị. Vẫn có thể chọn thủ công bằng “Chọn từ promotion”, hoặc
            đổi tên cho khớp một vị trí ở trên.
          </p>
          <ul className="drive-slots__unmatched">
            {library.unmatched.map((file) => (
              <li key={file.id}>{file.filename}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
