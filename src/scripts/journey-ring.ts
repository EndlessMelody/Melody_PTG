// The focus ring (ANATOMY-OF-A-FRAME.md, Phase E): the journey's chapter index, drawn like the
// distance scale on a lens's focus ring. The scale turns with scroll so the current chapter sits
// at the index mark; each number is a real link, so every chapter is reachable by link and
// keyboard. Understated by rule: it steps aside whenever it would sit over a photograph, and
// outside the journey; keyboard focus always brings it back.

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
  const sections = links
    .map((link) => document.getElementById(link.hash.slice(1)))
    .filter((s): s is HTMLElement => !!s);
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
      boxes.map((b) => ({ top: b.top - scrollY, height: b.height })),
      innerHeight,
    );
    ring.style.setProperty('--ring', x.toFixed(3));
    if (now !== active) {
      active = now;
      for (const [i, link] of links.entries())
        if (i === now) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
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
    boxes = sections.map((s) => {
      const r = s.getBoundingClientRect();
      return { top: r.top + scrollY, height: r.height };
    });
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
      for (const img of document.querySelectorAll('[data-photo-theme] img, #top img'))
        observer.observe(img);
    }
    queue();
  };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', measure);
  // The stage changes chapter heights when it mounts or goes away; lazy photos load.
  new ResizeObserver(measure).observe(document.body);
  measure();
}
