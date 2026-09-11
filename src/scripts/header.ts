export {};
const header = document.querySelector<HTMLElement>('.site-header');
const toggle = header?.querySelector<HTMLButtonElement>('.menu-toggle');
const menu = document.querySelector<HTMLDialogElement>('#mobile-menu');
const close = menu?.querySelector<HTMLButtonElement>('[data-menu-close]');
function setMenu(open: boolean, restoreFocus = false) {
  if (!header || !toggle || !menu) return;
  header.dataset.open = String(open);
  toggle.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('menu-open', open);
  if (open && !menu.open) {
    menu.showModal();
    close?.focus();
  } else if (!open && menu.open) {
    menu.close();
    if (restoreFocus) toggle.focus();
  }
}
toggle?.addEventListener('click', () => setMenu(!menu?.open));
close?.addEventListener('click', () => setMenu(false, true));
menu?.addEventListener('cancel', (event) => {
  event.preventDefault();
  setMenu(false, true);
});
menu?.addEventListener('keydown', (event) => {
  if (event.key !== 'Tab') return;
  const items = [
    ...menu.querySelectorAll<HTMLElement>('button:not(:disabled):not([hidden]), a[href]'),
  ];
  const first = items[0];
  const last = items.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
});
menu?.addEventListener('click', (event) => {
  if (event.target !== menu) return;
  const bounds = menu.getBoundingClientRect();
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  )
    setMenu(false, true);
});
menu?.querySelectorAll<HTMLAnchorElement>('nav a').forEach((link) =>
  link.addEventListener('click', () => {
    setMenu(false);
    const target = document.getElementById(link.hash.slice(1));
    target?.setAttribute('tabindex', '-1');
    target?.focus({ preventScroll: true });
  }),
);
window.matchMedia('(min-width: 1100px)').addEventListener('change', (event) => {
  if (event.matches) setMenu(false);
});
