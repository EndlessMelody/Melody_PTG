import {
  OriginalUploadError,
  uploadOriginal,
  type OriginalResult,
  type OriginalTarget,
} from './original-upload';
import {
  cloneElement,
  isValidElement,
  useState,
  type SubmitEvent,
  type ReactNode,
  type ButtonHTMLAttributes,
} from 'react';
import { money } from '../../lib/portal/types';
import { readExif, type PhotoExif } from '../../lib/exif';
// These helpers render the shared ui-* primitives (src/styles/system/components.css) and keep
// their own behaviour: implicit labels, FormData saving, busy and error states.
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
  ) {
    super(message);
  }
}
export async function api<T>(path: string, data?: unknown): Promise<T> {
  const r = await fetch(path, {
    credentials: 'same-origin',
    ...(data !== undefined
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {}),
  });
  let result;
  try {
    result = await r.json();
  } catch {
    throw new Error('Máy chủ chưa phản hồi. Vui lòng thử lại.');
  }
  if (!r.ok) {
    if (r.status === 401 || r.status === 403) window.dispatchEvent(new Event('melody:revoke'));
    throw new ApiError(result.error || 'Không thể thực hiện thao tác.', r.status, result.code);
  }
  return result as T;
}
export const value = (f: FormData, key: string) => String(f.get(key) || '').trim();
export const number = (f: FormData, key: string) => Number(value(f, key));
export const iso = (f: FormData, key: string) =>
  value(f, key) ? new Date(`${value(f, key)}:00+07:00`).toISOString() : null;
export const localDate = (date: string | null | undefined) =>
  date ? new Date(new Date(date).getTime() + 7 * 3600000).toISOString().slice(0, 16) : '';
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  // An explicit accessible name keeps <select> option text and help text out of its label.
  const control = isValidElement<{ 'aria-label'?: string; 'aria-description'?: string }>(children)
    ? cloneElement(children, {
        'aria-label': children.props['aria-label'] || label,
        ...(hint ? { 'aria-description': hint } : {}),
      })
    : children;
  return (
    <label className="ui-field">
      <span className="ui-field__label">{label}</span>
      {control}
      {hint ? <small className="ui-field__hint">{hint}</small> : null}
    </label>
  );
}
export function Notice({
  children,
  kind = 'info',
}: {
  children: ReactNode;
  kind?: 'info' | 'error' | 'success';
}) {
  return (
    <div
      className={kind === 'info' ? 'ui-notice' : `ui-notice ui-notice--${kind}`}
      role={kind === 'error' ? 'alert' : 'status'}
    >
      {children}
    </div>
  );
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="ui-empty">
      <span className="ui-empty__mark" aria-hidden="true">
        ◎
      </span>
      <h3 className="ui-empty__title">{title}</h3>
      {children ? <p className="ui-empty__body">{children}</p> : null}
    </div>
  );
}
export function Form({
  children,
  onSave,
  label = 'Lưu thay đổi',
  className = '',
  reset = false,
}: {
  children: ReactNode;
  onSave: (f: FormData) => Promise<unknown>;
  label?: string;
  className?: string;
  reset?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (form.closest('.studio-shell')) form.dataset.studioPending = 'true';
    setPending(true);
    setError('');
    setSaved(false);
    try {
      await onSave(new FormData(form));
      if (reset) form.reset();
      delete form.dataset.studioDirty;
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể lưu.');
    } finally {
      delete form.dataset.studioPending;
      setPending(false);
    }
  }
  return (
    <form
      method="post"
      className={`p-form ${className}`}
      onSubmit={submit}
      onInput={(event) => {
        if (event.currentTarget.closest('.studio-shell'))
          event.currentTarget.dataset.studioDirty = 'true';
        setSaved(false);
      }}
      onChange={(event) => {
        if (event.currentTarget.closest('.studio-shell'))
          event.currentTarget.dataset.studioDirty = 'true';
        setSaved(false);
      }}
    >
      <fieldset disabled={pending}>
        {children}
        <div className="p-form-footer">
          <button className="ui-button" type="submit" aria-busy={pending || undefined}>
            {pending ? 'Đang lưu…' : label}
          </button>
          {saved ? (
            <span className="p-success" role="status">
              Đã lưu.
            </span>
          ) : null}
        </div>
      </fieldset>
      {error ? <Notice kind="error">{error}</Notice> : null}
    </form>
  );
}
export function ActionButton({
  children,
  onClick,
  danger = false,
  className = '',
  ...buttonProps
}: {
  children: ReactNode;
  onClick: () => Promise<unknown>;
  danger?: boolean;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'children'>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <span className="p-action">
      <button
        {...buttonProps}
        type="button"
        className={`ui-button ui-button--quiet ${danger ? 'ui-button--danger' : ''} ${className}`}
        disabled={busy || buttonProps.disabled}
        aria-busy={busy || undefined}
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            await onClick();
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Thao tác thất bại.');
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? 'Đang xử lý…' : children}
      </button>
      {error ? (
        <span className="p-error" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}
export function CopyButton({ text, label = 'Sao chép' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <ActionButton
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
        } catch {
          throw new Error('Trình duyệt chặn sao chép. Hãy chọn nội dung và sao chép thủ công.');
        }
      }}
    >
      {copied ? 'Đã sao chép' : label}
    </ActionButton>
  );
}
export function Amount({ amount }: { amount: number }) {
  return <span className="p-amount">{money(amount)}</span>;
}
export function Tabs({
  items,
  active,
  onChange,
}: {
  items: { id: string; label: string; count?: number }[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <nav className="ui-tabs" aria-label="Các mục booking">
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          className="ui-tabs__tab"
          aria-current={active === t.id ? 'page' : undefined}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {t.count ? <span className="ui-tabs__count">{t.count}</span> : null}
        </button>
      ))}
    </nav>
  );
}
export async function uploadPhoto(
  file: File,
  bookingId?: string,
  kind = 'solo',
  proofPhotoId?: string,
  options?: {
    requestKey?: string;
    changeNote?: string;
    /** 0–1 across preview and original; the original dominates for large files. */
    onProgress?: (fraction: number) => void;
  },
): Promise<{ url?: string; id?: string; original?: OriginalResult; exif?: PhotoExif }> {
  if (
    !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type) ||
    file.size > 50000000
  )
    throw new Error(`${file.name}: chọn JPG, PNG, WebP hoặc AVIF dưới 50 MB.`);
  const image = await createImageBitmap(file);
  if (image.width * image.height > 40000000) {
    image.close();
    throw new Error(`${file.name}: ảnh vượt 40 megapixel.`);
  }
  // Size after EXIF orientation (createImageBitmap applies it), so layouts get the true ratio.
  const meta: { width: number; height: number; taken_at?: string; exif: PhotoExif } = {
    width: image.width,
    height: image.height,
    exif: {},
  };
  if (file.type === 'image/jpeg') {
    // EXIF sits in the first segments; the canvas preview below drops it.
    const { taken_at, ...exif } = readExif(await file.slice(0, 262144).arrayBuffer());
    meta.exif = exif;
    if (taken_at) meta.taken_at = taken_at;
  }
  const scale = Math.min(1, 2200 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    image.close();
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Không thể tạo preview.'))),
      'image/webp',
      0.84,
    ),
  );
  if (blob.size > 3000000)
    throw new Error(`${file.name}: preview vẫn trên 3 MB. Hãy xuất ảnh nhỏ hơn.`);
  const data = new FormData();
  data.set('file', blob, 'preview.webp');
  data.set('filename', file.name);
  data.set('kind', kind);
  data.set('meta', JSON.stringify(meta));
  if (bookingId) data.set('bookingId', bookingId);
  if (proofPhotoId) data.set('proofPhotoId', proofPhotoId);
  if (options?.requestKey) data.set('request_key', options.requestKey);
  if (options?.changeNote) data.set('change_note', options.changeNote);
  const response = await fetch('/api/admin/upload', { method: 'POST', body: data });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Upload thất bại.');
  // Public photos: the stored preview carries no EXIF, so the caller keeps what was read here.
  if (!bookingId) result.exif = meta.exif;
  const share = blob.size / (blob.size + file.size);
  options?.onProgress?.(share);
  // Booking photos keep their full-resolution original on Google Drive when Drive is connected.
  if (bookingId && result.id) {
    const original: OriginalTarget = {
      bookingId,
      target: proofPhotoId ? 'proof' : 'photo',
      targetId: result.id,
    };
    try {
      result.original = await uploadOriginal(file, original, (f) =>
        options?.onProgress?.(share + (1 - share) * f),
      );
    } catch (e) {
      throw new OriginalUploadError(file, original, e instanceof Error ? e.message : 'lỗi mạng');
    }
  }
  options?.onProgress?.(1);
  return result;
}
