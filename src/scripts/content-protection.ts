// Client-side protection is a deterrent, not DRM: anything delivered to a browser can be captured.
export {};

const protectedMediaSelector = 'img, [data-protected-media]';
const protectedTextSelector =
  '[data-copy-protected], h1, h2, h3, .brand-wordmark, .eyebrow, .technical-copy';
const status = document.querySelector<HTMLElement>('.content-protection-status');
let statusTimer = 0;

function announce(message: string) {
  if (!status) return;
  window.clearTimeout(statusTimer);
  status.textContent = message;
  status.dataset.visible = 'true';
  statusTimer = window.setTimeout(() => {
    status.dataset.visible = 'false';
  }, 2200);
}

document.querySelectorAll<HTMLImageElement>('img').forEach((image) => {
  image.draggable = false;
  image.setAttribute('decoding', image.getAttribute('decoding') ?? 'async');
});

document.addEventListener('contextmenu', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target?.closest(protectedMediaSelector)) return;
  event.preventDefault();
  announce('Đây là ảnh preview có bản quyền của Melody.');
});

document.addEventListener('dragstart', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target?.closest(protectedMediaSelector)) return;
  event.preventDefault();
});

document.addEventListener('copy', (event) => {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
  const protectedNodes = document.querySelectorAll<HTMLElement>(protectedTextSelector);
  if (![...protectedNodes].some((node) => selection.containsNode(node, true))) return;
  event.preventDefault();
  announce('Tiêu đề và từ khóa thương hiệu được bảo vệ khỏi sao chép.');
});
