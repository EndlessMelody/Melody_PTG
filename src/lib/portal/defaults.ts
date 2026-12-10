import { pricing } from '../../content/pricing';
import { ruleGroups, essentials, preparationTasks } from '../../content/rules';
import { faqs } from '../../content/faq';
import { profile, clientQuotes } from '../../content/profile';
import { site } from '../../content/site';
import type { PromotionContent, Mode, Quote } from './types';
import { BACKGROUND_DEFAULT } from './background';

export function defaultContent(): PromotionContent {
  return structuredClone<PromotionContent>({
    about: { portrait: '', portraitAlt: '', story: '', approach: '', behindScenes: [], setups: [] },
    gear: [],
    featuredProjectIds: [],
    heroProjectIds: [],
    demoPhotos: [],
    heroTitle: 'Để mỗi khung hình kể nên câu chuyện của bạn.',
    heroDescription:
      'Chọn nhân vật bạn muốn trở thành. Mình sẽ cùng bạn chuẩn bị concept, góc chụp và những gì cần thiết cho một buổi chụp thật trọn vẹn.',
    introduction: profile.introduction,
    heroImage: '',
    heroFocal: { x: 50, y: 50 },
    background: { ...BACKGROUND_DEFAULT },
    projects: [],
    pricing,
    catalog: {
      fes: [
        { amount: 150000, solo: 4, couple: 0 },
        { amount: 300000, solo: 6, couple: 2 },
      ],
      studio: [
        { amount: 500000, solo: 10, couple: 0 },
        { amount: 800000, solo: 14, couple: 6 },
      ],
      outdoor: [
        { amount: 600000, solo: 14, couple: 0 },
        { amount: 1000000, solo: 20, couple: 8 },
      ],
    },
    extraRate: 25000,
    rules: ruleGroups.map((g) => ({ ...g, items: [...g.items] })),
    essentials: [...essentials],
    preparation: [...preparationTasks],
    faqs: faqs.map((q, i) => ({
      ...q,
      topic: [5, 6, 10, 11, 12].includes(i)
        ? 'photos'
        : [2, 3, 13, 14].includes(i)
          ? 'delivery'
          : 'prepare',
      ruleId: [
        'capture',
        'booking',
        'delivery',
        'delivery',
        'prepare',
        'retouch',
        'capture',
        'prepare',
        'capture',
        'capture',
        'retouch',
        'retouch',
        'retouch',
        'delivery',
        'delivery',
      ][i],
    })),
    portfolio: [],
    quotes: clientQuotes,
    banner: { text: '', start: '', end: '' },
    settings: {
      facebook: site.socials[0].href,
      instagram: site.socials[1].href,
      zalo: '',
      bank: '',
      account: '',
      accountName: '',
      qrImage: '',
    },
  });
}

export function makeQuote(content: PromotionContent, mode: Mode, people: number): Quote {
  const item = content.catalog[mode][people === 2 ? 1 : 0];
  return {
    label: `${content.pricing[mode].label} · ${people === 2 ? 'Couple / Đôi' : 'Solo / Đơn'}`,
    amount: item.amount,
    deposit: mode === 'fes' ? Math.round(item.amount * 0.5) : Math.round(item.amount * 0.25),
    solo: item.solo,
    couple: item.couple,
    extraRate: content.extraRate,
    exclusions:
      'Chưa gồm studio, địa điểm, makeup, di chuyển và các khoản ngoài gói đã thỏa thuận.',
    rules: structuredClone(content.rules),
    revisionLimit: 2,
  };
}
