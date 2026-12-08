import { describe, expect, it } from 'vitest';
import { darkroomAt } from './timeline';

describe('darkroom', () => {
  it('starts as blank paper under the safelight', () => {
    expect(darkroomAt(0)).toEqual({ develop: 0, safelight: 1, step: 0 });
  });
  it('ends as exactly the photograph in daylight', () => {
    expect(darkroomAt(1)).toEqual({ develop: 1, safelight: 0, step: 2 });
  });
  it('develops, stops and fixes in order, and only moves forward', () => {
    let last = darkroomAt(0);
    for (let p = 0.01; p <= 1; p += 0.01) {
      const now = darkroomAt(p);
      expect(now.develop).toBeGreaterThanOrEqual(last.develop);
      expect(now.safelight).toBeLessThanOrEqual(last.safelight);
      expect(now.step).toBeGreaterThanOrEqual(last.step);
      last = now;
    }
  });
});
