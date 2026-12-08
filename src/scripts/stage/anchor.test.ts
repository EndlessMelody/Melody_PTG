import { describe, expect, it } from 'vitest';
import { placeAfter } from './anchor';

describe('placeAfter', () => {
  const vh = 900;
  it('keeps a section where it was when it can still be scrolled that far', () => {
    expect(placeAfter(120, 900, vh)).toBe(120);
    // One-frame fallback chapter → stage chapter: the reader starts the long chapter where they were.
    expect(placeAfter(-40, 3060, vh)).toBe(-40);
  });
  it('brings a shortened chapter back into view instead of skipping past it', () => {
    // Deep in a 340svh stage chapter when it becomes one frame: it starts at the top of the view…
    expect(placeAfter(-1500, 900, vh)).toBe(0);
    // …below the sticky header, as following a link to the chapter would.
    expect(placeAfter(-1500, 900, vh, 88)).toBe(88);
    expect(placeAfter(-1500, 1200, vh)).toBe(-300);
  });
});
