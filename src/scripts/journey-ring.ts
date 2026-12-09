// The focus ring (ANATOMY-OF-A-FRAME.md, Phase E): the journey's chapter index, drawn like the
// distance scale on a lens's focus ring. The scale turns with scroll so the current chapter sits
// at the index mark; each number is a real link, so every chapter is reachable by link and
// keyboard. Understated by rule: it steps aside whenever it would sit over a photograph, and
// outside the journey; keyboard focus always brings it back.
import { scrollTop, viewHeight } from './scroll-state';

interface Box {
  top: number;
  height: number;
}

/**
 * Where the journey is: `x` runs 0 → chapters.length continuously (chapter i occupies [i, i+1)
 * while its section passes the middle of the view); `active` is the chapter at the middle, or
 * -1 before the first or after the last.
 */
export function ringPosition(boxes: Box[], viewportHeight: number) {
  const middle = viewportHeight / 2;
  for (const [i, box] of boxes.entries()) {
    if (box.top <= middle && box.top + box.height > middle)
      return { x: i + (middle - box.top) / Math.max(1, box.height), active: i };
  }
  const first = boxes[0];
  if (!first || first.top > middle) return { x: 0, active: -1 };
  return { x: boxes.length, active: -1 };
}

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export const overlaps = (a: Rect, b: Rect, margin = 4) =>
  a.left < b.right + margin &&
  a.right > b.left - margin &&
  a.top < b.bottom + margin &&
  a.bottom > b.top - margin;

const ring =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-ring]');
if (ring) {
  const links = [...ring.querySelectorAll<HTMLAnchorElement>('[data-ring-link]')];
  // --ring is non-inherited (exhibition.css): written on the scale, the one element it moves.
  const scale = ring.querySelector<HTMLElement>('.ex-ring__scale');
  // A chapter may span a 3D scene and the flat section after it (data-ring-to: its last one).
  const sections = links
    .map((link) => ({
      start: document.getElementById(link.hash.slice(1)),
      end: link.dataset.ringTo ? document.getElementById(link.dataset.ringTo) : null,
    }))
    .filter((s): s is { start: HTMLElement; end: HTMLElement | null } => !!s.start);
  // Nothing here reads layout while scrolling (the stage writes transforms every frame; a read
  // would force a second layout). Section offsets are measured only when the page's size
  // changes; photos under the ring are reported by an observer clipped to the ring's own box.
  let boxes: Box[] = [];
  const under = new Set<Element>();
  let frame = 0;
  let active = -2;
  let state = '';
  const update = () => {
    frame = 0;
    const { x, active: now } = ringPosition(
      boxes.map((b) => ({ top: b.top - scrollTop(), height: b.height })),
      viewHeight(),
    );
    scale?.style.setProperty('--ring', x.toFixed(3));
    if (now !== active) {
      active = now;
      for (const [i, link] of links.entries())
        if (i === now) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      // The ring takes the canvas of the chapter it sits over (daylight from 08, STORY-PLAN.md).
      ring.dataset.photoTheme = sections[now]?.start.dataset.photoTheme ?? 'dark';
    }
    const next = now < 0 ? 'away' : under.size ? 'blocked' : 'shown';
    if (next !== state) {
      state = next;
      ring.dataset.ring = next;
    }
  };
  const queue = () => (frame ||= requestAnimationFrame(update));

  let observer: IntersectionObserver | undefined;
  const measure = () => {
    boxes = sections.map(({ start, end }) => {
      const r = start.getBoundingClientRect();
      const bottom = end ? Math.max(r.bottom, end.getBoundingClientRect().bottom) : r.bottom;
      return { top: r.top + scrollY, height: bottom - r.top };
    });
    // A chapter runs until the next begins: the menu (09) slides up over the roll's tail, and
    // the camera's pull-back band sits between the menu and the last frame.
    for (const [i, box] of boxes.entries()) {
      const next = boxes[i + 1];
      if (next) box.height = Math.max(1, next.top - box.top);
    }
    // The observer's root is the viewport shrunk to the ring's box (plus a small margin).
    const b = ring.getBoundingClientRect();
    const m = 4;
    const margin = [b.top - m, innerWidth - b.right - m, innerHeight - b.bottom - m, b.left - m]
      .map((v) => `${-Math.max(0, Math.round(v))}px`)
      .join(' ');
    if (observer?.rootMargin !== margin) {
      observer?.disconnect();
      under.clear();
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries)
            if (entry.isIntersecting && entry.intersectionRect.width > 0) under.add(entry.target);
            else under.delete(entry.target);
          queue();
        },
        { rootMargin: margin },
      );
      for (const img of document.querySelectorAll('main img')) observer.observe(img);
    }
    queue();
  };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', measure);
  // The stage changes chapter heights when it mounts or goes away; lazy photos load.
  new ResizeObserver(measure).observe(document.body);
  measure();
}
