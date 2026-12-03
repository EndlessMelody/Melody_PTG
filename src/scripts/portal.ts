// External entrypoint preserves script-src 'self' without inline island bootstraps.
import '@vitejs/plugin-react/preamble';
import { createElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
const root = document.querySelector<HTMLElement>('[data-portal-root]');
if (root) {
  const kind = root.dataset.kind;
  if (kind === 'admin-login' || kind === 'client-login') {
    const { default: Login } = await import('../components/portal/Login');
    hydrateRoot(
      root,
      createElement(Login, { admin: kind === 'admin-login', ready: root.dataset.ready === 'true' }),
    );
  } else if (kind === 'companion') {
    const { default: CompanionApp } = await import('../components/portal/CompanionApp');
    hydrateRoot(root, createElement(CompanionApp));
  } else if (kind === 'admin') {
    const { default: AdminApp } = await import('../components/portal/AdminApp');
    hydrateRoot(
      root,
      createElement(AdminApp, {
        view: root.dataset.view,
        bookingId: root.dataset.booking || undefined,
      }),
    );
  } else {
    const { default: ClientApp } = await import('../components/portal/ClientApp');
    hydrateRoot(root, createElement(ClientApp));
  }
}
