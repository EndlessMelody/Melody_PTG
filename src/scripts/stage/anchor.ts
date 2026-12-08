// Keeping the reader's place when the stage changes the page's layout (ANATOMY-OF-A-FRAME.md,
// Phase F). With the stage the chapters are several viewports tall; without it each is one
// frame. Mounting late (slow network) or tearing down mid-journey (GPU context lost) swaps one
// layout for the other, which would otherwise throw the reader into another chapter.

/**
 * Where a section's top should be after its height changes: where it was, unless the section is
 * now too short to be scrolled that far into. Then a chapter that fits the view starts below the
 * sticky header (`padding`, as a link to it would land), and a longer one ends at the bottom.
 */
export function placeAfter(oldTop: number, newHeight: number, viewportHeight: number, padding = 0) {
  const floor = -Math.max(0, newHeight - viewportHeight);
  if (oldTop >= floor) return oldTop;
  return newHeight <= viewportHeight ? padding : floor;
}

/** Runs a layout change, then scrolls so the section that was mid-view stays put. */
export function keepPlace(change: () => void) {
  const vh = innerHeight;
  const middle = vh / 2;
  const anchor = [...document.querySelectorAll<HTMLElement>('section[id]')].find((s) => {
    const r = s.getBoundingClientRect();
    return r.top <= middle && r.bottom > middle;
  });
  const oldTop = anchor?.getBoundingClientRect().top;
  change();
  if (!anchor || oldTop === undefined || scrollY === 0) return;
  const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const correct = () => {
    const r = anchor.getBoundingClientRect();
    const delta = r.top - placeAfter(oldTop, r.height, vh, padding);
    if (Math.abs(delta) > 1) scrollBy({ top: delta, behavior: 'instant' });
  };
  correct();
  // The browser's own scroll anchoring may move things once more before the next paint.
  requestAnimationFrame(correct);
}
