import { useCallback, useEffect, useRef, useState } from 'react';
import { loadDraft, removeDraft, writeDraft } from '../../lib/portal/draft-storage';
import { ApiError } from './ui';
type Snapshot<T> = { value: T; version: number };
const controllers = new Map<string, () => Promise<void>>();
export async function flushDrafts() {
  for (const flush of controllers.values()) await flush();
}
export function useAutosave<T>({
  initial,
  version,
  storageKey,
  save,
  reload,
  equal = (a: T, b: T) => JSON.stringify(a) === JSON.stringify(b),
  enabled = true,
  initialSaved = true,
  normalize,
}: {
  initial: T;
  version: number;
  storageKey: string;
  enabled?: boolean;
  initialSaved?: boolean;
  normalize?: (value: T) => T;
  save: (value: T, version: number) => Promise<{ version: number }>;
  reload?: () => Promise<Snapshot<T>>;
  equal?: (a: T, b: T) => boolean;
}) {
  const [value, setValue] = useState(initial);
  const [state, setState] = useState(initialSaved ? 'Đã lưu' : 'Chờ lưu bản nháp đầu tiên…');
  const [blocked, setBlocked] = useState(false);
  const [recovery, setRecovery] = useState<Snapshot<T> | null>(null);
  const [storageWarning, setStorageWarning] = useState('');
  const [ready, setReady] = useState(false);
  const latest = useRef(initial),
    saved = useRef(initialSaved ? JSON.stringify(initial) : ''),
    currentVersion = useRef(version);
  const pending = useRef<Promise<void> | null>(null),
    paused = useRef(false),
    active = useRef(true);
  const revoked = useRef(false);
  const edited = useRef(false);
  const hydration = useRef<Promise<void>>(Promise.resolve());
  const saveRef = useRef(save);
  saveRef.current = save;
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const equalRef = useRef(equal);
  equalRef.current = equal;
  const normalizeRef = useRef(normalize);
  normalizeRef.current = normalize;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const [, rerender] = useState(0);
  const persist = useCallback(async () => {
    if (revoked.current) return;
    try {
      await writeDraft(storageKey, latest.current, currentVersion.current);
    } catch {
      if (active.current)
        setStorageWarning(
          'Trình duyệt không lưu được bản khôi phục trên thiết bị. Giữ trang mở tới khi tự lưu thành công.',
        );
    }
  }, [storageKey]);
  const flush = useCallback(async () => {
    await hydration.current;
    if (paused.current) throw new Error('Hãy đối chiếu bản nháp trước khi tiếp tục.');
    if (JSON.stringify(latest.current) === saved.current && !pending.current) return;
    if (!enabledRef.current) throw new Error('Danh sách hiện không thể chỉnh sửa.');
    if (pending.current) return pending.current;
    pending.current = (async () => {
      while (JSON.stringify(latest.current) !== saved.current) {
        const snapshot = latest.current,
          fingerprint = JSON.stringify(snapshot);
        if (active.current) setState('Đang lưu…');
        try {
          const result = await saveRef.current(snapshot, currentVersion.current);
          currentVersion.current = result.version;
          saved.current = fingerprint;
          if (JSON.stringify(latest.current) === fingerprint)
            await removeDraft(storageKey).catch(() => {});
          else await persist();
          if (active.current) {
            setState('Đã lưu');
            rerender((n) => n + 1);
          }
        } catch (error) {
          await persist();
          if (error instanceof ApiError && error.status === 409) {
            // A request can commit while its acknowledgement is lost. Accept only an
            // identical server value; differing drafts still require an explicit choice.
            const remote = await reloadRef.current?.().catch(() => null);
            if (remote && equalRef.current(remote.value, latest.current)) {
              currentVersion.current = remote.version;
              saved.current = JSON.stringify(latest.current);
              await removeDraft(storageKey).catch(() => {});
              if (active.current) {
                setState('Đã lưu');
                rerender((n) => n + 1);
              }
              continue;
            }
            paused.current = true;
            if (active.current) {
              setBlocked(true);
              setState('Bản trên máy chủ đã thay đổi. Cần đối chiếu.');
            }
          } else if (active.current) setState('Chưa lưu lên máy chủ. Thử lại khi có kết nối.');
          throw error;
        }
      }
    })().finally(() => {
      pending.current = null;
    });
    return pending.current;
  }, [persist, storageKey]);
  useEffect(() => {
    active.current = true;
    let cancelled = false;
    hydration.current = loadDraft<T>(storageKey)
      .then((stored) => {
        const row = stored && {
          ...stored,
          value: normalizeRef.current ? normalizeRef.current(stored.value) : stored.value,
        };
        if (
          !cancelled &&
          row &&
          (!saved.current || !equalRef.current(row.value, JSON.parse(saved.current))) &&
          !edited.current &&
          enabledRef.current
        ) {
          paused.current = true;
          setRecovery(row);
        } else if (!enabledRef.current) void removeDraft(storageKey).catch(() => {});
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    const online = () => {
      if (enabledRef.current && !paused.current) void flush().catch(() => {});
    };
    const leave = (e: BeforeUnloadEvent) => {
      if (JSON.stringify(latest.current) !== saved.current) {
        e.preventDefault();
      }
    };
    const revoke = () => {
      revoked.current = true;
      paused.current = true;
      setState('Phiên truy cập đã hết hiệu lực. Hãy đăng nhập lại.');
    };
    window.addEventListener('online', online);
    window.addEventListener('beforeunload', leave);
    window.addEventListener('melody:revoke', revoke);
    return () => {
      cancelled = true;
      active.current = false;
      window.removeEventListener('online', online);
      window.removeEventListener('beforeunload', leave);
      window.removeEventListener('melody:revoke', revoke);
    };
  }, [storageKey, flush]);
  useEffect(() => {
    const commit = async () => {
      if (JSON.stringify(latest.current) !== saved.current) await flush();
    };
    controllers.set(storageKey, commit);
    return () => {
      controllers.delete(storageKey);
    };
  }, [storageKey, flush]);
  useEffect(() => {
    if (!ready || !enabled || paused.current || JSON.stringify(latest.current) === saved.current)
      return;
    const timer = setTimeout(() => {
      void flush().catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [value, ready, enabled, flush]);
  // Refreshes may update the server version, but must never replace an unsaved edit.
  useEffect(() => {
    if (
      !pending.current &&
      !paused.current &&
      JSON.stringify(latest.current) === saved.current &&
      version > currentVersion.current
    ) {
      latest.current = initial;
      saved.current = JSON.stringify(initial);
      currentVersion.current = version;
      setValue(initial);
    }
  }, [initial, version]);
  function change(next: T) {
    edited.current = true;
    latest.current = next;
    setValue(next);
    setState('Chờ tự lưu…');
    void persist();
  }
  function resolve(snapshot: Snapshot<T>, keepLocal: boolean) {
    currentVersion.current = snapshot.version;
    saved.current = JSON.stringify(snapshot.value);
    if (!keepLocal) {
      latest.current = snapshot.value;
      setValue(snapshot.value);
      void removeDraft(storageKey).catch(() => {});
    }
    paused.current = false;
    setBlocked(false);
    setRecovery(null);
    setState(keepLocal ? 'Chờ tự lưu…' : 'Đã tải bản máy chủ');
    if (keepLocal) void flush().catch(() => {});
  }
  function restore(keep: boolean) {
    if (keep && recovery) {
      latest.current = recovery.value;
      setValue(recovery.value);
      currentVersion.current = recovery.version;
    }
    paused.current = false;
    setRecovery(null);
    if (keep) void flush().catch(() => {});
    else void removeDraft(storageKey).catch(() => {});
  }
  return {
    value,
    change,
    flush,
    state,
    blocked,
    recovery,
    restore,
    resolve,
    storageWarning,
    ready,
    getVersion: () => currentVersion.current,
  };
}
