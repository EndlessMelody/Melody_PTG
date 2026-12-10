import { useCallback, useEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { api, ActionButton, Notice, Tabs } from './ui';
import { sendResumable } from './original-upload';
import { slotGroups, type Focus, type SlotGroup } from '../../lib/portal/drive-slots';

type Mode = 'fes' | 'studio' | 'outdoor';
type ImageFile = {
  id: string;
  name: string;
  url: string;
  modifiedTime: string;
  focus: Focus | null;
};
type Slot = {
  name: string;
  label: string;
  group: SlotGroup;
  ratio: number;
  file: ImageFile | null;
  duplicates: number;
};
type Library = {
  rootId: string | null;
  rootMatches: boolean;
  rootIdSet: boolean;
  apiKeySet: boolean;
  readable: boolean;
  readError: string | null;
};
type State = {
  tooLarge: { name: string; folder: string; megabytes: number }[];
  readable: boolean;
  checkedAt: number;
  connected: boolean;
  slots: Slot[];
  samples: Record<Mode, ImageFile[]>;
  library: Library;
};
type Target = { slot: string } | { sample: Mode };

const MAX = 20_000_000;
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const modes: { id: Mode; label: string }[] = [
  { id: 'fes', label: 'FES' },
  { id: 'studio', label: 'Studio' },
  { id: 'outdoor', label: 'Outdoor' },
];
const tabs = [...slotGroups, { id: 'sample' as const, label: 'Ảnh mẫu' }];

const MAX_PIXELS = 40_000_000;
const megabytes = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

function checkFile(file: File) {
  return TYPES.includes(file.type) ? '' : `${file.name}: chỉ nhận JPG, PNG, WebP hoặc AVIF.`;
}

/**
 * The website serves photos up to 20 MB and 40 megapixels. A bigger camera file is scaled down
 * here, in the browser, to a high-quality JPEG that fits; anything smaller is sent untouched.
 */
async function fitForWebsite(file: File): Promise<{ file: File; note: string }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { file, note: '' }; // the server checks the real type and size again
  }
  const { width, height } = bitmap;
  if (file.size <= MAX && width * height <= MAX_PIXELS) {
    bitmap.close();
    return { file, note: '' };
  }
  let scale = Math.min(1, Math.sqrt(36_000_000 / (width * height)), 7000 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  let blob: Blob | null = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', attempt ? 0.88 : 0.92),
    );
    if (blob && blob.size <= MAX) break;
    scale *= 0.8;
  }
  bitmap.close();
  if (!blob || blob.size > MAX) throw new Error(`${file.name}: ảnh quá lớn, không thu nhỏ được.`);
  const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
  return {
    file: new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified }),
    note: `${file.name} (${megabytes(file.size)}) đã được thu nhỏ còn ${canvas.width}×${canvas.height} px, ${megabytes(blob.size)} để website hiển thị được.`,
  };
}

/** Sends one photo to the Studio Drive folder: start → bytes to Google → verify. */
async function uploadToDrive(
  file: File,
  target: Target,
  focus: Focus | undefined,
  onProgress: (fraction: number) => void,
) {
  const session = await api<{ token: string; sessionUrl: string; chunkSize: number }>(
    '/api/admin/website-images/start',
    { target, filename: file.name, size: file.size, contentType: file.type, focus },
  );
  const fileId = await sendResumable(session.sessionUrl, file, session.chunkSize, onProgress);
  return api<{ id: string; name: string; olderKept: number }>('/api/admin/website-images/finish', {
    target,
    token: session.token,
    fileId,
  });
}

/** Click or drag on the photo to place the focus point; frames show how it crops. */
function FocusPicker({
  src,
  focus,
  onChange,
}: {
  src: string;
  focus: Focus;
  onChange: (focus: Focus) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const place = (e: PointerEvent<HTMLDivElement>) => {
    const rect = box.current!.getBoundingClientRect();
    const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)));
    onChange({
      x: clamp(((e.clientX - rect.left) / rect.width) * 100),
      y: clamp(((e.clientY - rect.top) / rect.height) * 100),
    });
  };
  const position = `${focus.x}% ${focus.y}%`;
  return (
    <div className="website-focus">
      <div
        ref={box}
        className="website-focus__canvas"
        role="slider"
        tabIndex={0}
        aria-label="Điểm nét của ảnh"
        aria-valuetext={`Ngang ${focus.x}%, dọc ${focus.y}%`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          place(e);
        }}
        onPointerMove={(e) => e.buttons && place(e)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 10 : 2;
          const move: Record<string, [number, number]> = {
            ArrowLeft: [-step, 0],
            ArrowRight: [step, 0],
            ArrowUp: [0, -step],
            ArrowDown: [0, step],
          };
          const delta = move[e.key];
          if (!delta) return;
          e.preventDefault();
          onChange({
            x: Math.min(100, Math.max(0, focus.x + delta[0])),
            y: Math.min(100, Math.max(0, focus.y + delta[1])),
          });
        }}
      >
        <img src={src} alt="" draggable={false} />
        <span className="website-focus__dot" style={{ left: `${focus.x}%`, top: `${focus.y}%` }} />
      </div>
      <div className="website-focus__frames" aria-label="Xem trước cách cắt ảnh">
        {[
          { label: 'Dọc 4:5', ratio: '4 / 5' },
          { label: 'Ngang 4:3', ratio: '4 / 3' },
          { label: 'Điện thoại 9:16', ratio: '9 / 16' },
        ].map((frame) => (
          <figure key={frame.label}>
            <img src={src} alt="" style={{ aspectRatio: frame.ratio, objectPosition: position }} />
            <figcaption>{frame.label}</figcaption>
          </figure>
        ))}
      </div>
      <p className="website-hint">
        Bấm hoặc kéo lên ảnh để đặt điểm nét (mắt, khuôn mặt…). Website luôn giữ điểm này trong
        khung ở mọi kích thước màn hình. Phím mũi tên để chỉnh từng chút.
      </p>
    </div>
  );
}

/** The dialog after a photo is dropped on a spot, or to change the focus of the current one. */
function SlotEditor({
  slot,
  file,
  onClose,
  onSaved,
}: {
  slot: Slot;
  file: File | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [focus, setFocus] = useState<Focus>(slot.file?.focus || { x: 50, y: 50 });
  const [progress, setProgress] = useState<number | null>(null);
  const [preview] = useState(() => (file ? URL.createObjectURL(file) : slot.file!.url));
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    return () => {
      if (file) URL.revokeObjectURL(preview);
    };
  }, [file, preview]);
  const save = async () => {
    if (file) {
      setProgress(0);
      try {
        const result = await uploadToDrive(file, { slot: slot.name }, focus, setProgress);
        onSaved(
          `Đã lưu ${result.name} lên Drive.${result.olderKept ? ' Ảnh cũ thả tay trên Drive vẫn còn ở đó — website dùng ảnh mới nhất.' : ''}`,
        );
      } finally {
        setProgress(null);
      }
    } else {
      await api('/api/admin/website-images/focus', { slot: slot.name, focus });
      onSaved(`Đã cập nhật điểm nét cho ${slot.name}.`);
    }
  };
  return (
    <dialog ref={dialog} className="website-editor" onClose={onClose}>
      <header className="website-editor__head">
        <div>
          <p className="website-name">{slot.name}</p>
          <h3>{slot.label}</h3>
        </div>
        <button type="button" className="ui-button ui-button--quiet" onClick={onClose}>
          Đóng
        </button>
      </header>
      <FocusPicker src={preview} focus={focus} onChange={setFocus} />
      {progress !== null ? (
        <progress value={progress} max={1} aria-label="Đang tải ảnh lên Drive" />
      ) : null}
      <footer className="website-editor__actions">
        <ActionButton className="ui-button--primary" onClick={save}>
          {file ? 'Lưu lên Drive' : 'Lưu điểm nét'}
        </ActionButton>
      </footer>
    </dialog>
  );
}

function DropZone({
  className,
  onFiles,
  multiple = false,
  children,
  label,
}: {
  className: string;
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  children: React.ReactNode;
  label: string;
}) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const files = [...e.dataTransfer.files];
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };
  return (
    <div
      className={`${className} ${over ? 'is-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      {children}
      <button type="button" className="website-pick" onClick={() => input.current?.click()}>
        {label}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        multiple={multiple}
        accept={TYPES.join(',')}
        onChange={(e) => {
          const files = [...(e.target.files || [])];
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </div>
  );
}

/**
 * Studio → Nội dung → Ảnh website: every website photo spot, filled by dropping a photo.
 * Photos go to the Studio-created "Melody Website" Drive folder with the spot's file name.
 */
export default function WebsiteImages({
  requestedSlot,
  onChanged,
}: {
  requestedSlot?: string;
  onChanged?: () => void;
}) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [group, setGroup] = useState<SlotGroup | 'sample'>('home');
  const [editing, setEditing] = useState<{ slot: Slot; file: File | null } | null>(null);
  const [sampleProgress, setSampleProgress] = useState<Record<Mode, string>>({
    fes: '',
    studio: '',
    outdoor: '',
  });
  const load = useCallback(async () => {
    try {
      setState(await api<State>('/api/admin/website-images'));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  // A label clicked in the preview opens its spot here.
  useEffect(() => {
    if (!requestedSlot || !state) return;
    if (requestedSlot.startsWith('Sample/')) return setGroup('sample');
    const slot = state.slots.find((s) => s.name === requestedSlot);
    if (!slot) return;
    setGroup(slot.group);
    requestAnimationFrame(() =>
      document
        .querySelector(`[data-website-slot="${requestedSlot}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
    );
  }, [requestedSlot, state]);
  const changed = async (text: string) => {
    setMessage(text);
    setEditing(null);
    await load();
    onChanged?.();
  };
  const pick = async (slot: Slot, files: File[]) => {
    const problem = checkFile(files[0]!);
    if (problem) return setError(problem);
    setError('');
    setMessage('Đang chuẩn bị ảnh…');
    try {
      const fitted = await fitForWebsite(files[0]!);
      setMessage(fitted.note);
      setEditing({ slot, file: fitted.file });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const addSamples = async (mode: Mode, files: File[]) => {
    const problems = files.map(checkFile).filter(Boolean);
    if (problems.length) setError(problems.join(' '));
    const good = files.filter((f) => !checkFile(f));
    let done = 0;
    for (const file of good) {
      setSampleProgress((p) => ({ ...p, [mode]: `Đang tải ${done + 1}/${good.length}…` }));
      try {
        const fitted = await fitForWebsite(file);
        if (fitted.note) setMessage(fitted.note);
        await uploadToDrive(fitted.file, { sample: mode }, undefined, () => undefined);
        done += 1;
      } catch (e) {
        setError(`${file.name}: ${(e as Error).message}`);
      }
    }
    setSampleProgress((p) => ({ ...p, [mode]: '' }));
    if (done) await changed(`Đã thêm ${done} ảnh vào Sample/${mode}.`);
  };
  const ready = state?.connected && state.library.rootId;
  const notReady = () =>
    setError('Hãy kết nối Google Drive và tạo thư mục “Melody Website” trước khi tải ảnh lên.');
  const visible = state?.slots.filter((slot) => slot.group === group) || [];
  return (
    <section className="p-card p-stack website-images">
      <div className="website-images__head">
        <div>
          <h3>Ảnh website</h3>
          <p>
            Kéo ảnh vào một ô (hoặc bấm “Chọn ảnh”), đặt điểm nét rồi lưu. Ảnh lên thẳng thư mục{' '}
            <strong>Melody Website</strong> trên Google Drive với đúng tên vị trí, và website đổi
            ngay. Bật “Hiện nhãn ảnh” ở khung preview để xem ô nào nằm ở đâu.
          </p>
        </div>
        <ActionButton onClick={load}>Tải lại</ActionButton>
      </div>
      {error ? <Notice kind="error">{error}</Notice> : null}
      {message ? <Notice kind="success">{message}</Notice> : null}
      {!state && !error ? <p>Đang đọc thư mục Drive…</p> : null}
      {state && !state.connected ? (
        <Notice>
          Chưa kết nối Google Drive. Vào <strong>Studio Desk → Cài đặt &amp; nhật ký</strong> để kết
          nối, rồi bấm <strong>Tạo thư mục website</strong>.
        </Notice>
      ) : null}
      {state?.connected && !state.library.rootId ? (
        <Notice>
          Chưa có thư mục “Melody Website”. Vào <strong>Studio Desk → Cài đặt &amp; nhật ký</strong>{' '}
          → Thư viện ảnh website → <strong>Tạo thư mục website</strong>.
        </Notice>
      ) : null}
      {ready && !state!.library.rootMatches ? (
        <Notice kind="error">
          Website đang đọc một thư mục khác. Đặt <code>MELODY_DRIVE_ROOT_ID</code> trên Vercel ={' '}
          <code>{state!.library.rootId}</code> rồi Redeploy — ảnh tải lên ở đây mới hiện trên
          website.
        </Notice>
      ) : null}
      {state?.tooLarge.length ? (
        <Notice kind="error">
          Website bỏ qua {state.tooLarge.length} ảnh lớn hơn 20 MB trên Drive:{' '}
          {state.tooLarge.map((f) => `${f.folder}/${f.name} (${f.megabytes} MB)`).join(', ')}. Tải
          lại ảnh đó qua đây — Studio tự thu nhỏ trước khi lưu.
        </Notice>
      ) : null}
      {state ? (
        <>
          <Tabs
            items={tabs.map((t) => ({
              id: t.id,
              label: t.label,
              count:
                t.id === 'sample'
                  ? modes.reduce((n, m) => n + state.samples[m.id].length, 0)
                  : state.slots.filter((s) => s.group === t.id && s.file).length,
            }))}
            active={group}
            onChange={(id) => setGroup(id as SlotGroup | 'sample')}
          />
          <div className="website-images__panel">
            {group === 'sample' ? (
              <div className="website-samples">
                {modes.map((mode) => (
                  <DropZone
                    key={mode.id}
                    className="website-sample"
                    multiple
                    label="Chọn ảnh"
                    onFiles={(files) => (ready ? addSamples(mode.id, files) : notReady())}
                  >
                    <header>
                      <strong>{mode.label}</strong>
                      <span className="website-name">Sample/{mode.id}</span>
                    </header>
                    <p className="website-hint">
                      {sampleProgress[mode.id] ||
                        'Thả nhiều ảnh cùng lúc. Tên tự đánh số theo thứ tự thả; tiêu đề lấy từ tên file.'}
                    </p>
                    <ul>
                      {state.samples[mode.id].map((photo) => (
                        <li key={photo.id}>
                          <img src={`${photo.url}?size=thumb`} alt="" loading="lazy" />
                          <span>{photo.name}</span>
                          <ActionButton
                            danger
                            onClick={async () => {
                              await api('/api/admin/website-images/remove', {
                                sample: mode.id,
                                fileId: photo.id,
                              });
                              await changed(`Đã gỡ ${photo.name} (chuyển vào promotion/_cu/).`);
                            }}
                          >
                            Gỡ
                          </ActionButton>
                        </li>
                      ))}
                    </ul>
                  </DropZone>
                ))}
              </div>
            ) : (
              <div className="website-slots">
                {visible.map((slot) => (
                  <DropZone
                    key={slot.name}
                    className={`website-slot ${slot.file ? 'is-filled' : 'is-empty'} ${requestedSlot === slot.name ? 'is-requested' : ''}`}
                    label={slot.file ? 'Thay ảnh' : 'Chọn ảnh'}
                    onFiles={(files) => (ready ? pick(slot, files) : notReady())}
                  >
                    <div
                      className="website-slot__frame"
                      data-website-slot={slot.name}
                      style={{ aspectRatio: String(slot.ratio) }}
                    >
                      {slot.file ? (
                        <img
                          src={`${slot.file.url}?size=thumb`}
                          alt=""
                          loading="lazy"
                          style={
                            slot.file.focus
                              ? { objectPosition: `${slot.file.focus.x}% ${slot.file.focus.y}%` }
                              : undefined
                          }
                        />
                      ) : (
                        <span>Thả ảnh vào đây</span>
                      )}
                    </div>
                    <p className="website-name">{slot.name}</p>
                    <p className="website-slot__label">{slot.label}</p>
                    {slot.duplicates ? (
                      <p className="website-hint">
                        Có {slot.duplicates + 1} file cùng tên — đang dùng file mới nhất.
                      </p>
                    ) : null}
                    {slot.file && ready ? (
                      <div className="website-slot__actions">
                        <button
                          type="button"
                          className="ui-button ui-button--quiet"
                          onClick={() => setEditing({ slot, file: null })}
                        >
                          Điểm nét
                        </button>
                        <ActionButton
                          danger
                          onClick={async () => {
                            await api('/api/admin/website-images/remove', { slot: slot.name });
                            await changed(`Đã gỡ ${slot.name} (chuyển vào promotion/_cu/).`);
                          }}
                        >
                          Gỡ
                        </ActionButton>
                      </div>
                    ) : null}
                  </DropZone>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}
      {editing ? (
        <SlotEditor
          slot={editing.slot}
          file={editing.file}
          onClose={() => setEditing(null)}
          onSaved={(text) => void changed(text)}
        />
      ) : null}
    </section>
  );
}
