import type { ImageMetadata } from 'astro';
import { photoDetails, type PhotoCategory } from '../content/photos';

const hero = import.meta.glob<{ default: ImageMetadata }>(
  '../assets/photos/hero/*.{jpg,jpeg,png,webp,avif}',
  { eager: true },
);
const about = import.meta.glob<{ default: ImageMetadata }>(
  '../assets/photos/about/*.{jpg,jpeg,png,webp,avif}',
  { eager: true },
);
const portfolio = import.meta.glob<{ default: ImageMetadata }>(
  '../assets/photos/{featured,fes,studio,outdoor}/*.{jpg,jpeg,png,webp,avif}',
  { eager: true },
);
const first = (modules: Record<string, { default: ImageMetadata }>) =>
  Object.entries(modules).sort(([a], [b]) => a.localeCompare(b))[0]?.[1].default;
export const heroImage = first(hero);
export const aboutImage = first(about);
export const portfolioPhotos = Object.entries(portfolio)
  .sort(([a], [b]) => {
    const orderA = photoDetails[a.split('/').at(-1)!]?.order ?? 999;
    const orderB = photoDetails[b.split('/').at(-1)!]?.order ?? 999;
    return orderA - orderB || a.localeCompare(b);
  })
  .slice(0, 18)
  .map(([path, module], index) => {
    const file = path.split('/').at(-1)!;
    const detail = photoDetails[file];
    const folderCategory: PhotoCategory = path.includes('/studio/')
      ? 'Studio'
      : path.includes('/fes/')
        ? 'FES'
        : path.includes('/outdoor/')
          ? 'Outdoor'
          : 'Cosplay';
    return {
      file,
      image: module.default,
      alt: detail?.alt ?? `Ảnh portfolio ${index + 1} của Melody`,
      title: detail?.title ?? `Khung hình ${String(index + 1).padStart(2, '0')}`,
      id: `MEL-${String(index + 1).padStart(3, '0')}`,
      category: detail?.category ?? folderCategory,
      objectPosition: detail?.objectPosition ?? '50% 50%',
      credit: detail?.credit,
    };
  });
