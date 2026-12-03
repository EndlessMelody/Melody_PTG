import { defaultContent } from '../portal/defaults';
import { contentSchema } from '../portal/validation';
import type { PromotionContent } from '../portal/types';
import { configured } from './config';
import { store } from './store';
import { pruneGearLinks } from '../promotion';
// Public pages read published content on every request. A short in-process memo saves the two
// database round trips per page view; publishing in this process clears it, and other server
// instances catch up within MEMO_MS. Strict callers (pricing, bookings) always read fresh.
const MEMO_MS = 15_000;
let memo: { at: number; content: PromotionContent } | null = null;
export function forgetPublishedContent() {
  memo = null;
}
export async function publishedContent(strict = false): Promise<PromotionContent> {
  if (!configured()) return defaultContent();
  if (!strict && memo && Date.now() - memo.at < MEMO_MS) return structuredClone(memo.content);
  try {
    const db = await store();
    const [data, banner] = await Promise.all([
      db.rpc<unknown>('melody_read', { p_scope: 'content' }),
      db.rpc<PromotionContent['banner'] | null>('melody_public_campaign'),
    ]);
    const content = data ? contentSchema.parse(data) : defaultContent();
    if (banner) content.banner = banner;
    memo = { at: Date.now(), content: structuredClone(content) };
    return content;
  } catch (error) {
    if (strict) throw error;
    console.error('Melody published content unavailable; serving original content.');
    return defaultContent();
  }
}
export function normalizeContent(content: PromotionContent): PromotionContent {
  for (const mode of ['fes', 'studio', 'outdoor'] as const) {
    content.catalog[mode].forEach((p, i) => {
      const item = content.pricing[mode].packages[i]!;
      item.price = `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(p.amount / 1000)}K`;
      item.summary = p.couple
        ? `${p.solo} ảnh solo + ${p.couple} ảnh couple · Toàn bộ JPG`
        : `${p.solo} ảnh retouch · Toàn bộ JPG`;
      item.description = p.couple
        ? `Gồm ${p.solo} ảnh solo, ${p.couple} ảnh couple được retouch và toàn bộ JPG của cả hai.`
        : `Bạn nhận ${p.solo} ảnh retouch cơ bản cùng toàn bộ JPG của buổi chụp.`;
    });
    content.pricing[mode].packages[2]!.price =
      `${new Intl.NumberFormat('vi-VN').format(content.extraRate / 1000)}K`;
  }
  return pruneGearLinks(content);
}
