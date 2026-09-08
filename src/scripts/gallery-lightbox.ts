export {};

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
let selection: Selection | null = null;
let opener: HTMLElement | null = null;
let previousOverflow = '';

function setZoomed(zoomed: boolean) {
  if (!stage || !zoom) return;
  stage.dataset.zoomed = String(zoomed);
  zoom.setAttribute('aria-pressed', String(zoomed));
  zoom.textContent = zoomed ? 'Thu nhỏ' : 'Phóng to';
}

function render() {
  if (!selection || !image || !caption || !pagination || !previous || !next) return;
  const card = selection.cards[selection.position];
  const source = card?.querySelector<HTMLImageElement>('img');
  if (!card || !source) return;
  image.src = source.currentSrc || source.src;
  image.alt = source.alt;
  caption.textContent = card.dataset.galleryCaption ?? '';
  pagination.textContent = `${selection.position + 1} / ${selection.cards.length}`;
  previous.disabled = selection.cards.length < 2;
  next.disabled = selection.cards.length < 2;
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
      (item) => !item.hidden,
    );
    const position = cards.indexOf(card);
    if (position < 0) return;
    opener = card;
    selection = { cards, position };
    previousOverflow = document.body.style.overflow;
    setZoomed(false);
    render();
    dialog.showModal();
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
}
