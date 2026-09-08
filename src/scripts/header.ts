export {};

const header = document.querySelector<HTMLElement>('.site-header');
const toggle = header?.querySelector<HTMLButtonElement>('.menu-toggle');
const menu = header?.querySelector<HTMLElement>('.mobile-menu');
const menuLinks = menu?.querySelectorAll<HTMLAnchorElement>('a');

function setMenu(open: boolean, restoreFocus = false) {
  if (!header || !toggle || !menu || !menuLinks) return;
  header.dataset.open = String(open);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Đóng menu' : 'Mở menu');
  menu.setAttribute('aria-hidden', String(!open));
  menu.toggleAttribute('inert', !open);
  menuLinks.forEach((link) => (link.tabIndex = open ? 0 : -1));
  document.body.classList.toggle('menu-open', open);
  if (open) menuLinks[0]?.focus();
  else if (restoreFocus) toggle.focus();
}

toggle?.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
menuLinks?.forEach((link) => link.addEventListener('click', () => setMenu(false)));
header?.querySelector('.brand-lockup')?.addEventListener('click', () => setMenu(false));

document.addEventListener('keydown', (event) => {
  if (!header || !toggle || !menuLinks || header.dataset.open !== 'true') return;
  if (event.key === 'Escape') {
    event.preventDefault();
    setMenu(false, true);
    return;
  }
  if (event.key !== 'Tab') return;
  const first = menuLinks[0];
  const last = menuLinks[menuLinks.length - 1];
  if (
    (event.shiftKey && document.activeElement === first) ||
    (!event.shiftKey && document.activeElement === last)
  ) {
    event.preventDefault();
    toggle.focus();
  }
});

window.matchMedia('(min-width: 960px)').addEventListener('change', (event) => {
  if (event.matches) setMenu(false);
});
