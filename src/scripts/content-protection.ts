import { t } from '../lib/i18n';
import { protectionMessages } from '../lib/content-protection-messages';
// Client-side protection is a deterrent, not DRM: anything delivered to a browser can still be
// captured (screenshots, a phone camera, network tools). The real protection stays server-side:
// watermarks, preview-sized files and `private, no-store` on portal media.
export {};

type Area = 'promotion' | 'portal';

const root = document.documentElement;
const area: Area | null =
  root.dataset.area === 'promotion'
    ? 'promotion'
    : root.dataset.area === 'portal'
      ? 'portal'
      : null;
// The owner's Studio Desk keeps every browser tool: it is a workspace, not a showcase.
const enabled = area !== null && !document.body.classList.contains('studio-admin');

const protectedMediaSelector = 'img, picture, video, canvas, [data-protected-media]';
const protectedTextSelector = '[data-copy-protected], .brand-wordmark';
const editableSelector =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

let statusTimer = 0;

function announce(message: string) {
  const status = document.querySelector<HTMLElement>('.content-protection-status');
  if (!status) return;
  window.clearTimeout(statusTimer);
  status.textContent = t(message);
  status.dataset.visible = 'true';
  statusTimer = window.setTimeout(() => {
    status.dataset.visible = 'false';
  }, 2200);
}

const asElement = (target: EventTarget | null) =>
  target instanceof Element ? target : target instanceof Node ? target.parentElement : null;

const isEditable = (target: EventTarget | null) => !!asElement(target)?.closest(editableSelector);

const isProtectedMedia = (target: EventTarget | null) =>
  !!asElement(target)?.closest(protectedMediaSelector);

const editingNow = (event: Event) => isEditable(event.target) || isEditable(document.activeElement);

function selectionTouchesProtected() {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return false;
  return [
    ...document.querySelectorAll<HTMLElement>(
      `${protectedTextSelector}, ${protectedMediaSelector}`,
    ),
  ].some((node) => selection.containsNode(node, true));
}

function blockClipboard(event: ClipboardEvent) {
  if (editingNow(event)) return;
  if (area === 'portal' && !selectionTouchesProtected()) return;
  event.preventDefault();
  announce(protectionMessages.copy);
}

const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

function blockedShortcut(event: KeyboardEvent) {
  const key = event.key.toLowerCase();
  const primary = isMac ? event.metaKey : event.ctrlKey;
  if (key === 'f12') return true;
  // Developer tools: Ctrl+Shift+I/J/C on Windows/Linux, Cmd+Opt+I/J/C on macOS.
  if (
    ['i', 'j', 'c'].includes(key) &&
    (isMac ? event.metaKey && event.altKey : event.ctrlKey && event.shiftKey)
  )
    return true;
  if (!primary || event.altKey || event.shiftKey) return false;
  if (key === 's' || key === 'p' || key === 'u') return true;
  if (key === 'a' && area === 'promotion' && !editingNow(event)) return true;
  return false;
}

if (enabled) {
  document.addEventListener(
    'contextmenu',
    (event) => {
      if (isEditable(event.target)) return;
      if (area === 'portal' && !isProtectedMedia(event.target)) return;
      event.preventDefault();
      announce(isProtectedMedia(event.target) ? protectionMessages.media : protectionMessages.copy);
    },
    { capture: true },
  );

  document.addEventListener(
    'dragstart',
    (event) => {
      if (isProtectedMedia(event.target)) event.preventDefault();
    },
    { capture: true },
  );

  document.addEventListener(
    'selectstart',
    (event) => {
      if (area === 'promotion' && !isEditable(event.target)) event.preventDefault();
    },
    { capture: true },
  );

  document.addEventListener('copy', blockClipboard, { capture: true });
  document.addEventListener('cut', blockClipboard, { capture: true });

  window.addEventListener(
    'keydown',
    (event) => {
      if (!blockedShortcut(event)) return;
      event.preventDefault();
      event.stopPropagation();
      announce(protectionMessages.shortcut);
    },
    { capture: true },
  );
}
