import { describe, expect, it } from 'vitest';
import { opticOffers } from './optics';
import { pricing } from '../content/pricing';
import { defaultContent } from './portal/defaults';

describe('optic offers', () => {
  it('lists the three sessions and retouching from the pricing, in order', () => {
    const offers = opticOffers(defaultContent(), pricing);
    expect(offers.map((o) => o.id)).toEqual(['fes', 'studio', 'outdoor', 'retouch']);
    expect(offers[0]!.name).toBe('Fes');
    expect(offers[0]!.price).toBe(pricing.fes.packages[0]!.price);
    expect(offers[0]!.line).toBe(pricing.fes.setting);
    expect(offers[3]!.unit).toMatch(/ảnh/);
  });

  it('uses a Drive sample first, then a project that names the mode, else no photo', () => {
    const content = defaultContent();
    content.projects = [
      {
        ...(content.projects[0] ?? ({} as never)),
        id: 'p1',
        title: 'Studio night',
        category: 'Studio',
        mood: '',
        cover: '/api/public/media/s.webp',
        focal: { x: 40, y: 30 },
        photos: [],
        comparisons: [],
      },
    ] as typeof content.projects;
    const offers = opticOffers(content, pricing, (mode) =>
      mode === 'outdoor'
        ? { url: '/api/public/drive/media/abcdefghijkl.webp', alt: 'x' }
        : undefined,
    );
    expect(offers[0]!.photo).toBeUndefined();
    expect(offers[1]!.photo).toMatchObject({
      url: '/api/public/media/s.webp',
      focal: { x: 40, y: 30 },
    });
    expect(offers[2]!.photo?.url).toContain('/drive/');
  });
});
