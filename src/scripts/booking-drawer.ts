import { t } from '../lib/i18n';
export {};
const drawer = document.querySelector<HTMLDialogElement>('[data-booking-drawer]');
const form = document.querySelector<HTMLFormElement>('[data-booking-brief]');
const origin = document.querySelector<HTMLElement>('[data-inline-booking]');
const slot = drawer?.querySelector<HTMLElement>('[data-booking-slot]');
let opener: HTMLElement | null = null;

if (drawer && form && slot) {
  function context() {
    const summary = drawer!.querySelector<HTMLElement>('[data-booking-context]');
    const mode = form!.querySelector<HTMLSelectElement>('#booking-mode');
    const concept = form!.querySelector<HTMLInputElement>('#booking-concept')?.value.trim();
    if (summary)
      summary.textContent = [
        mode?.value ? mode.selectedOptions[0]?.textContent : t('Cùng tìm gói phù hợp'),
        concept,
      ]
        .filter(Boolean)
        .join(' / ');
  }
  document.addEventListener('click', (event) => {
    if (
      event.defaultPrevented ||
      !(event.target instanceof Element) ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = event.target.closest<HTMLAnchorElement>('a[href]');
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    if (
      url.origin !== location.origin ||
      url.hash !== '#contact' ||
      !['/', '/en/'].includes(url.pathname)
    )
      return;
    event.preventDefault();
    opener = link;
    const parentDialog = link.closest<HTMLDialogElement>('dialog[open]');
    if (parentDialog && parentDialog !== drawer) {
      const close = parentDialog.querySelector<HTMLButtonElement>(
        '[data-lightbox-close], [data-menu-close]',
      );
      if (close) close.click();
      else parentDialog.close();
    }
    if (origin && !drawer!.contains(form!)) {
      origin.style.minHeight = `${origin.offsetHeight}px`;
      origin.querySelector<HTMLElement>('[data-reopen-booking]')!.hidden = false;
      slot!.append(form!);
    }
    const detail: { concept?: string; mode?: string; people?: string } = {};
    if (url.searchParams.has('concept'))
      detail.concept = url.searchParams.get('concept')!.slice(0, 180);
    if (url.searchParams.has('mode')) detail.mode = url.searchParams.get('mode')!;
    if (link.dataset.packageLink || link.dataset.bookingMode) {
      detail.mode = link.dataset.packageLink || link.dataset.bookingMode;
      detail.people = link.dataset.packagePeople || '0';
    }
    document.dispatchEvent(new CustomEvent('melody:booking-context', { detail }));
    context();
    if (!drawer!.open) drawer!.showModal();
    document.body.classList.add('booking-open');
    drawer!.querySelector<HTMLElement>('#drawer-title')?.focus();
  });
  form.addEventListener('input', context);
  form.addEventListener('change', context);
  drawer.querySelector('[data-booking-close]')?.addEventListener('click', () => drawer.close());
  drawer.addEventListener('click', (event) => {
    if (event.target !== drawer) return;
    const r = drawer.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      drawer.close();
  });
  drawer.addEventListener('close', () => {
    document.body.classList.remove('booking-open');
    if (origin) {
      origin.append(form);
      origin.style.minHeight = '';
      origin.querySelector<HTMLElement>('[data-reopen-booking]')!.hidden = true;
    }
    opener?.focus({ preventScroll: true });
  });
}
