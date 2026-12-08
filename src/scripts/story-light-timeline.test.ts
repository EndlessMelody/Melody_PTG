import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BLEND, LIGHTS, mixLight, storyLightAt, type LightBox } from './story-light-timeline';

const boxes: LightBox[] = [
  { top: 0, height: 1000, light: 'night' },
  { top: 1000, height: 1000, light: 'dawn' },
  { top: 2000, height: 1000, light: 'dawn' },
  { top: 3000, height: 1000, light: 'tungsten' },
];
const at = (scroll: number) =>
  storyLightAt(
    boxes.map((b) => ({ ...b, top: b.top - scroll })),
    800,
  );

describe('story light', () => {
  it('matches the --mel-light-* primitives', () => {
    const css = readFileSync('src/styles/system/tokens.css', 'utf8');
    for (const [name, rgb] of Object.entries(LIGHTS)) {
      const hex = css.match(new RegExp(`--mel-light-${name}:\\s*#([0-9a-f]{6})`, 'i'))?.[1];
      expect(hex, name).toBeDefined();
      expect([0, 2, 4].map((i) => parseInt(hex!.slice(i, i + 2), 16))).toEqual([...rgb]);
    }
  });

  it('holds a chapter light until its last stretch', () => {
    expect(at(-400)).toEqual(LIGHTS.night); // before the first chapter
    expect(at(0)).toEqual(LIGHTS.night);
    expect(at(1000 * (1 - BLEND) - 400 - 1)).toEqual(LIGHTS.night);
  });

  it('eases into the next light and arrives at the boundary', () => {
    const mid = at(1000 * (1 - BLEND / 2) - 400);
    expect(mid).not.toEqual(LIGHTS.night);
    expect(mid).not.toEqual(LIGHTS.dawn);
    expect(at(1000 - 400)).toEqual(LIGHTS.dawn);
  });

  it('does not blend between chapters with the same light', () => {
    expect(at(1950 - 400)).toEqual(LIGHTS.dawn);
  });

  it('holds the last light after the story', () => {
    expect(at(9000)).toEqual(LIGHTS.tungsten);
  });

  it('mixes in linear light without overshoot', () => {
    const m = mixLight(LIGHTS.safelight, LIGHTS.daylight, 0.5);
    for (const [i, c] of m.entries()) {
      const lo = Math.min(LIGHTS.safelight[i]!, LIGHTS.daylight[i]!);
      const hi = Math.max(LIGHTS.safelight[i]!, LIGHTS.daylight[i]!);
      expect(c).toBeGreaterThanOrEqual(lo);
      expect(c).toBeLessThanOrEqual(hi);
    }
  });
});
