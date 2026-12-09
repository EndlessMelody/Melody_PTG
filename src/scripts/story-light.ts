// Drives the story light (story-light-timeline.ts) on the home journey: writes the current light
// to `--story-live` on the chapters on screen for CSS, and keeps it for the WebGL stage
// (storyLightRgb), which tints its rim and key lights with it. Like the focus ring, nothing here reads layout while
// scrolling: chapter offsets are measured only when the page's size changes.
import { scrollTop, viewHeight } from './scroll-state';
import { LIGHTS, isLight, storyLightAt, type LightBox, type Rgb } from './story-light-timeline';

let current: Rgb = LIGHTS.night;

/** The story light now, as sRGB 0–1 (for three.js Color.setRGB with SRGBColorSpace). */
export const storyLightRgb = (): Rgb => [current[0] / 255, current[1] / 255, current[2] / 255];

const journey =
  typeof document === 'undefined' ? null : document.querySelector('[data-stage-journey]');
if (journey) {
  const chapters = [...document.querySelectorAll<HTMLElement>('[data-story-light]')].filter((el) =>
    isLight(el.dataset.storyLight),
  );
  const ring = document.querySelector<HTMLElement>('[data-ring]');
  let boxes: (LightBox & { el: HTMLElement })[] = [];
  let frame = 0;
  // The light is written only to the chapters on screen (and the ring), never to <html>: a
  // custom property on the root restyles the whole page, every frame of a blend.
  const written = new Map<HTMLElement, string>();
  const write = (el: HTMLElement, value: string) => {
    if (written.get(el) === value) return;
    written.set(el, value);
    el.style.setProperty('--story-live', value);
  };
  const update = () => {
    frame = 0;
    const y = scrollTop();
    const vh = viewHeight();
    const view = boxes.map((b) => ({ ...b, top: b.top - y }));
    current = storyLightAt(view, vh);
    const value = `rgb(${current[0]} ${current[1]} ${current[2]})`;
    for (const b of view) if (b.top < vh && b.top + b.height > 0) write(b.el, value);
    if (ring) write(ring, value);
  };
  const queue = () => (frame ||= requestAnimationFrame(update));
  const measure = () => {
    boxes = chapters.map((el) => {
      const r = el.getBoundingClientRect();
      return { el, top: r.top + scrollY, height: r.height, light: el.dataset.storyLight as never };
    });
    queue();
  };
  if (chapters.length) {
    new ResizeObserver(measure).observe(document.body);
    addEventListener('scroll', queue, { passive: true });
    measure();
  }
}
