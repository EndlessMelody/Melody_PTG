import { t } from '../lib/i18n';
import '@vitejs/plugin-react/preamble';
import { addMoodboard, getMoodboard } from '../lib/portal/moodboard';

function updateSavedButtons() {
  const keys = new Set(getMoodboard().items.map((p) => p.key));
  document.querySelectorAll<HTMLButtonElement>('[data-moodboard-pick]').forEach((button) => {
    const saved = keys.has(button.dataset.key!);
    button.setAttribute('aria-pressed', String(saved));
    button.textContent = saved ? t('Đã lưu vào ý tưởng ✓') : t('Lưu vào ý tưởng');
  });
}
window.addEventListener('melody:moodboard-update', updateSavedButtons);
window.addEventListener('pageshow', updateSavedButtons);
updateSavedButtons();
document.addEventListener('click', (e) => {
  const button = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-moodboard-pick]');
  if (!button) return;
  const status = addMoodboard({
    key: button.dataset.key!,
    url: button.dataset.url!,
    title: button.dataset.title!,
    alt: button.dataset.alt!,
  });
  let hint = button.nextElementSibling as HTMLElement | null;
  if (!hint?.matches('[data-moodboard-status]')) {
    hint = document.createElement('p');
    hint.dataset.moodboardStatus = '';
    hint.setAttribute('role', 'status');
    button.after(hint);
  }
  hint.textContent = status;
});
document.querySelectorAll<HTMLElement>('[data-work-views]').forEach((root) => {
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-work-view]');
  root.querySelector<HTMLElement>('[data-work-controls]')?.removeAttribute('hidden');
  if (buttons.length)
    root
      .querySelectorAll<HTMLElement>('[data-work-panel]')
      .forEach((p) => (p.hidden = p.dataset.workPanel !== 'projects'));
  for (const button of buttons)
    button.addEventListener('click', () => {
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      root
        .querySelectorAll<HTMLElement>('[data-work-panel]')
        .forEach((p) => (p.hidden = p.dataset.workPanel !== button.dataset.workView));
    });
});
// React (and its ~190 KB runtime) loads only for the islands below, so the rest of the page's
// scripts never wait for it (no top-level await: later layout scripts would block on it).
// Islands are marked right away so language.ts leaves their text to React.
const root = document.querySelector<HTMLElement>('[data-moodboard-root]');
const comparisons = document.querySelectorAll<HTMLElement>('[data-comparison-root]');
for (const el of [root, ...comparisons]) el?.setAttribute('data-react-public', '');
// The moodboard's floating button waits for the page to go quiet (it is never the first thing
// anyone needs), so React's parse and first render don't compete with first paint or the stage.
const whenQuiet = (run: () => void) =>
  'requestIdleCallback' in window
    ? requestIdleCallback(run, { timeout: 3000 })
    : setTimeout(run, 600);
if (root)
  whenQuiet(
    () =>
      void (async () => {
        const [{ createElement }, { createRoot }, { default: Panel }] = await Promise.all([
          import('react'),
          import('react-dom/client'),
          import('../components/MoodboardPanel'),
        ]);
        createRoot(root).render(createElement(Panel));
      })(),
  );
void (async () => {
  if (comparisons.length) {
    const [{ createElement }, { hydrateRoot }, { default: Compare }] = await Promise.all([
      import('react'),
      import('react-dom/client'),
      import('../components/ImageComparison'),
    ]);
    for (const el of comparisons)
      hydrateRoot(el, createElement(Compare, JSON.parse(el.dataset.comparisonRoot!)));
  }
})();
