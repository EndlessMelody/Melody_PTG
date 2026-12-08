/**
 * Paces a story's photos like a photobook: a pair (a smaller verso, a larger recto), then one
 * photo alone with space around it, and again. A last photo with no partner stands alone.
 * Order is kept, so the lightbox walks the photos in the same sequence.
 */
export type Spread<T> = { kind: 'pair'; photos: [T, T] } | { kind: 'single'; photos: [T] };

export function storySpreads<T>(photos: T[]): Spread<T>[] {
  const spreads: Spread<T>[] = [];
  let i = 0;
  while (i < photos.length) {
    const pair = spreads.length % 2 === 0;
    if (pair && i + 1 < photos.length) {
      spreads.push({ kind: 'pair', photos: [photos[i]!, photos[i + 1]!] });
      i += 2;
    } else {
      spreads.push({ kind: 'single', photos: [photos[i]!] });
      i += 1;
    }
  }
  return spreads;
}
