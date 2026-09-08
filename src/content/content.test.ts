import { describe, expect, it } from 'vitest';
import { pricing } from './pricing';
import { essentials, ruleGroups } from './rules';
import { site } from './site';

describe('Melody content configuration', () => {
  it('keeps navigation anchors unique', () => {
    const anchors = site.nav.map((item) => item.href);
    expect(new Set(anchors).size).toBe(anchors.length);
  });

  it('defines complete pricing modes', () => {
    expect(Object.keys(pricing)).toEqual(['fes', 'studio', 'outdoor']);
    Object.values(pricing).forEach((mode) => {
      expect(mode.packages.length).toBeGreaterThanOrEqual(3);
      mode.packages.forEach((item) => expect(item.price).not.toHaveLength(0));
    });
  });

  it('keeps the current pricing and Outdoor deliverables', () => {
    const outdoorDescriptions = pricing.outdoor.packages.map((item) => item.description);

    expect(pricing.outdoor.packages.map((item) => item.price)).toEqual(['600K', '1.000K', '25K']);
    expect(outdoorDescriptions.join(' ')).toContain('14 ảnh retouch');
    expect(outdoorDescriptions.join(' ')).toContain('20 ảnh solo');
    expect(outdoorDescriptions.join(' ')).toContain('08 ảnh couple');
    expect(pricing.fes.packages.map((item) => item.price)).toEqual(['125K', '250K', '25K']);
    expect(pricing.studio.packages.map((item) => item.price)).toEqual(['500K', '800K', '25K']);
  });

  it('has five quick rules and detailed protocol groups', () => {
    expect(essentials).toHaveLength(5);
    expect(ruleGroups.length).toBeGreaterThanOrEqual(5);
  });
});
