import type { PromotionContent, Moodboard } from '../portal/types';
import { portfolioPhotos } from '../media';
import { AppError } from './config';
import { driveConfigured, driveSnapshot, drivePhotos } from './drive';
export interface PublicPhoto {
  key: string;
  url: string;
  title: string;
  alt: string;
}
export function publicPhotos(content: PromotionContent): PublicPhoto[] {
  const map = new Map<string, PublicPhoto>();
  const add = (url: string, title: string, alt: string) => {
    if (url) map.set(url, { key: url, url, title, alt });
  };
  for (const p of content.portfolio) add(p.url, p.title, p.alt);
  for (const p of content.projects) {
    add(p.cover, p.title, p.title);
    for (const photo of p.photos) add(photo.url, p.title, photo.alt);
  }
  for (const p of portfolioPhotos) {
    const key = `static:${p.file}`;
    map.set(key, { key, url: p.image.src, title: p.title, alt: p.alt });
  }
  return [...map.values()];
}
export function resolveMoodboard(
  content: PromotionContent,
  input: { items: { key: string; note: string }[]; note: string },
  drive: PublicPhoto[] = [],
): Moodboard {
  const library = new Map([...publicPhotos(content), ...drive].map((p) => [p.key, p]));
  return {
    note: input.note,
    items: input.items.map((item) => {
      const photo = library.get(item.key);
      if (!photo)
        throw new AppError(
          422,
          'PHOTO_UNAVAILABLE',
          'Một ảnh trong moodboard không còn công khai. Hãy bỏ hoặc thay ảnh đó rồi gửi lại.',
        );
      return { ...photo, note: item.note };
    }),
  };
}

export async function currentDrivePhotos(content: PromotionContent) {
  return driveConfigured() ? drivePhotos(await driveSnapshot(), content) : [];
}
