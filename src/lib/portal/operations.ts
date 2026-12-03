import { z } from 'zod';
import type { Booking, Mode, PromotionContent } from './types';

export const campaignConfigSchema = z
  .object({
    name: z.string().trim().min(1).max(180),
    description: z.string().trim().max(1000),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    modes: z.array(z.enum(['fes', 'studio', 'outdoor'])).min(1),
    people: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    capacity: z.number().int().min(1).max(100000).nullable(),
    discountKind: z.enum(['fixed', 'percent']),
    discount: z.number().int().min(0).max(1000000000),
    bonusSolo: z.number().int().min(0).max(2000),
    bonusCouple: z.number().int().min(0).max(2000),
    featured: z.boolean(),
  })
  .refine(
    (c) => Date.parse(c.endsAt) > Date.parse(c.startsAt),
    'Thời gian kết thúc phải sau bắt đầu.',
  )
  .refine((c) => c.discountKind !== 'percent' || c.discount <= 100, 'Giảm phần trăm tối đa 100%.');
export type CampaignConfig = z.infer<typeof campaignConfigSchema>;
export type Campaign = {
  id: string;
  draft: CampaignConfig;
  published: CampaignConfig | null;
  status: 'draft' | 'active' | 'paused';
  version: number;
  used: number;
  received: number;
};
export const expenseSchema = z.object({
  booking_id: z.uuid().nullable(),
  title: z.string().trim().min(1).max(180),
  category: z.enum(['studio', 'travel', 'equipment', 'retouch', 'other']),
  amount: z.number().int().min(1).max(1000000000),
  paid_on: z.iso.date(),
  note: z.string().trim().max(3000),
});
export type Expense = z.infer<typeof expenseSchema> & {
  id: string;
  version: number;
  status: 'active' | 'void';
  reason: string;
};
export const facebookPostSchema = z.object({
  url: z
    .url()
    .max(2000)
    .refine((value) => {
      const url = new URL(value);
      return (
        url.protocol === 'https:' &&
        !url.username &&
        !url.password &&
        (url.hostname === 'fb.watch' ||
          url.hostname === 'facebook.com' ||
          url.hostname.endsWith('.facebook.com'))
      );
    }, 'Dùng liên kết Facebook hoặc fb.watch bắt đầu bằng https://.'),
  title: z.string().trim().min(1).max(250),
  posted_on: z.iso.date(),
  campaign_id: z.uuid().nullable(),
  thumbnail: z
    .string()
    .max(2000)
    .refine(
      (v) => !v || /^\/api\/public\/media\/[a-f0-9-]+\.webp$/.test(v),
      'Chọn ảnh đã upload trong thư viện.',
    ),
  note: z.string().trim().max(3000),
});
export const postStatsSchema = z.object({
  reactions: z.number().int().min(0).max(1000000000).nullable(),
  comments: z.number().int().min(0).max(1000000000).nullable(),
  shares: z.number().int().min(0).max(1000000000).nullable(),
  reach: z.number().int().min(0).max(1000000000).nullable(),
  clicks: z.number().int().min(0).max(1000000000).nullable(),
});
export type PostStats = z.infer<typeof postStatsSchema>;
export type FacebookPost = z.infer<typeof facebookPostSchema> & {
  id: string;
  version: number;
  archived: boolean;
  snapshots: (PostStats & { id: string; created_at: string })[];
  bookings: number;
  received: number;
};
export type WorkspaceSummary = {
  id: string;
  selected_solo: number;
  selected_couple: number;
  photo_count: number;
  notes: number;
  done: number;
  cover: string | null;
  unread: number;
};
export type ReminderEvent = {
  id: string;
  booking_id: string;
  name: string;
  kind: string;
  body: string;
  created_at: string;
};
export type StudioData = {
  campaigns: Campaign[];
  expenses: Expense[];
  posts: FacebookPost[];
  summaries: WorkspaceSummary[];
  reminders: ReminderEvent[];
  settings: { enabled: boolean; version: number };
  events?: { id: string; action: string; created_at: string; details: Record<string, unknown> }[];
};
export const emptyStudio = (): StudioData => ({
  campaigns: [],
  expenses: [],
  posts: [],
  summaries: [],
  reminders: [],
  settings: { enabled: true, version: 0 },
});
export function selectionPricing(
  booking: Pick<Booking, 'quote' | 'total' | 'extra_approved' | 'paid'>,
  solo: number,
  couple: number,
) {
  const extras =
    Math.max(0, solo - booking.quote.solo) + Math.max(0, couple - booking.quote.couple);
  const additional = extras * booking.quote.extraRate;
  const total = booking.total - booking.extra_approved + additional;
  return {
    extras,
    additional,
    total,
    due: Math.max(0, total - booking.paid),
    credit: Math.max(0, booking.paid - total),
  };
}
export function campaignState(campaign: Campaign, now = Date.now()) {
  if (campaign.status !== 'active' || !campaign.published) return campaign.status;
  if (Date.parse(campaign.published.endsAt) <= now) return 'ended';
  if (campaign.published.capacity !== null && campaign.used >= campaign.published.capacity)
    return 'full';
  return Date.parse(campaign.published.startsAt) > now ? 'scheduled' : 'running';
}
export function campaignEligible(campaign: Campaign, mode: Mode, people: number, now = Date.now()) {
  return (
    campaignState(campaign, now) === 'running' &&
    campaign.published!.modes.includes(mode) &&
    (!campaign.published!.people || campaign.published!.people === people)
  );
}
export type PreflightIssue = { severity: 'error' | 'warning'; section: string; message: string };
export function contentPreflight(content: PromotionContent): PreflightIssue[] {
  const issues: PreflightIssue[] = [];
  if (!content.projects.length && !content.portfolio.length)
    issues.push({
      severity: 'warning',
      section: 'portfolio',
      message: 'Chưa có bộ ảnh hoặc ảnh mẫu để giới thiệu.',
    });
  for (const project of content.projects) {
    if (project.photos.some((photo) => !photo.alt.trim()))
      issues.push({
        severity: 'warning',
        section: 'portfolio',
        message: `Bộ ảnh “${project.title}” còn ảnh thiếu mô tả.`,
      });
  }
  for (const photo of content.portfolio)
    if (!photo.alt.trim())
      issues.push({
        severity: 'warning',
        section: 'portfolio',
        message: `Ảnh “${photo.title || 'chưa đặt tên'}” thiếu mô tả.`,
      });
  for (const photo of content.portfolio)
    if (!photo.credit.trim())
      issues.push({
        severity: 'warning',
        section: 'portfolio',
        message: `Ảnh “${photo.title || 'chưa đặt tên'}” chưa ghi credit. Kiểm tra thỏa thuận ghi tên hoặc ẩn danh trước khi xuất bản.`,
      });
  if (!content.settings.facebook && !content.settings.zalo && !content.settings.instagram)
    issues.push({
      severity: 'warning',
      section: 'settings',
      message: 'Chưa có kênh liên hệ cho khách.',
    });
  return issues;
}
