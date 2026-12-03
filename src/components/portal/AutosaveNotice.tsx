import { useState } from 'react';
import { useAutosave } from './useAutosave';
import { ActionButton, Notice } from './ui';
export default function AutosaveNotice<T>({
  controller: c,
  load,
  describe,
  label,
}: {
  controller: ReturnType<typeof useAutosave<T>>;
  load: () => Promise<{ value: T; version: number; editable?: boolean }>;
  describe: (v: T) => string;
  label: string;
}) {
  const [remote, setRemote] = useState<{ value: T; version: number; editable?: boolean } | null>(
    null,
  );
  return (
    <>
      {c.storageWarning ? <Notice kind="error">{c.storageWarning}</Notice> : null}
      {c.recovery ? (
        <Notice>
          {label}: có bản chưa đồng bộ trên thiết bị.{' '}
          <button className="p-button" onClick={() => c.restore(true)}>
            Khôi phục bản trên thiết bị
          </button>{' '}
          <button className="p-button p-button--quiet" onClick={() => c.restore(false)}>
            Dùng bản máy chủ
          </button>
        </Notice>
      ) : null}
      {c.blocked ? (
        <section className="p-card" role="alert">
          <h3>{label}: cần đối chiếu</h3>
          <p>{c.state}</p>
          <ActionButton onClick={async () => setRemote(await load())}>
            Tải bản máy chủ để đối chiếu
          </ActionButton>
          {remote ? (
            <>
              <div className="p-two-col">
                <div>
                  <h4>Trên thiết bị</h4>
                  <p className="p-prewrap">{describe(c.value)}</p>
                </div>
                <div>
                  <h4>Máy chủ</h4>
                  <p className="p-prewrap">{describe(remote.value)}</p>
                </div>
              </div>
              <button className="p-button" onClick={() => c.resolve(remote, false)}>
                Dùng bản máy chủ
              </button>{' '}
              {remote.editable !== false ? (
                <button
                  className="p-button p-button--quiet"
                  onClick={() => {
                    c.resolve(remote, true);
                    setRemote(null);
                  }}
                >
                  Lưu bản trên thiết bị thay bản máy chủ
                </button>
              ) : (
                <p>Danh sách hiện đã khóa. Hãy trao đổi với Melody nếu cần thay đổi.</p>
              )}
            </>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
