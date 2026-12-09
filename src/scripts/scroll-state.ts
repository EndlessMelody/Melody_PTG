// The page's scroll position and height, read once where it is cheap. Reading `scrollY` or
// `scrollHeight` inside an animation frame, after another script has written styles that frame,
// makes the browser recalculate styles there and then (measured: ~5 ms a frame on a mid-range
// phone, the largest single cost of the journey). The scroll event fires before the frame's
// callbacks run, while styles are still clean, so the position is taken there; the height is
// taken by a ResizeObserver, after layout. The same goes for `innerHeight` on phones (the
// browser toolbar can change it), so it is kept here too.

const live = typeof window !== 'undefined';
let top = live ? scrollY : 0;
let height = live ? document.documentElement.scrollHeight : 0;
let view = live ? innerHeight : 0;

if (live) {
  // Capture: before any other scroll listener can queue work that writes.
  addEventListener(
    'scroll',
    () => {
      top = scrollY;
      view = innerHeight;
    },
    { passive: true, capture: true },
  );
  const measure = () => {
    top = scrollY;
    view = innerHeight;
    height = document.documentElement.scrollHeight;
  };
  addEventListener('resize', measure);
  addEventListener('load', measure);
  new ResizeObserver(measure).observe(document.documentElement);
}

/** The vertical scroll position as of the last scroll event. */
export const scrollTop = () => top;
/** The viewport's height (innerHeight) as of the last scroll or resize. */
export const viewHeight = () => view;
/** The document's scroll height as of the last resize. */
export const pageHeight = () => height;
