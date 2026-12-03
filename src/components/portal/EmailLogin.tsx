import { useEffect, useRef, useState } from 'react';
import { api, ActionButton, Field, Form, Notice, value } from './ui';
export default function EmailLogin({ ready = true }: { ready?: boolean }) {
  const [email, setEmail] = useState(''),
    [sent, setSent] = useState(false),
    [cooldown, setCooldown] = useState(0);
  const code = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown((v) => v - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  useEffect(() => {
    if (sent) code.current?.focus();
  }, [sent]);
  return (
    <div className="p-stack p-email-login">
      {!sent ? (
        <Form
          label="Gửi mã đăng nhập email"
          onSave={async (f) => {
            const address = value(f, 'email').toLowerCase();
            await api('/api/client/account/request', { email: address });
            setEmail(address);
            setSent(true);
            setCooldown(60);
          }}
        >
          <Field label="Email của bạn">
            <input
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              maxLength={254}
              required
              disabled={!ready}
            />
          </Field>
        </Form>
      ) : (
        <>
          <Notice>Đã yêu cầu gửi mã tới {email}. Kiểm tra cả thư mục spam.</Notice>
          <Form
            label="Xác minh mã email"
            onSave={async (f) => {
              await api('/api/client/account/verify', { email, code: value(f, 'code') });
              window.location.assign('/client/?view=account');
            }}
          >
            <Field label="Mã xác minh email">
              <input
                ref={code}
                name="code"
                inputMode="numeric"
                pattern="[0-9]{6,10}"
                autoComplete="one-time-code"
                maxLength={10}
                required
              />
            </Field>
          </Form>
          <div className="p-actions">
            <ActionButton
              disabled={cooldown > 0}
              onClick={async () => {
                await api('/api/client/account/request', { email });
                setCooldown(60);
              }}
            >
              {cooldown ? `Gửi lại sau ${cooldown}s` : 'Gửi lại mã email'}
            </ActionButton>
            <button
              type="button"
              className="p-button p-button--quiet"
              onClick={() => setSent(false)}
            >
              Dùng email khác
            </button>
          </div>
        </>
      )}
    </div>
  );
}
