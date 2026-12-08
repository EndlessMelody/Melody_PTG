import { describe, expect, it } from 'vitest';
import { storySpreads } from './story';

const kinds = (n: number) =>
  storySpreads(Array.from({ length: n }, (_, i) => i)).map(
    (s) => `${s.kind}:${s.photos.join(',')}`,
  );

describe('storySpreads', () => {
  it('alternates pairs and single photos, keeping order', () => {
    expect(kinds(6)).toEqual(['pair:0,1', 'single:2', 'pair:3,4', 'single:5']);
  });
  it('lets an unpaired last photo stand alone', () => {
    expect(kinds(1)).toEqual(['single:0']);
    expect(kinds(4)).toEqual(['pair:0,1', 'single:2', 'single:3']);
    expect(kinds(0)).toEqual([]);
  });
});
