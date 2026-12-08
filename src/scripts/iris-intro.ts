// Drives the iris loading screen (src/components/IrisIntro.astro) when the gate said it plays.
// The counter follows real progress (fonts + the hero's photos), never runs faster than MIN_MS,
// and gives up waiting at MAX_MS. Any click, key, wheel or touch skips straight to the opening.
import { introFrame, irisGeometry, INTRO } from './iris-intro-timeline';

const root = document.documentElement;
const screen = document.querySelector<HTMLElement>('[data-iris-intro]');

if (screen && root.dataset.intro === 'play') play(screen);

function play(screen: HTMLElement) {
  const iris = screen.querySelector<SVGSVGElement>('.iris-intro__iris')!;
  const bladesPath = screen.querySelector<SVGPathElement>('[data-iris-blades]')!;
  const spokes = [...screen.querySelectorAll<SVGLineElement>('[data-iris-spoke]')];
  const ticks = [...screen.querySelectorAll<SVGLineElement>('[data-iris-tick]')];
  const count = screen.querySelector<HTMLElement>('[data-iris-count]')!;
  screen.style.animation = 'none'; // the script runs, so the CSS fallback is not needed

  const waits: Promise<unknown>[] = [document.fonts?.ready ?? Promise.resolve()];
  for (const img of document.querySelectorAll<HTMLImageElement>('#top img'))
    waits.push(img.decode().catch(() => undefined));
  let settled = 0;
  for (const wait of waits) void wait.finally(() => settled++);

  const start = performance.now();
  let shown = 0;
  let openedAt = -1;
  let lastCount = '';
  const skip = () => {
    if (openedAt < 0) openedAt = performance.now();
  };
  const skipEvents = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
  for (const type of skipEvents) addEventListener(type, skip, { passive: true });

  const frame = (now: number) => {
    const elapsed = now - start;
    if (openedAt < 0) {
      const loaded = settled / waits.length;
      const target = elapsed >= INTRO.MAX_MS ? 1 : Math.min(loaded, elapsed / INTRO.MIN_MS);
      shown += (target - shown) * 0.2;
      if (target === 1 && shown > 0.985) {
        shown = 1;
        openedAt = now;
      }
      const text = String(Math.round(shown * 36)).padStart(2, '0');
      if (text !== lastCount) {
        count.textContent = lastCount = text;
        ticks.forEach((tick, i) => tick.classList.toggle('is-exposed', i < +text));
      }
    }
    if (openedAt >= 0) {
      if (root.dataset.intro === 'play') root.dataset.intro = 'opening';
      const f = introFrame(now - openedAt);
      const shape = irisGeometry(f.blade);
      bladesPath.setAttribute('d', shape.blades);
      shape.spokes.forEach(([x1, y1, x2, y2], i) => {
        const spoke = spokes[i];
        if (!spoke) return;
        spoke.setAttribute('x1', String(x1));
        spoke.setAttribute('y1', String(y1));
        spoke.setAttribute('x2', String(x2));
        spoke.setAttribute('y2', String(y2));
      });
      iris.style.transform = `scale(${f.scale})`;
      screen.style.opacity = String(f.opacity);
      if (f.done) return finish();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  function finish() {
    for (const type of skipEvents) removeEventListener(type, skip);
    screen.remove();
    root.dataset.intro = 'done';
    try {
      sessionStorage.setItem('melody-intro', 'seen');
    } catch {
      /* Without storage it simply plays again next visit. */
    }
    dispatchEvent(new Event('melody:intro-done'));
  }
}
