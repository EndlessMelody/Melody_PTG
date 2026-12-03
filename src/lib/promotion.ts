import type { PromotionContent, PortfolioProject } from './portal/types';

export const gearCategoryLabels = {
  camera: 'Máy ảnh',
  lens: 'Ống kính',
  lighting: 'Ánh sáng',
  accessory: 'Phụ kiện',
} as const;

/** Keep stable gear references only; older snapshots may predate a device's removal. */
export function pruneGearLinks(content: PromotionContent): PromotionContent {
  const ids = new Set(content.gear.map((g) => g.id));
  const projects = new Set(content.projects.map((p) => p.id));
  return {
    ...content,
    about: {
      ...content.about,
      setups: content.about.setups.map((s) => ({
        ...s,
        points: s.points.filter((p) => ids.has(p.gearId)),
        projectIds: s.projectIds.filter((id) => projects.has(id)),
      })),
    },
    projects: content.projects.map((p) => ({
      ...p,
      gearIds: (p.gearIds || []).filter((id) => ids.has(id)),
    })),
  };
}

export function heroProjects(content: PromotionContent) {
  const ids = content.heroProjectIds.length ? content.heroProjectIds : content.featuredProjectIds;
  return ids
    .map((id) => content.projects.find((p) => p.id === id))
    .filter((p): p is PortfolioProject => !!p?.cover)
    .slice(0, 5);
}

export function samplePhotos(content: PromotionContent) {
  const photos = new Map(
    content.portfolio.map((p) => [p.url, { ...p, modes: [] as string[], moods: [] as string[] }]),
  );
  for (const project of content.projects) {
    for (const photo of [{ url: project.cover, alt: project.title }, ...project.photos]) {
      if (!photo.url) continue;
      const existing = photos.get(photo.url) || {
        ...photo,
        title: project.title,
        category: project.category,
        credit: '',
        modes: [],
        moods: [],
      };
      if (project.recommended && !existing.modes.includes(project.recommended))
        existing.modes.push(project.recommended);
      if (project.mood && !existing.moods.includes(project.mood)) existing.moods.push(project.mood);
      photos.set(photo.url, existing);
    }
  }
  return [...photos.values()].map((p) => ({
    ...p,
    modes: p.modes.length
      ? p.modes
      : [p.category.toLowerCase()].filter((c) => ['fes', 'studio', 'outdoor'].includes(c)),
  }));
}
