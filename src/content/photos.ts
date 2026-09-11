export const photoCategories = ['Cosplay', 'Portrait', 'Studio', 'FES', 'Outdoor'] as const;
export type PhotoCategory = (typeof photoCategories)[number];

export type PhotoDetail = {
  alt: string;
  title?: string;
  category?: PhotoCategory;
  objectPosition?: string;
  /** Lower numbers appear first in the selected collection. */
  order?: number;
  credit?: string;
};

/**
 * Thêm metadata theo đúng tên file, ví dụ:
 * '01-asuka.jpg': { alt: 'Cosplayer Asuka dưới ánh sáng xanh', category: 'Cosplay' }
 */
export const photoDetails: Record<string, PhotoDetail> = {};
