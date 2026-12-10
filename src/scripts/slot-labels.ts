/**
 * Studio preview only (`/admin/preview…?slots=1`): puts the Drive file name of each photo spot
 * (`hero`, `behind-3`, `Sample/fes`…) on the spot itself. Clicking a label tells Studio to open
 * that spot in Nội dung → Ảnh website.
 */
const root = document.documentElement;

function label(spot: HTMLElement) {
  if (spot.querySelector(':scope > .drive-slot-label')) return;
  const name = spot.dataset.driveSlot || '';
  const img = spot instanceof HTMLImageElement ? spot : spot.querySelector('img');
  const host = spot instanceof HTMLImageElement ? spot.parentElement : spot;
  if (!host) return;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const chip = document.createElement('span');
  chip.className = 'drive-slot-label';
  chip.dataset.filled = String(!!img && !img.src.startsWith('data:'));
  chip.setAttribute('role', 'button');
  chip.tabIndex = 0;
  chip.textContent = name;
  chip.title = name.startsWith('Sample/')
    ? `Ảnh trong thư mục Drive ${name} — bấm để mở trong Studio`
    : `Vị trí “${name}” — bấm để đổi ảnh trong Studio`;
  const open = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    window.parent.postMessage({ type: 'melody:drive-slot', slot: name }, location.origin);
  };
  chip.addEventListener('click', open, true);
  chip.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') open(e);
  });
  host.append(chip);
}

if (root.dataset.driveLabels === 'on' && window.parent !== window) {
  window.addEventListener('message', (e) => {
    const data = e.data as { type?: string; scale?: number };
    if (e.origin !== location.origin || data?.type !== 'melody:label-scale') return;
    const scale = Math.min(12, Math.max(1, Number(data.scale) || 1));
    root.style.setProperty('--drive-label-scale', String(scale));
  });
  const run = () => document.querySelectorAll<HTMLElement>('[data-drive-slot]').forEach(label);
  run();
  // Some spots render later (React islands, lazy sections).
  new MutationObserver(run).observe(document.body, { childList: true, subtree: true });
}
