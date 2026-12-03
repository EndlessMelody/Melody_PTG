import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { api, ApiError, Field, Notice, value } from './ui';
import StudioIcon from './StudioIcon';
import EmailLogin from './EmailLogin';

export default function Login({ admin, ready }: { admin: boolean; ready: boolean }) {
  const [interactive, setInteractive] = useState(false);
  const [emailMode, setEmailMode] = useState(false),
    [emailEnabled, setEmailEnabled] = useState(false);
  useEffect(() => {
    if (!admin)
      api<{ enabled: boolean }>('/api/client/email-status')
        .then((d) => setEmailEnabled(d.enabled))
        .catch(() => {});
  }, [admin]);
  const [showSecret, setShowSecret] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [verified, setVerified] = useState(false);
  const [invalid, setInvalid] = useState<'identity' | 'secret' | null>(null);
  const identityInput = useRef<HTMLInputElement>(null);
  const secretInput = useRef<HTMLInputElement>(null);
  const supportDialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const errorBox = useRef<HTMLDivElement>(null);
  const secretId = admin ? 'admin-password' : 'client-access';
  const feedbackId = `${secretId}-hint`;
  useEffect(() => {
    setInteractive(true);
    const updateConnection = () => setOffline(!navigator.onLine);
    updateConnection();
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    return () => {
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
    };
  }, []);
  useEffect(() => {
    if (!error) return;
    if (invalid === 'identity') identityInput.current?.focus();
    else if (invalid === 'secret') secretInput.current?.focus();
    else errorBox.current?.focus();
  }, [error, invalid]);
  async function login(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !ready || !interactive || offline) return;
    const form = new FormData(event.currentTarget);
    const identity = value(form, admin ? 'email' : 'code');
    // Preserve the exact admin password; only booking codes are normalized.
    const secret = admin ? String(form.get('password') || '') : value(form, 'access');
    if (!identity || (admin && identityInput.current?.validity.typeMismatch)) {
      setInvalid('identity');
      setError(
        admin
          ? 'Nhập email quản trị hợp lệ để tiếp tục.'
          : 'Nhập mã booking Melody đã gửi cho bạn.',
      );
      identityInput.current?.focus();
      return;
    }
    if (!secret) {
      setInvalid('secret');
      setError(admin ? 'Nhập mật khẩu để tiếp tục.' : 'Nhập mã truy cập đi kèm mã booking.');
      secretInput.current?.focus();
      return;
    }
    submitting.current = true;
    setInvalid(null);
    setBusy(true);
    setError('');
    try {
      await api(
        `/api/${admin ? 'admin' : 'client'}/login`,
        admin
          ? { email: identity, password: secret }
          : { code: identity.toUpperCase(), access: secret },
      );
      setVerified(true);
      window.location.assign(admin ? '/admin/' : '/client/');
    } catch (error) {
      setError(
        error instanceof TypeError
          ? 'Chưa kết nối được. Kiểm tra mạng rồi thử lại nhé.'
          : error instanceof ApiError && error.status === 401
            ? admin
              ? 'Email hoặc mật khẩu chưa đúng. Anh kiểm tra lại nhé.'
              : 'Mã booking hoặc mã truy cập chưa đúng. Bạn kiểm tra lại nhé.'
            : error instanceof Error
              ? error.message
              : 'Chưa thể đăng nhập. Vui lòng thử lại.',
      );
      setBusy(false);
      submitting.current = false;
    }
  }
  return (
    <div className={`p-login p-login--refined ${admin ? 'p-login--admin' : 'p-login--client'}`}>
      <div className="p-login-ambient" aria-hidden="true">
        <span />
        <span />
      </div>
      <div className="p-login-frame">
        <section className="p-login-story" aria-labelledby="login-story-title">
          <a className="p-login-brand" href="/" aria-label="Melody Visual Work — Trang chủ">
            <img
              src="/brand/melody-logo.png"
              alt="Melody Visual Work"
              width="2172"
              height="724"
              fetchPriority="high"
            />
            <span>{admin ? 'STUDIO DESK' : 'YOUR SESSION'}</span>
          </a>
          <div className="p-login-story-copy">
            <p className="p-login-overline">
              <span />
              {admin ? 'KHÔNG GIAN CỦA MELODY' : 'MỖI BUỔI CHỤP, MỘT CÂU CHUYỆN'}
            </p>
            <h1 id="login-story-title">
              {admin ? (
                <>
                  Một nơi cho
                  <br /> mọi câu chuyện.
                </>
              ) : (
                <>
                  Buổi chụp của bạn,
                  <br /> trọn vẹn từng bước.
                </>
              )}
            </h1>
            <p>
              {admin
                ? 'Một nhịp làm việc liền mạch, từ lời hẹn đầu tiên đến bộ ảnh hoàn thiện.'
                : 'Từ những điều cần chuẩn bị đến khung hình bạn yêu thích. Melody đồng hành cùng bạn ở từng bước.'}
            </p>
          </div>
          <div className="p-login-visual" aria-hidden="true">
            <span className="p-login-orbit" />
            <span className="p-login-orbit" />
            <span className="p-login-orbit" />
            <div className="p-login-aperture">
              <svg viewBox="0 0 80 80" fill="none">
                <path d="M40 7 69 24v33L40 74 11 57V24Z" />
                <path d="M40 7 54 32 69 57M69 24H40L11 24M69 57 54 32 40 57 11 57M40 74 26 49 40 24M11 24 26 49H54" />
              </svg>
            </div>
            <span className="p-login-visual-caption">LIGHT. CHARACTER. FEELING.</span>
          </div>
          <div className="p-login-journey" aria-hidden="true">
            {(admin
              ? ['Lịch chụp', 'Khách hàng', 'Bàn giao']
              : ['Chuẩn bị', 'Chọn ảnh', 'Nhận ảnh']
            ).map((label, index) => (
              <span key={label}>
                <i>0{index + 1}</i>
                {label}
              </span>
            ))}
          </div>
          <a className="p-login-back" href="/">
            <StudioIcon name="back" size={16} />
            Về trang chủ
          </a>
        </section>
        <section className="p-login-card" aria-labelledby="login-title">
          <div className="p-login-card-heading">
            <span className="p-login-access-icon">
              <StudioIcon name={admin ? 'workspace' : 'lock'} size={22} />
            </span>
            <nav className="p-login-role-switch" aria-label="Khu vực đăng nhập">
              <a href="/client/login/" aria-current={!admin ? 'page' : undefined}>
                Khách hàng
              </a>
              <a href="/admin/login/" aria-current={admin ? 'page' : undefined}>
                Studio Desk
              </a>
            </nav>
          </div>
          <h2 id="login-title">{admin ? 'Chào Melody.' : 'Câu chuyện đang chờ bạn.'}</h2>
          <p className="p-login-intro">
            {admin
              ? 'Đăng nhập để tiếp tục công việc hôm nay.'
              : 'Mở booking bằng thông tin Melody đã gửi riêng cho bạn.'}
          </p>
          {!ready ? (
            <Notice>
              {admin ? (
                'Bàn làm việc đang được chuẩn bị. Vui lòng thử lại sau.'
              ) : (
                <>
                  Portal đang được chuẩn bị. <a href="/#contact">Liên hệ Melody</a> để được hỗ trợ.
                </>
              )}
            </Notice>
          ) : null}
          {!admin && emailEnabled ? (
            <div className="p-filter" role="group" aria-label="Cách đăng nhập">
              <button type="button" aria-pressed={!emailMode} onClick={() => setEmailMode(false)}>
                Mã booking
              </button>
              <button type="button" aria-pressed={emailMode} onClick={() => setEmailMode(true)}>
                Email của tôi
              </button>
            </div>
          ) : null}
          {!admin && emailMode ? (
            <EmailLogin ready={ready} />
          ) : (
            <form
              method="post"
              noValidate
              onSubmit={login}
              aria-busy={busy}
              onInput={() => {
                if (error) setError('');
                if (invalid) setInvalid(null);
              }}
            >
              <fieldset disabled={busy || !interactive}>
                <div className="p-login-identity">
                  {admin ? (
                    <Field label="Email quản trị">
                      <input
                        name="email"
                        disabled={!ready}
                        ref={identityInput}
                        type="email"
                        autoComplete="username"
                        placeholder="you@example.com"
                        required
                        maxLength={254}
                        spellCheck={false}
                        autoCapitalize="none"
                        enterKeyHint="next"
                        aria-invalid={invalid === 'identity' || undefined}
                        aria-describedby={invalid === 'identity' ? feedbackId : undefined}
                        onBlur={(event) => {
                          event.currentTarget.value = event.currentTarget.value.trim();
                        }}
                      />
                    </Field>
                  ) : (
                    <Field label="Mã booking">
                      <input
                        name="code"
                        disabled={!ready}
                        ref={identityInput}
                        autoComplete="username"
                        placeholder="MEL-XXXXXXXXXX"
                        required
                        maxLength={40}
                        autoCapitalize="characters"
                        spellCheck={false}
                        enterKeyHint="next"
                        aria-invalid={invalid === 'identity' || undefined}
                        aria-describedby={invalid === 'identity' ? feedbackId : undefined}
                        onBlur={(event) => {
                          event.currentTarget.value = event.currentTarget.value
                            .trim()
                            .toUpperCase();
                        }}
                      />
                    </Field>
                  )}
                  <StudioIcon name={admin ? 'mail' : 'bookings'} size={18} />
                </div>
                <div className="p-login-secret">
                  <div className="p-login-secret-label">
                    <label htmlFor={secretId}>{admin ? 'Mật khẩu' : 'Mã truy cập'}</label>
                    {!admin ? (
                      <button
                        type="button"
                        className="p-login-find-code"
                        onClick={() => supportDialog.current?.showModal()}
                      >
                        Tìm mã ở đâu?
                      </button>
                    ) : null}
                  </div>
                  <div className="p-login-secret-control">
                    <StudioIcon name={admin ? 'lock' : 'key'} size={18} />
                    <input
                      id={secretId}
                      disabled={!ready}
                      ref={secretInput}
                      name={admin ? 'password' : 'access'}
                      type={showSecret ? 'text' : 'password'}
                      autoComplete="current-password"
                      autoCapitalize="none"
                      spellCheck={false}
                      required
                      placeholder={admin ? 'Nhập mật khẩu của anh' : 'Nhập mã truy cập riêng'}
                      enterKeyHint="go"
                      maxLength={admin ? 200 : 100}
                      aria-describedby={feedbackId}
                      aria-invalid={invalid === 'secret' || undefined}
                      onKeyDown={(event) => setCapsLock(event.getModifierState('CapsLock'))}
                      onKeyUp={(event) => setCapsLock(event.getModifierState('CapsLock'))}
                      onBlur={() => setCapsLock(false)}
                    />
                    <button
                      type="button"
                      className="p-login-visibility"
                      disabled={!ready}
                      aria-label={`${showSecret ? 'Ẩn' : 'Hiện'} ${admin ? 'mật khẩu' : 'mã truy cập'}`}
                      aria-pressed={showSecret}
                      aria-controls={secretId}
                      onClick={() => setShowSecret((current) => !current)}
                    >
                      <StudioIcon name={showSecret ? 'eye-off' : 'eye'} size={19} />
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={!ready || offline}
                  className="p-button p-button--wide p-login-submit"
                >
                  <span>
                    {verified
                      ? 'Đã xác thực'
                      : busy
                        ? 'Đang xác thực…'
                        : admin
                          ? 'Vào bàn làm việc'
                          : 'Mở booking của tôi'}
                  </span>
                  {verified ? (
                    <StudioIcon name="check" size={18} />
                  ) : busy ? (
                    <i className="p-login-spinner" aria-hidden="true" />
                  ) : (
                    <StudioIcon name="arrow" size={18} />
                  )}
                </button>
              </fieldset>
              <div
                ref={errorBox}
                id={feedbackId}
                tabIndex={-1}
                className={`p-login-feedback${error && !offline ? ' p-login-error' : ''}${offline || capsLock ? ' p-login-feedback--warning' : ''}`}
                role={error && !offline ? 'alert' : 'status'}
                aria-atomic="true"
              >
                <StudioIcon
                  name={error || offline || capsLock ? 'alert' : verified ? 'check' : 'lock'}
                  size={14}
                />
                <span>
                  {offline
                    ? 'Bạn đang ngoại tuyến. Kết nối mạng để tiếp tục.'
                    : error ||
                      (verified
                        ? 'Đang mở không gian của bạn…'
                        : busy
                          ? 'Đang kiểm tra thông tin. Vui lòng chờ một chút.'
                          : capsLock
                            ? 'Caps Lock đang bật. Kiểm tra chữ hoa / thường.'
                            : admin
                              ? 'Chỉ dành cho tài khoản được cấp quyền quản trị.'
                              : 'Mã truy cập phân biệt chữ hoa và chữ thường.')}
                </span>
              </div>
            </form>
          )}
          <div className="p-login-help">
            <StudioIcon name="lock" size={15} />
            <p>
              {admin ? (
                'Không gian làm việc riêng của Melody.'
              ) : emailMode ? (
                <>
                  Cần hỗ trợ đăng nhập? <a href="/#contact">Liên hệ Melody</a> để được hỗ trợ.
                </>
              ) : (
                <>
                  Chưa có hoặc quên mã? <a href="/#contact">Liên hệ Melody</a> để được hỗ trợ.
                </>
              )}
            </p>
          </div>
          <div className="p-login-card-footer">
            {admin ? <span>MELODY VISUAL WORK</span> : <a href="/admin/login/">Studio Desk</a>}
            <a href={admin ? '/client/login/' : '/guide/'}>
              {admin ? 'Dành cho khách hàng' : 'Hướng dẫn buổi chụp'}
              <StudioIcon name="external" size={13} />
            </a>
          </div>
        </section>
      </div>
      <footer className="p-login-footer">
        <span>Chăm chút từng khung hình, cùng bạn.</span>
        <a href="/">Về trang chủ ↗</a>
      </footer>
      {!admin ? (
        <dialog
          ref={supportDialog}
          className="p-login-guide"
          aria-labelledby="login-guide-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
        >
          <div className="p-login-guide-content">
            <form method="dialog">
              <button className="p-login-guide-close" aria-label="Đóng hướng dẫn">
                <StudioIcon name="close" size={20} />
              </button>
            </form>
            <span className="p-login-access-icon">
              <StudioIcon name="key" size={22} />
            </span>
            <h2 id="login-guide-title">Mở buổi chụp của bạn</h2>
            <p>Melody gửi riêng hai mã trong cuộc trò chuyện xác nhận booking.</p>
            <ol>
              <li>
                <strong>Tìm tin nhắn xác nhận</strong>
                <span>Mở kênh bạn đã trao đổi với Melody và tìm tin có mã bắt đầu bằng MEL-.</span>
              </li>
              <li>
                <strong>Nhập hai mã tương ứng</strong>
                <span>
                  Mã booking vào ô đầu, mã truy cập vào ô sau. Mã truy cập phân biệt chữ hoa và chữ
                  thường.
                </span>
              </li>
              <li>
                <strong>Chưa thấy hoặc quên mã?</strong>
                <span>Nhắn lại Melody trên kênh cũ để được hỗ trợ cấp lại.</span>
              </li>
            </ol>
            <a className="p-login-guide-contact" href="/#contact">
              Liên hệ Melody <StudioIcon name="arrow" size={18} />
            </a>
          </div>
        </dialog>
      ) : null}
    </div>
  );
}
