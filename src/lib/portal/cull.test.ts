import { describe, expect, it } from 'vitest';
import { cullCounts, matchesCull, ratingKey, stars, togglePick } from './cull';
import type { Photo } from './types';

const photo = (id: string, pick?: Photo['pick']): Photo => ({
  id,
  booking_id: 'b',
  filename: `${id}.jpg`,
  kind: 'solo',
  path: id,
  sort_order: 0,
  pick,
});

describe('culling', () => {
  const photos = [photo('a', 'pick'), photo('b', 'reject'), photo('c', 'none'), photo('d')];
  const favorites = new Set(['b', 'd']);

  it('counts flags, treating a missing flag as unflagged', () => {
    expect(cullCounts(photos, favorites)).toEqual({
      all: 4,
      pick: 1,
      reject: 1,
      unflagged: 2,
      favorite: 2,
    });
  });

  it('filters by flag and by client favourite', () => {
    const ids = (f: Parameters<typeof matchesCull>[1]) =>
      photos.filter((p) => matchesCull(p, f, favorites)).map((p) => p.id);
    expect(ids('unflagged')).toEqual(['c', 'd']);
    expect(ids('reject')).toEqual(['b']);
    expect(ids('favorite')).toEqual(['b', 'd']);
    expect(ids('all')).toHaveLength(4);
  });

  it('clears a flag when its own key is pressed again', () => {
    expect(togglePick('none', 'pick')).toBe('pick');
    expect(togglePick('pick', 'pick')).toBe('none');
    expect(togglePick('pick', 'reject')).toBe('reject');
  });

  it('reads only 0–5 as ratings and draws five stars', () => {
    expect(['0', '5', '6', 'p', '10'].map(ratingKey)).toEqual([
      0,
      5,
      undefined,
      undefined,
      undefined,
    ]);
    expect(stars(3)).toBe('★★★☆☆');
    expect(stars()).toBe('☆☆☆☆☆');
  });
});
