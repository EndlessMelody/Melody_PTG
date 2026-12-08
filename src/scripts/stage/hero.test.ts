import { describe, expect, it } from 'vitest';
import { stopAt } from './hero';

describe('shot 2 aperture', () => {
  it('holds f/2.8, stops down to f/16, then opens to f/1.4 (log scale, like a ring)', () => {
    expect(stopAt(0)).toBeCloseTo(2.8);
    expect(stopAt(0.2)).toBeCloseTo(2.8);
    expect(stopAt(0.45)).toBeCloseTo(16);
    expect(stopAt(0.8)).toBeCloseTo(1.4);
    expect(stopAt(1)).toBeCloseTo(1.4);
    // Halfway in time is halfway in stops: geometric mean of f/16 and f/1.4.
    expect(stopAt(0.625)).toBeCloseTo(Math.sqrt(16 * 1.4), 1);
    for (let i = 0; i < 5; i++)
      expect(stopAt(0.25 + i * 0.05)).toBeGreaterThan(stopAt(0.2 + i * 0.05));
  });
});
