import { useEffect, useState } from 'react';
import { ActionButton, CopyButton, Notice, api } from './ui';

interface LibraryStatus {
  rootId: string | null;
  url: string | null;
  apiKeySet: boolean;
  rootIdSet: boolean;
  rootMatches: boolean;
  readable: boolean;
  readError: string | null;
  counts: { sample: number; promotion: number } | null;
}
interface SetupResult {
  result: { rootId: string; created: boolean; samplesAdded: number };
  status: LibraryStatus;
}

function Step({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <li className={done ? 'is-done' : ''}>
      <span aria-hidden="true">{done ? '✓' : '○'}</span>
      <div>{children}</div>
    </li>
  );
}

/**
 * Builds the public website photo library (Sample/…, promotion/, _mau-thu/) on the connected
 * Drive and walks the owner through the two Vercel variables the website needs to read it.
 */
export default function WebsiteLibrarySetup() {
  const [status, setStatus] = useState<LibraryStatus | null>(null);
  const [done, setDone] = useState<SetupResult['result'] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<LibraryStatus>('/api/admin/drive-storage/website')
      .then(setStatus)
      .catch((e: Error) => setError(e.message));
  }, []);
  const ready = !!status?.rootMatches && status.readable;
  return (
    <section className="website-library p-stack" aria-labelledby="website-library-title">
      <h4 id="website-library-title">Thư viện ảnh website (công khai)</h4>
      <p>
        Website đọc ảnh mẫu và ảnh giới thiệu từ một thư mục Drive được chia sẻ công khai. Bấm nút
        để Studio tạo sẵn thư mục <strong>Melody Website</strong> với <code>Sample/fes</code>,{' '}
        <code>Sample/studio</code>, <code>Sample/outdoor</code>, <code>promotion/</code> và vài ảnh
        thử trong <code>_mau-thu/</code> (website không hiển thị thư mục này).
      </p>
      {error ? <Notice kind="error">{error}</Notice> : null}
      {done ? (
        <Notice kind="success">
          {done.created ? 'Đã tạo thư mục Melody Website' : 'Thư mục Melody Website đã có sẵn'}
          {done.samplesAdded ? ` và thêm ${done.samplesAdded} ảnh thử vào _mau-thu/.` : '.'}
        </Notice>
      ) : null}
      {!status && !error ? <p>Đang kiểm tra thư viện…</p> : null}
      {status ? (
        <ol className="website-library__steps">
          <Step done={!!status.rootId}>
            <strong>Tạo thư mục trên Drive</strong>
            {status.rootId ? (
              <p>
                ID thư mục: <code>{status.rootId}</code>{' '}
                <CopyButton text={status.rootId} label="Chép ID" />{' '}
                <a href={status.url!} target="_blank" rel="noopener noreferrer">
                  Mở trên Drive ↗
                </a>
              </p>
            ) : (
              <p>Chưa có. Bấm “Tạo thư mục website” bên dưới.</p>
            )}
          </Step>
          <Step done={status.apiKeySet}>
            <strong>
              Đặt <code>MELODY_DRIVE_API_KEY</code> trên Vercel
            </strong>
            <p>
              API key Google chỉ đọc. Trong Google Cloud → Credentials, giới hạn key chỉ dùng cho{' '}
              <em>Google Drive API</em>.
            </p>
          </Step>
          <Step done={status.rootMatches}>
            <strong>
              Đặt <code>MELODY_DRIVE_ROOT_ID</code> bằng ID thư mục ở bước 1
            </strong>
            {status.rootIdSet && status.rootId && !status.rootMatches ? (
              <p>
                Biến này đang trỏ tới một thư mục khác. Thay bằng ID ở bước 1 rồi triển khai lại.
              </p>
            ) : (
              <p>Lưu biến trên Vercel rồi triển khai lại (Redeploy) để website nhận giá trị mới.</p>
            )}
          </Step>
          <Step done={status.readable}>
            <strong>Website đọc được thư viện</strong>
            {status.readable && status.counts ? (
              <p>
                Đọc được {status.counts.sample} ảnh mẫu và {status.counts.promotion} ảnh trong
                promotion/.
              </p>
            ) : status.readError ? (
              <p>{status.readError}</p>
            ) : (
              <p>Sẽ tự kiểm tra sau khi hai biến ở trên đã có.</p>
            )}
          </Step>
        </ol>
      ) : null}
      {ready ? (
        <Notice kind="success">
          Thư viện đã sẵn sàng. Thả ảnh vào Drive là website cập nhật trong khoảng 5 phút.
        </Notice>
      ) : null}
      <div className="p-actions">
        <ActionButton
          onClick={async () => {
            setError('');
            const response = await api<SetupResult>('/api/admin/drive-storage/website', {});
            setDone(response.result);
            setStatus(response.status);
          }}
        >
          {status?.rootId ? 'Kiểm tra & bổ sung thư mục' : 'Tạo thư mục website'}
        </ActionButton>
      </div>
      <p className="website-library__note">
        Thư mục này ai có đường liên kết cũng xem được. Đừng để ảnh riêng tư hay ảnh của khách ở
        đây; ảnh booking vẫn nằm riêng trong thư mục Melody Studio.
      </p>
    </section>
  );
}
