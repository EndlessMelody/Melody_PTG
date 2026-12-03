export {};
const header = document.querySelector<HTMLElement>('.site-header');
const island = document.querySelector<HTMLElement>('[data-navigation-island]');
const toggles = [
  ...document.querySelectorAll<HTMLButtonElement>('.navigation-content .menu-toggle'),
];
let menuOpener: HTMLButtonElement | null = null;
const menu = document.querySelector<HTMLDialogElement>('#mobile-menu');
const close = menu?.querySelector<HTMLButtonElement>('[data-menu-close]');
function setMenu(open: boolean, restoreFocus = false) {
  if (!header || !menu) return;
  for (const surface of [header, island]) if (surface) surface.dataset.open = String(open);
  toggles.forEach((toggle) => toggle.setAttribute('aria-expanded', String(open)));
  document.body.classList.toggle('menu-open', open);
  if (open && !menu.open) {
    menu.showModal();
    close?.focus();
  } else if (!open && menu.open) {
    menu.close();
    if (restoreFocus)
      (menuOpener?.getClientRects().length
        ? menuOpener
        : toggles.find((toggle) => toggle.getClientRects().length)
      )?.focus();
  }
}
toggles.forEach((toggle) =>
  toggle.addEventListener('click', () => {
    menuOpener = toggle;
    setMenu(!menu?.open);
  }),
);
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
    if (link.pathname !== location.pathname || !link.hash) return;
    const target = document.getElementById(link.hash.slice(1));
    target?.setAttribute('tabindex', '-1');
    target?.focus({ preventScroll: true });
  }),
);
window.matchMedia('(min-width: 1024px)').addEventListener('change', (event) => {
  if (event.matches) setMenu(false);
});

// The original wide pill floats after the rectangular header leaves the viewport.
// They share content but remain separate elements with stable shapes.
function syncIsland() {
  if (!header || !island) return;
  const headerVisible = header.getBoundingClientRect().bottom > 0;
  if (headerVisible && island.contains(document.activeElement)) {
    const selector = 'a[href], button';
    const index = [...island.querySelectorAll(selector)].indexOf(document.activeElement!);
    header.querySelectorAll<HTMLElement>(selector)[index]?.focus({ preventScroll: true });
  }
  island.hidden = headerVisible;
}
if (header && island) new IntersectionObserver(syncIsland).observe(header);
island?.addEventListener('focusout', () => queueMicrotask(syncIsland));
