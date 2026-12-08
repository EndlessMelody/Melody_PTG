import { describe, expect, it } from 'vitest';
import { INTRO, introFrame, irisGeometry } from './iris-intro-timeline';

describe('introFrame', () => {
  it('starts at the resting pinhole, unscaled', () => {
    expect(introFrame(0)).toEqual({ blade: INTRO.REST_DEG, scale: 1, opacity: 1, done: false });
  });
  it('opens the blades before the rush starts', () => {
    const f = introFrame(INTRO.RUSH_DELAY_MS);
    expect(f.blade).toBeGreaterThan(INTRO.OPEN_DEG / 2);
    expect(f.scale).toBe(1);
  });
  it('ends fully open, rushed through and invisible', () => {
    const f = introFrame(INTRO.FADE_DELAY_MS + INTRO.FADE_MS);
    expect(f.blade).toBe(INTRO.OPEN_DEG);
    expect(f.opacity).toBe(0);
    expect(f.done).toBe(true);
  });
  it('never takes longer than about 1.1 s once opening starts', () => {
    expect(INTRO.FADE_DELAY_MS + INTRO.FADE_MS).toBeLessThanOrEqual(1100);
  });
});

describe('irisGeometry', () => {
  const corners = (deg: number) =>
    [...irisGeometry(deg).blades.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)]
      .slice(1) // the first M starts the disc
      .map((m) => Math.hypot(+m[1]!, +m[2]!));
  it('makes a nine-cornered hole whose size is ring·sin(swing)', () => {
    const r = corners(30);
    expect(r).toHaveLength(9);
    const inradius = INTRO.RING * Math.sin(Math.PI / 6);
    for (const d of r) expect(d).toBeCloseTo(inradius / Math.cos(Math.PI / 9), 0);
  });
  it('closes to a point at zero swing', () => {
    for (const d of corners(0)) expect(d).toBeLessThan(0.2);
  });
  it('runs every spoke from the hole out to the ring', () => {
    for (const [x1, y1, x2, y2] of irisGeometry(20).spokes) {
      expect(Math.hypot(x1, y1)).toBeLessThan(INTRO.RING * 0.5);
      expect(Math.hypot(x2, y2)).toBeCloseTo(INTRO.RING, 0);
    }
  });
});
