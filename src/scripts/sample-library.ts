import { t } from '../lib/i18n';
export {};
const library = document.querySelector<HTMLElement>('[data-sample-library]');
if (library) {
  const panels = [...library.querySelectorAll<HTMLElement>('[data-sample-panel]')];
  const views = [...library.querySelectorAll<HTMLButtonElement>('[data-sample-view]')];
  const modes = [...library.querySelectorAll<HTMLButtonElement>('[data-sample-mode]')];
  const mood = library.querySelector<HTMLSelectElement>('[data-sample-mood]');
  const empty = library.querySelector<HTMLElement>('[data-sample-empty]');
  const count = library.querySelector<HTMLElement>('[data-sample-count]');
  let view =
    library.dataset.photoFirst === 'true'
      ? 'photos'
      : panels[0]?.querySelector('[data-sample-item]')
        ? 'projects'
        : 'photos';
  let mode = '';
  const items = panels.flatMap((panel) =>
    [...panel.querySelectorAll<HTMLElement>('[data-sample-item]')].map((el) => ({
      el,
      panel,
      modes: JSON.parse(el.dataset.sampleModes || '[]') as string[],
      moods: JSON.parse(el.dataset.sampleMoods || '[]') as string[],
    })),
  );
  function update() {
    let visible = 0;
    panels.forEach((panel) => (panel.hidden = panel.dataset.samplePanel !== view));
    for (const item of items) {
      item.el.hidden =
        (!!mode && !item.modes.includes(mode)) ||
        (!!mood?.value && !item.moods.includes(mood.value));
      if (!item.el.hidden && item.panel.dataset.samplePanel === view) visible++;
    }
    views.forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.sampleView === view)),
    );
    modes.forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.sampleMode === mode)),
    );
    if (count)
      count.textContent = `${visible} ${view === 'projects' ? t('bộ ảnh') : t('khung hình')}`;
    if (empty) empty.hidden = visible > 0;
  }
  views.forEach((button) =>
    button.addEventListener('click', () => {
      view = button.dataset.sampleView!;
      update();
    }),
  );
  modes.forEach((button) =>
    button.addEventListener('click', () => {
      mode = button.dataset.sampleMode!;
      update();
    }),
  );
  mood?.addEventListener('change', update);
  library.querySelector('[data-sample-reset]')?.addEventListener('click', () => {
    mode = '';
    if (mood) mood.value = '';
    update();
  });
  library.querySelector('[data-sample-controls]')?.removeAttribute('hidden');
  const imageUnavailable = (img: HTMLImageElement) => {
    const card = img.closest<HTMLButtonElement>('.sample-photo');
    if (!card || card.dataset.imageUnavailable) return;
    card.dataset.imageUnavailable = '';
    card.disabled = true;
    img.style.visibility = 'hidden';
    const label = document.createElement('span');
    label.className = 'sample-photo-unavailable';
    label.textContent =
      document.documentElement.lang === 'en'
        ? 'Photo temporarily unavailable'
        : 'Ảnh tạm thời chưa tải được';
    card.append(label);
  };
  library.addEventListener(
    'error',
    (event) => {
      if (event.target instanceof HTMLImageElement) imageUnavailable(event.target);
    },
    true,
  );
  // Frames without a stored size take their proportions from the file once it loads, so the
  // archive rows never crop a photograph.
  const takeRatio = (img: HTMLImageElement) => {
    const card = img.closest<HTMLElement>('.sample-photo');
    if (card && !card.dataset.ratio && img.naturalWidth && img.naturalHeight) {
      card.style.setProperty('--ratio', String(img.naturalWidth / img.naturalHeight));
      card.dataset.ratio = 'measured';
    }
  };
  library.addEventListener(
    'load',
    (event) => {
      if (event.target instanceof HTMLImageElement) takeRatio(event.target);
    },
    true,
  );
  library.querySelectorAll<HTMLImageElement>('.sample-photo img').forEach((img) => {
    if (img.complete && !img.naturalWidth) imageUnavailable(img);
    else if (img.complete) takeRatio(img);
  });
  update();
}
