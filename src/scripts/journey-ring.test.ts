import { describe, expect, it } from 'vitest';
import { overlaps, ringPosition } from './journey-ring';

describe('focus ring', () => {
  const boxes = (tops: number[], height = 1000) => tops.map((top) => ({ top, height }));

  it('runs continuously through the chapters at the middle of the view', () => {
    expect(ringPosition(boxes([500, 1500]), 1000)).toEqual({ x: 0, active: 0 });
    expect(ringPosition(boxes([0, 1000]), 1000)).toEqual({ x: 0.5, active: 0 });
    expect(ringPosition(boxes([-500, 500]), 1000)).toEqual({ x: 1, active: 1 });
    expect(ringPosition(boxes([-1400, -400]), 1000).active).toBe(1);
  });

  it('is away before the journey and after it', () => {
    expect(ringPosition(boxes([900, 1900]), 1000).active).toBe(-1);
    expect(ringPosition(boxes([-3000, -2000]), 1000)).toEqual({ x: 2, active: -1 });
  });

  it('treats touching boxes as overlapping (with a small margin)', () => {
    const a = { left: 0, top: 0, right: 10, bottom: 10 };
    expect(overlaps(a, { left: 12, top: 0, right: 20, bottom: 10 })).toBe(true);
    expect(overlaps(a, { left: 20, top: 0, right: 30, bottom: 10 })).toBe(false);
  });
});
