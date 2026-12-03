import { useEffect, useRef, useState } from 'react';
import { api, ActionButton, Field, Notice } from './ui';
type GuestData = {
  name: string;
  locked: boolean;
  expires_at: string;
  photos: { id: string; filename: string; group_name: string }[];
  votes: string[];
};
export default function CompanionApp() {
  const pendingToken = useRef('');
  const [data, setData] = useState<GuestData | null>(null),
    [error, setError] = useState(''),
    [page, setPage] = useState(0),
    [group, setGroup] = useState('*');
  async function load() {
    const token = pendingToken.current || location.hash.slice(1);
    if (token) {
      pendingToken.current = token;
      history.replaceState({}, '', location.pathname);
      await api('/api/client/companion/session', { token });
      pendingToken.current = '';
    }
    setData(await api<GuestData>('/api/client/companion/data'));
    setError('');
  }
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);
  const photos = data?.photos.filter((p) => group === '*' || p.group_name === group) || [];
  return (
    <div className="p-client-shell p-guest-shell">
      <header className="p-client-top">
        <a href="/" className="p-wordmark">
          melody<span>CHỌN ẢNH CÙNG BẠN</span>
        </a>
      </header>
      <main id="portal-main" className="p-client-main p-stack">
        <h1>{data ? `Cùng ${data.name} chọn những frame yêu thích` : 'Lời mời chọn ảnh'}</h1>
        <p>Đây là lượt bình chọn tham khảo. Chủ booking sẽ chốt danh sách retouch.</p>
        {error ? (
          <Notice kind="error">
            {error} <ActionButton onClick={load}>Thử lại</ActionButton>
          </Notice>
        ) : null}
        {data ? (
          <>
            {data.locked ? (
              <Notice>Danh sách đã khóa. Bạn có thể xem lại nhưng không thể đổi bình chọn.</Notice>
            ) : null}
            <Field label="Nhóm ảnh được mời xem">
              <select
                value={group}
                onChange={(e) => {
                  setGroup(e.target.value);
                  setPage(0);
                }}
              >
                <option value="*">Tất cả nhóm được mời</option>
                {[...new Set(data.photos.map((p) => p.group_name))].map((g) => (
                  <option key={g} value={g}>
                    {g || 'Nhóm chung'}
                  </option>
                ))}
              </select>
            </Field>
            <div className="p-photo-grid">
              {photos.slice(page * 12, page * 12 + 12).map((p) => (
                <article className="p-card" key={p.id}>
                  <img
                    src={`/api/client/companion/media/${p.id}`}
                    alt={p.filename}
                    loading="lazy"
                    width="600"
                    height="750"
                  />
                  <p>{p.filename}</p>
                  <ActionButton
                    disabled={data.locked}
                    aria-pressed={data.votes.includes(p.id)}
                    onClick={async () => {
                      setData(
                        await api<GuestData>('/api/client/companion/vote', {
                          photo_id: p.id,
                          vote: !data.votes.includes(p.id),
                        }),
                      );
                    }}
                  >
                    {data.votes.includes(p.id) ? '♥ Đã bình chọn' : '♡ Bình chọn ảnh này'}
                  </ActionButton>
                </article>
              ))}
            </div>
            <div className="p-pagination">
              <button
                className="p-button"
                type="button"
                disabled={!page}
                onClick={() => setPage((p) => p - 1)}
              >
                Trước
              </button>
              <span>
                {page + 1}/{Math.max(1, Math.ceil(photos.length / 12))}
              </span>
              <button
                className="p-button"
                type="button"
                disabled={(page + 1) * 12 >= photos.length}
                onClick={() => setPage((p) => p + 1)}
              >
                Sau
              </button>
            </div>
          </>
        ) : !error ? (
          <p role="status">Đang mở lời mời…</p>
        ) : null}
      </main>
    </div>
  );
}
