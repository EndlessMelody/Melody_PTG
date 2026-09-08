export {};

const toolbar = document.querySelector<HTMLElement>('.gallery-toolbar');
const grid = document.querySelector<HTMLElement>('.gallery-grid');

if (toolbar && grid) {
  toolbar.hidden = false;
  const buttons = toolbar.querySelectorAll<HTMLButtonElement>('[data-filter]');
  const cards = grid.querySelectorAll<HTMLElement>('[data-category]');
  toolbar.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-filter]');
    if (!button) return;
    buttons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    let count = 0;
    cards.forEach((card) => {
      card.hidden =
        button.dataset.filter !== 'all' && card.dataset.category !== button.dataset.filter;
      if (!card.hidden) count++;
      card.classList.remove('is-featured');
    });
    [...cards].find((card) => !card.hidden)?.classList.add('is-featured');
    const label = toolbar.querySelector('.gallery-count');
    if (label) label.textContent = `${count} khung hình`;
    grid.scrollLeft = 0;
  });
}
