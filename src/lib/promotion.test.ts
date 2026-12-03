import { describe, expect, it } from 'vitest';
import { defaultContent } from './portal/defaults';
import { contentDraftSchema, contentSchema } from './portal/validation';
import { pruneGearLinks, samplePhotos, heroProjects } from './promotion';

const gearId = 'a0000000-0000-4000-8000-000000000001';
const url = '/api/public/media/a0000000-0000-4000-8000-000000000002.webp';
function project() {
  return {
    id: 'a0000000-0000-4000-8000-000000000003',
    gearIds: [gearId],
    slug: 'test-story',
    title: 'Câu chuyện',
    category: 'Cosplay',
    mood: 'Trầm',
    cover: url,
    focal: { x: 50, y: 50 },
    story: 'Câu chuyện thử nghiệm',
    preparation: [],
    photos: [{ url, alt: 'Ảnh thật được chọn' }],
    feedback: [],
    comparisons: [],
    recommended: 'studio' as const,
  };
}
describe('Promotion content compatibility and library', () => {
  it('loads and restores old snapshots without new fields', () => {
    const { about: _about, gear: _gear, ...legacy } = defaultContent();
    const { gearIds: _ids, ...legacyProject } = project();
    for (const schema of [contentDraftSchema, contentSchema]) {
      const parsed = schema.parse({ ...legacy, projects: [legacyProject] });
      expect(parsed.about.behindScenes).toEqual([]);
      expect(parsed.gear).toEqual([]);
      expect(parsed.projects[0]!.gearIds).toEqual([]);
      expect(parsed.about.setups).toEqual([]);
      expect(parsed.heroProjectIds).toEqual([]);
    }
  });
  it('keeps hero curation ordered and rejects a missing published story', () => {
    const content = defaultContent();
    content.projects = [project(), { ...project(), id: gearId, slug: 'second-story' }];
    content.heroProjectIds = [gearId, content.projects[0]!.id];
    expect(heroProjects(content).map((p) => p.id)).toEqual(content.heroProjectIds);
    content.heroProjectIds = ['a0000000-0000-4000-8000-000000000099'];
    expect(contentSchema.safeParse(content).success).toBe(false);
    expect(contentDraftSchema.safeParse(content).success).toBe(true);
  });
  it('fills setup defaults in older about objects and validates hotspot coordinates', () => {
    const content = defaultContent();
    const { setups: _setups, ...oldAbout } = content.about;
    expect(contentSchema.parse({ ...content, about: oldAbout }).about.setups).toEqual([]);
    content.about.setups.push({
      id: gearId,
      title: 'Setup',
      image: url,
      alt: 'Ảnh setup',
      caption: '',
      projectIds: [],
      points: [{ id: gearId, gearId, x: 101, y: 50 }],
    });
    expect(contentDraftSchema.safeParse(content).success).toBe(false);
    content.about.setups[0]!.points[0]!.x = 50;
    expect(contentSchema.safeParse(content).success).toBe(true);
    expect(pruneGearLinks(content).about.setups[0]!.points).toEqual([]);
  });
  it('allows unfinished gear drafts but requires meaningful publication and safe images', () => {
    const content = defaultContent();
    content.gear.push({ id: gearId, category: 'camera', name: '', image: '', description: '' });
    expect(contentDraftSchema.safeParse(content).success).toBe(true);
    expect(contentSchema.safeParse(content).success).toBe(false);
    content.gear[0] = {
      ...content.gear[0]!,
      name: 'Máy ảnh',
      description: 'Chụp chân dung',
      image: 'https://untrusted.example/photo',
    };
    expect(contentDraftSchema.safeParse(content).success).toBe(false);
    content.gear[0]!.image = url;
    expect(contentSchema.safeParse(content).success).toBe(true);
    content.about.portrait = url;
    expect(contentSchema.safeParse(content).success).toBe(false);
    content.about.portraitAlt = 'Chân dung Melody';
    expect(contentSchema.safeParse(content).success).toBe(true);
  });
  it('removes dangling device links without mutating the supplied draft', () => {
    const content = defaultContent();
    content.projects = [project()];
    expect(pruneGearLinks(content).projects[0]!.gearIds).toEqual([]);
    expect(content.projects[0]!.gearIds).toEqual([gearId]);
  });
  it('deduplicates covers and frames, keeps credits, and merges shoot/mood filters', () => {
    const content = defaultContent();
    content.projects = [
      project(),
      {
        ...project(),
        id: gearId,
        slug: 'outdoor-story',
        recommended: 'outdoor',
        mood: 'Trong trẻo',
      },
    ];
    content.portfolio = [
      {
        url,
        title: 'Khung hình',
        alt: 'Khung hình gốc',
        category: 'Cosplay',
        credit: 'Credit thật',
      },
    ];
    expect(samplePhotos(content)).toEqual([
      {
        ...content.portfolio[0],
        modes: ['studio', 'outdoor'],
        moods: ['Trầm', 'Trong trẻo'],
      },
    ]);
  });
});
