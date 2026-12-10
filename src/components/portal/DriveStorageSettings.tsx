import { useEffect, useState } from 'react';
import { dateTime } from '../../lib/portal/types';
import { ActionButton, CopyButton, Notice, api } from './ui';
import WebsiteLibrarySetup from './WebsiteLibrarySetup';

interface DriveStatus {
  configured: boolean;
  missing: string[];
  redirectUri: string;
  connected: boolean;
  email: string | null;
  writeEnabled: boolean;
  quota: { limit: number | null; usage: number | null };
  lastError: string | null;
  lastCheckedAt: string | null;
  connectedAt: string | null;
  stats: { drive: number; drive_bytes: number; legacy: number };
}

const problems: Record<string, string> = {
  DRIVE_NOT_CONFIGURED:
    'Máy chủ chưa có thông tin Google OAuth. Xem hướng dẫn trong DRIVE-SETUP.md.',
  DRIVE_STATE_INVALID: 'Phiên kết nối đã hết hạn hoặc không khớp. Hãy bấm kết nối lại.',
  DRIVE_SCOPE_MISSING:
    'Google chưa cấp quyền lưu file. Khi kết nối, hãy đánh dấu ô cho phép Melody tạo và quản lý file.',
  DRIVE_ACCOUNT_MISMATCH:
    'Ảnh đang lưu trên Drive của tài khoản đã dùng trước đó. Hãy kết nối lại đúng tài khoản đó.',
  GOOGLE_AUTH_FAILED: 'Google chưa xác nhận kết nối. Vui lòng thử lại.',
  DRIVE_DISCONNECTED:
    'Google đã thu hồi quyền (đổi mật khẩu hoặc gỡ quyền ứng dụng). Ảnh trên Drive tạm không tải được cho tới khi kết nối lại.',
  TOKEN_UNREADABLE: 'Khóa MELODY_TOKEN_KEY trên máy chủ đã đổi. Hãy kết nối lại Drive.',
  TOKEN_KEY_MISSING: 'Máy chủ thiếu MELODY_TOKEN_KEY.',
  DRIVE_FULL: 'Google Drive đã hết dung lượng. Ảnh mới chưa lưu được.',
  DRIVE_UNAVAILABLE: 'Lần kiểm tra gần nhất Google Drive chưa phản hồi.',
  RATE_LIMIT: 'Đã thử kết nối quá nhiều lần. Vui lòng đợi vài phút.',
  UNAUTHORIZED: 'Phiên đăng nhập Studio đã hết hạn. Hãy đăng nhập lại rồi kết nối.',
};
const problem = (code: string) =>
  problems[code] || 'Chưa kết nối được Google Drive. Vui lòng thử lại.';

export const bytes = (n: number) => {
  if (n < 1024 ** 2) return `${Math.max(0, Math.round(n / 1024))} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
};

/** Reads ?drive=…&reason=… left by the OAuth callback, then removes it from the address bar. */
function callbackResult() {
  if (typeof location === 'undefined') return null;
  const url = new URL(location.href);
  const result = url.searchParams.get('drive');
  if (!result) return null;
  const reason = url.searchParams.get('reason') || '';
  url.searchParams.delete('drive');
  url.searchParams.delete('reason');
  history.replaceState(history.state, '', url);
  return { result, reason };
}

export default function DriveStorageSettings() {
  const [status, setStatus] = useState<DriveStatus | null>(null);
  const [error, setError] = useState('');
  const [flash] = useState(callbackResult);
  useEffect(() => {
    api<DriveStatus>('/api/admin/drive-storage')
      .then(setStatus)
      .catch((e) => setError(e instanceof Error ? e.message : 'Không tải được trạng thái Drive.'));
  }, []);
  const act = async (data: Record<string, unknown>) =>
    setStatus(await api<DriveStatus>('/api/admin/drive-storage', data));

  const used = status?.quota.usage ?? null,
    total = status?.quota.limit ?? null;
  return (
    <section className="ui-card p-stack drive-storage" aria-labelledby="drive-storage-title">
      <header className="drive-storage__head">
        <h3 id="drive-storage-title">Lưu trữ ảnh trên Google Drive</h3>
        {status ? (
          <span
            className={`ui-badge ${status.connected ? (status.lastError ? 'ui-badge--warning' : 'ui-badge--success') : ''}`}
          >
            {status.connected ? (status.lastError ? 'Cần kiểm tra' : 'Đã kết nối') : 'Chưa kết nối'}
          </span>
        ) : null}
      </header>
      {flash?.result === 'connected' ? (
        <Notice kind="success">Đã kết nối Google Drive.</Notice>
      ) : null}
      {flash?.result === 'cancelled' ? (
        <Notice>Đã hủy kết nối với Google. Chưa có gì thay đổi.</Notice>
      ) : null}
      {flash?.result === 'error' ? <Notice kind="error">{problem(flash.reason)}</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
      {!status && !error ? <p>Đang tải trạng thái Drive…</p> : null}

      {status && !status.configured ? (
        <>
          <p>
            Máy chủ chưa đủ thông tin để kết nối Drive. Thêm các biến môi trường sau trên Vercel rồi
            triển khai lại:{' '}
            {status.missing.map((m) => (
              <code key={m}>{m} </code>
            ))}
          </p>
          <p>
            Địa chỉ chuyển hướng cần khai báo trong Google Cloud: <code>{status.redirectUri}</code>{' '}
            <CopyButton text={status.redirectUri} label="Sao chép địa chỉ" />
          </p>
        </>
      ) : null}

      {status?.configured && !status.connected ? (
        <>
          <p>
            Khi kết nối, ảnh và tệp mới được lưu trong thư mục <strong>Melody Studio</strong> trên
            Google Drive của anh. Melody chỉ thấy các file do chính ứng dụng tạo ra.
          </p>
          {status.email ? (
            <p>
              Lần trước dùng <strong>{status.email}</strong>
              {status.stats.drive
                ? ' và đang có ảnh lưu ở đó, nên cần kết nối lại đúng tài khoản này.'
                : '.'}
            </p>
          ) : null}
          <a className="ui-button" href="/api/admin/drive-storage/connect">
            Kết nối Google Drive
          </a>
        </>
      ) : null}

      {status?.connected ? (
        <>
          <dl className="drive-storage__facts">
            <div>
              <dt>Tài khoản</dt>
              <dd>{status.email}</dd>
            </div>
            <div>
              <dt>Dung lượng Google</dt>
              <dd>
                {used != null && total ? (
                  <>
                    <meter
                      min={0}
                      max={total}
                      value={used}
                      low={total * 0.75}
                      high={total * 0.9}
                      optimum={0}
                      aria-label="Dung lượng Google đã dùng"
                    />
                    {bytes(used)} / {bytes(total)}
                  </>
                ) : used != null ? (
                  `${bytes(used)} (không giới hạn)`
                ) : (
                  'Chưa rõ'
                )}
              </dd>
            </div>
            <div>
              <dt>File của Melody</dt>
              <dd>
                {status.stats.drive} file trên Drive ({bytes(status.stats.drive_bytes)})
                {status.stats.legacy ? ` · ${status.stats.legacy} file cũ vẫn ở Supabase` : ''}
              </dd>
            </div>
            <div>
              <dt>Kiểm tra gần nhất</dt>
              <dd>{status.lastCheckedAt ? dateTime(status.lastCheckedAt) : '—'}</dd>
            </div>
          </dl>
          {status.lastError ? <Notice kind="error">{problem(status.lastError)}</Notice> : null}
          {status.lastError === 'DRIVE_DISCONNECTED' || status.lastError === 'TOKEN_UNREADABLE' ? (
            <a className="ui-button" href="/api/admin/drive-storage/connect">
              Kết nối lại Google Drive
            </a>
          ) : null}
          <label className="drive-storage__toggle">
            <input
              type="checkbox"
              checked={status.writeEnabled}
              onChange={(e) => {
                const enabled = e.currentTarget.checked;
                act({ action: 'write', enabled }).catch((err) =>
                  setError(err instanceof Error ? err.message : 'Chưa lưu được lựa chọn.'),
                );
              }}
            />
            Lưu ảnh và tệp mới vào Google Drive
          </label>
          {!status.writeEnabled ? (
            <p>
              Đang tắt: ảnh mới tạm lưu ở Supabase. Ảnh đã có trên Drive vẫn hiển thị bình thường.
            </p>
          ) : null}
          <div className="p-actions">
            <ActionButton onClick={() => act({ action: 'check' })}>Kiểm tra kết nối</ActionButton>
            <details>
              <summary>Ngắt kết nối</summary>
              <p>
                Ảnh mới sẽ lưu ở Supabase.{' '}
                {status.stats.drive
                  ? `${status.stats.drive} ảnh đang ở Drive sẽ không tải được cho tới khi kết nối lại đúng tài khoản ${status.email}. `
                  : ''}
                File trên Drive không bị xóa.
              </p>
              <ActionButton danger onClick={() => act({ action: 'disconnect' })}>
                Tôi hiểu, ngắt kết nối
              </ActionButton>
            </details>
          </div>
          <WebsiteLibrarySetup />
        </>
      ) : null}
    </section>
  );
}
