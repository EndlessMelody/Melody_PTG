// Ch 03, "The optical universe" (ANATOMY-OF-A-FRAME.md): one lens group per real offer. The
// offers, lines and prices come from the pricing content; each group's photograph is a real
// photo of that kind of session, or none (the group is then glass only). Nothing is invented.
import type { PromotionContent } from './portal/types';
import type { ShootMode } from '../content/pricing';

export interface OfferPhoto {
  url: string;
  alt: string;
  width?: number;
  height?: number;
  focal?: { x: number; y: number };
}
export interface Offer {
  id: ShootMode | 'retouch';
  name: string;
  line: string;
  /** Starting price as written in the pricing content, e.g. "150K". */
  price: string;
  /** "/ ảnh" for per-photo prices; empty for packages. */
  unit: string;
  photo?: OfferPhoto;
}

type Pricing = Record<
  ShootMode,
  {
    label: string;
    setting: string;
    packages: { name: string; price: string; meta: string; summary?: string }[];
  }
>;

const MODES: ShootMode[] = ['fes', 'studio', 'outdoor'];

/**
 * The four offers in pricing order. `drive` gives a Drive sample photo of a mode when the Drive
 * library is connected; otherwise a project whose category or mood names the mode stands in.
 */
export function opticOffers(
  content: Pick<PromotionContent, 'projects' | 'featuredProjectIds'> | undefined,
  pricing: Pricing,
  drive: (mode: ShootMode) => OfferPhoto | undefined = () => undefined,
): Offer[] {
  const projects = content?.projects ?? [];
  const featured = content?.featuredProjectIds ?? [];
  const ordered = [...projects].sort(
    (a, b) => Number(featured.includes(b.id)) - Number(featured.includes(a.id)),
  );
  const offers: Offer[] = MODES.map((mode) => {
    const p = pricing[mode];
    const name = p.label.replace(/^Shoot\s+/i, '');
    const match = new RegExp(`\\b${mode === 'fes' ? 'fes|event|booth' : mode}\\b`, 'i');
    const project = ordered.find((x) => match.test(`${x.category} ${x.mood}`));
    const photo: OfferPhoto | undefined =
      drive(mode) ??
      (project ? { url: project.cover, alt: project.title, focal: project.focal } : undefined);
    return { id: mode, name, line: p.setting, price: p.packages[0]?.price ?? '', unit: '', photo };
  });
  // Retouching: the per-photo price from the packages, and a finished "after" frame if any.
  const retouch = MODES.flatMap((m) => pricing[m].packages).find((pkg) =>
    /retouch/i.test(pkg.name),
  );
  if (retouch) {
    const pair = ordered.flatMap((x) => x.comparisons.map((c) => ({ c, x }))).at(0);
    offers.push({
      id: 'retouch',
      name: 'Retouch',
      line: retouch.summary || retouch.name,
      price: retouch.price,
      unit: retouch.meta,
      photo: pair ? { url: pair.c.after, alt: pair.c.alt || pair.x.title } : undefined,
    });
  }
  return offers;
}
