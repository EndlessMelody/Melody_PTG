import type { Photo } from './types';

/** The photographer's flag on a frame, as stored in melody_photos.pick. */
export type Pick = NonNullable<Photo['pick']>;

export type CullFilter = 'all' | 'unflagged' | 'pick' | 'reject' | 'favorite';

export const cullFilters: [CullFilter, string][] = [
  ['all', 'Tất cả'],
  ['unflagged', 'Chưa lọc'],
  ['pick', 'Đã chọn'],
  ['reject', 'Đã loại'],
  ['favorite', 'Khách thích'],
];

export const pickOf = (photo: Photo): Pick => photo.pick || 'none';

/** Pressing the key of the flag a frame already has clears it, as in Lightroom. */
export const togglePick = (current: Pick, next: Exclude<Pick, 'none'>): Pick =>
  current === next ? 'none' : next;

export function matchesCull(photo: Photo, filter: CullFilter, favorites: ReadonlySet<string>) {
  if (filter === 'all') return true;
  if (filter === 'favorite') return favorites.has(photo.id);
  if (filter === 'unflagged') return pickOf(photo) === 'none';
  return pickOf(photo) === filter;
}

export function cullCounts(photos: Photo[], favorites: ReadonlySet<string>) {
  const counts: Record<CullFilter, number> = {
    all: photos.length,
    unflagged: 0,
    pick: 0,
    reject: 0,
    favorite: 0,
  };
  for (const photo of photos) {
    const pick = pickOf(photo);
    counts[pick === 'none' ? 'unflagged' : pick] += 1;
    if (favorites.has(photo.id)) counts.favorite += 1;
  }
  return counts;
}

/** `0`–`5` set the rating; anything else is not a rating key. */
export function ratingKey(key: string): number | undefined {
  return /^[0-5]$/.test(key) ? Number(key) : undefined;
}

/** Five stars, filled up to the rating, for the technical register. */
export const stars = (rating = 0) => '★'.repeat(rating) + '☆'.repeat(5 - rating);
