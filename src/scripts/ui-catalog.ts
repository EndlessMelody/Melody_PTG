// External entrypoint for /dev/ui/ (keeps script-src 'self', like scripts/portal.ts).
import '@vitejs/plugin-react/preamble';
import { createElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import UiCatalog from '../components/system/UiCatalog';

for (const root of document.querySelectorAll<HTMLElement>('[data-ui-catalog]'))
  hydrateRoot(root, createElement(UiCatalog, { area: root.dataset.uiCatalog || '' }));
