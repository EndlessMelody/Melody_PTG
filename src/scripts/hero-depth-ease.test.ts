import { describe, expect, it } from 'vitest';
import { depthStep } from './hero-depth-ease';

describe('depthStep', () => {
  it('moves part of the way and reports motion', () => {
    const current = { x: 0, y: 0 };
    expect(depthStep(current, { x: 1, y: -1 }, 16)).toBe(true);
    expect(current.x).toBeGreaterThan(0);
    expect(current.x).toBeLessThan(0.2);
    expect(current.y).toBeCloseTo(-current.x);
  });
  it('is frame-rate independent', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 0, y: 0 };
    depthStep(a, { x: 1, y: 0 }, 32);
    depthStep(b, { x: 1, y: 0 }, 16);
    depthStep(b, { x: 1, y: 0 }, 16);
    expect(a.x).toBeCloseTo(b.x, 6);
  });
  it('settles exactly on the target and stops', () => {
    const current = { x: 0.3, y: 0.3 };
    let frames = 0;
    while (depthStep(current, { x: 0, y: 0 }, 16)) frames++;
    expect(current).toEqual({ x: 0, y: 0 });
    expect(frames).toBeLessThan(120);
  });
});
