import { t } from '../lib/i18n';
export {};
import { addMoodboard, getMoodboard } from '../lib/portal/moodboard';
import { publicHref } from '../lib/i18n';

type Selection = { cards: HTMLElement[]; position: number };

const dialog = document.querySelector<HTMLDialogElement>('.photo-lightbox');
const image = dialog?.querySelector<HTMLImageElement>('.lightbox-stage img');
const stage = dialog?.querySelector<HTMLElement>('.lightbox-stage');
const caption = dialog?.querySelector<HTMLElement>('.lightbox-bottom > p');
const pagination = dialog?.querySelector<HTMLElement>('.lightbox-pagination span');
const previous = dialog?.querySelector<HTMLButtonElement>('[data-lightbox-previous]');
const next = dialog?.querySelector<HTMLButtonElement>('[data-lightbox-next]');
const zoom = dialog?.querySelector<HTMLButtonElement>('[data-lightbox-zoom]');
const closeButton = dialog?.querySelector<HTMLButtonElement>('[data-lightbox-close]');
const filmstrip = dialog?.querySelector<HTMLElement>('[data-lightbox-filmstrip]');
const saveButton = dialog?.querySelector<HTMLButtonElement>('[data-lightbox-moodboard]');
let selection: Selection | null = null;
let opener: HTMLElement | null = null;
let previousOverflow = '';

function setZoomed(zoomed: boolean) {
  if (!stage || !zoom) return;
  stage.dataset.zoomed = String(zoomed);
  zoom.setAttribute('aria-pressed', String(zoomed));
  zoom.textContent = zoomed ? t('Thu nhỏ') : t('Phóng to');
}

function render() {
  if (!selection || !image || !caption || !pagination || !previous || !next) return;
  const card = selection.cards[selection.position];
  const source = card?.querySelector<HTMLImageElement>('img');
  if (!card || !source) return;
  // CMS photos carry a srcset, so currentSrc may be a small copy: open the full-size file.
  const full = source.getAttribute('src');
  image.src = card.dataset.moodboardUrl?.startsWith('/api/public/drive/')
    ? card.dataset.moodboardUrl
    : full?.startsWith('/api/public/')
      ? full
      : source.currentSrc || source.src;
  image.alt = source.alt;
  caption.textContent = card.dataset.galleryCaption ?? '';
  pagination.textContent = `${selection.position + 1} / ${selection.cards.length}`;
  previous.disabled = selection.cards.length < 2;
  next.disabled = selection.cards.length < 2;
  filmstrip?.querySelectorAll<HTMLButtonElement>('button').forEach((button, index) => {
    if (index === selection!.position) {
      button.setAttribute('aria-current', 'true');
      button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else button.removeAttribute('aria-current');
  });
  const info = dialog?.querySelector<HTMLElement>('[data-lightbox-info-text]');
  if (info)
    info.textContent = [source.alt, card.dataset.galleryCaption, card.dataset.galleryGear]
      .filter(Boolean)
      .join('\n');
  const projectLink = dialog?.querySelector<HTMLAnchorElement>('[data-lightbox-project]');
  if (projectLink) {
    projectLink.hidden = !card.dataset.galleryProject;
    if (card.dataset.galleryProject) projectLink.href = publicHref(card.dataset.galleryProject);
  }
  const inquiry = dialog?.querySelector<HTMLAnchorElement>('[data-lightbox-inquiry]');
  if (inquiry) {
    const url = new URL(publicHref('/#contact'), location.origin);
    url.searchParams.set('concept', card.dataset.moodboardTitle || '');
    if (card.dataset.inquiryMode) url.searchParams.set('mode', card.dataset.inquiryMode);
    inquiry.href = url.href;
  }
  updateSaved();
}

function updateSaved() {
  if (!saveButton) return;
  const key = selection?.cards[selection.position]?.dataset.moodboardKey;
  const saved = getMoodboard().items.some((p) => p.key === key);
  saveButton.setAttribute('aria-pressed', String(saved));
  saveButton.textContent = saved ? t('Đã lưu vào ý tưởng ✓') : t('Lưu vào ý tưởng');
}

function buildFilmstrip() {
  if (!filmstrip || !selection) return;
  filmstrip.replaceChildren();
  selection.cards.forEach((card, index) => {
    const source = card.querySelector<HTMLImageElement>('img');
    if (!source) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `Khung hình ${index + 1}: ${source.alt}`);
    const thumbnail = document.createElement('img');
    thumbnail.src = source.currentSrc || source.src;
    thumbnail.alt = '';
    thumbnail.loading = 'lazy';
    thumbnail.width = 56;
    thumbnail.height = 68;
    button.append(thumbnail);
    button.addEventListener('click', () => {
      if (!selection) return;
      selection.position = index;
      setZoomed(false);
      render();
    });
    filmstrip.append(button);
  });
  filmstrip.hidden = selection.cards.length < 2;
}

function move(delta: number) {
  if (!selection) return;
  setZoomed(false);
  selection.position =
    (selection.position + delta + selection.cards.length) % selection.cards.length;
  render();
}

function close() {
  if (!dialog?.open) return;
  dialog.close();
  document.body.style.overflow = previousOverflow;
  selection = null;
  opener?.focus({ preventScroll: true });
}

if (dialog) {
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const card = event.target.closest<HTMLElement>('[data-gallery-index]');
    if (!card) return;
    const cards = [...document.querySelectorAll<HTMLElement>('[data-gallery-index]')].filter(
      (item) => !item.hidden && !item.closest('[hidden]'),
    );
    const position = cards.indexOf(card);
    if (position < 0) return;
    opener = card;
    selection = { cards, position };
    previousOverflow = document.body.style.overflow;
    setZoomed(false);
    dialog.showModal();
    buildFilmstrip();
    render();
    document.body.style.overflow = 'hidden';
  });

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      move(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      move(-1);
    }
  });
  previous?.addEventListener('click', () => move(-1));
  next?.addEventListener('click', () => move(1));
  zoom?.addEventListener('click', () => setZoomed(stage?.dataset.zoomed !== 'true'));
  closeButton?.addEventListener('click', close);
  window.addEventListener('melody:moodboard-update', updateSaved);
  let start: { x: number; y: number } | null = null;
  stage?.addEventListener(
    'touchstart',
    (event) => {
      start =
        event.touches.length === 1 && stage.dataset.zoomed !== 'true'
          ? { x: event.touches[0]!.clientX, y: event.touches[0]!.clientY }
          : null;
    },
    { passive: true },
  );
  stage?.addEventListener(
    'touchend',
    (event) => {
      if (!start || event.touches.length) {
        start = null;
        return;
      }
      const touch = event.changedTouches[0];
      if (touch) {
        const dx = touch.clientX - start.x,
          dy = touch.clientY - start.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.25) move(dx < 0 ? 1 : -1);
      }
      start = null;
    },
    { passive: true },
  );
  stage?.addEventListener(
    'touchcancel',
    () => {
      start = null;
    },
    { passive: true },
  );
  dialog.querySelector('[data-lightbox-moodboard]')?.addEventListener('click', () => {
    const card = selection?.cards[selection.position];
    if (!card?.dataset.moodboardKey) return;
    const img = card.querySelector('img')!;
    const status = addMoodboard({
      key: card.dataset.moodboardKey,
      url: card.dataset.moodboardUrl!,
      title: card.dataset.moodboardTitle!,
      alt: img.alt,
    });
    const label = dialog.querySelector('[data-lightbox-moodboard-status]');
    if (label) label.textContent = status;
  });
}
