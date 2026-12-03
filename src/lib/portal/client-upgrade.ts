import { z } from 'zod';
import type { BookingDetail } from './types';

const id = z.uuid();
const version = z.number().int().nonnegative();
const note = (max: number) => z.string().trim().max(max);
export const preferencesSchema = z.object({
  angles: note(1000).default(''),
  retouch: note(1000).default(''),
  preserve: note(1000).default(''),
  boundaries: note(1000).default(''),
});
export type SessionPreferences = z.infer<typeof preferencesSchema>;
export const emptyPreferences = (): SessionPreferences => ({
  angles: '',
  retouch: '',
  preserve: '',
  boundaries: '',
});
const annotation = z.object({
  proofId: id,
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  note: note(1000).min(1),
});
export const upgradeSchemas = {
  brief_save: z.object({
    expected_version: version,
    note: note(1400),
    preferences: preferencesSchema,
    items: z
      .array(z.object({ key: note(300).min(1), note: note(500) }))
      .max(8)
      .refine((a) => new Set(a.map((i) => i.key)).size === a.length),
  }),
  brief_submit: z.object({ expected_version: version }),
  brief_approve: z.object({ expected_version: version }),
  sample_settings: z.object({
    required: z.boolean(),
    expected_version: version,
    reason: note(2000),
  }),
  sample_publish: z.object({
    expected_version: version,
    proofs: z
      .array(id)
      .min(1)
      .max(3)
      .refine((a) => new Set(a).size === a.length),
    note: note(2000),
  }),
  sample_reply: z
    .object({
      expected_version: version,
      approved: z.boolean(),
      body: note(3000),
      annotations: z.array(annotation).max(30).default([]),
    })
    .refine((d) => d.approved || d.body.length > 0, 'Hãy mô tả điều bạn muốn chỉnh.'),
  charge_propose: z.object({
    id: id.optional(),
    expected_version: version,
    title: note(300).min(1),
    amount: z.number().int().positive().max(1000000000),
    note: note(2000).min(1),
    request_key: id,
  }),
  charge_reply: z
    .object({ id, expected_version: version, approved: z.boolean(), response: note(2000) })
    .refine((d) => d.approved || d.response.length > 0, 'Hãy ghi nội dung cần trao đổi.'),
  charge_proposal_void: z.object({ id, expected_version: version, reason: note(2000).min(1) }),
  photo_group: z.object({ photos: z.array(id).min(1).max(2000), group: note(100) }),
  photo_progress: z.object({ photo_id: id, seen: z.boolean(), uncertain: z.boolean() }),
  companion_create: z.object({
    name: note(100).min(1),
    groups: z.array(note(100)).min(1).max(50),
    request_key: id,
  }),
  companion_revoke: z.object({ id }),
  attachment_add: z.object({
    id,
    filename: note(255).min(1),
    path: note(500).min(1),
    content_type: z.enum(['image/webp', 'application/pdf']),
    size: z.number().int().positive().max(3000000),
    purpose: z.enum(['moodboard', 'message']),
  }),
  owner_transfer: z.object({ email: z.email().max(254), reason: note(2000).min(1) }),
  email_retry: z.object({ id }),
};
export const upgradeClientActions = [
  'brief_save',
  'brief_submit',
  'sample_reply',
  'charge_reply',
  'photo_progress',
  'companion_create',
  'companion_revoke',
] as const;
export type Attachment = {
  id: string;
  filename: string;
  content_type: string;
  size: number;
  purpose: string;
  message_id: string | null;
};
export type ChargeProposal = {
  id: string;
  title: string;
  amount: number;
  note: string;
  status: 'pending' | 'approved' | 'discussion' | 'void';
  version: number;
  response: string;
  created_at: string;
};
export type SampleRound = {
  version: number;
  proofs: string[];
  note: string;
  approved: boolean;
  body: string;
  annotations: z.infer<typeof annotation>[];
  created_at: string;
};
export type Companion = {
  id: string;
  name: string;
  groups: string[];
  expires_at: string;
  revoked_at: string | null;
  votes: { photo_id: string; count: number }[];
};
export type UpgradeDetail = {
  brief_version: number;
  brief_submitted_version: number | null;
  brief_approved_version: number | null;
  preferences: SessionPreferences;
  sample_required: boolean;
  sample_version: number;
  sample_status: 'disabled' | 'draft' | 'pending' | 'approved' | 'changes';
  sample_proofs: string[];
  sample_note: string;
  sample_rounds: SampleRound[];
  attachments: Attachment[];
  proposals: ChargeProposal[];
  draft_attachments?: Attachment[];
  progress: { photo_id: string; seen: boolean; uncertain: boolean }[];
  companions: Companion[];
  votes: { photo_id: string; count: number }[];
  owner_email?: string | null;
  email_outbox?: {
    id: string;
    category: string;
    status: string;
    attempts: number;
    last_error: string;
    created_at: string;
  }[];
};
export const emptyUpgrade = (): UpgradeDetail => ({
  brief_version: 0,
  brief_submitted_version: null,
  brief_approved_version: null,
  preferences: emptyPreferences(),
  sample_required: false,
  sample_version: 0,
  sample_status: 'disabled',
  sample_proofs: [],
  sample_note: '',
  sample_rounds: [],
  attachments: [],
  proposals: [],
  progress: [],
  companions: [],
  votes: [],
});
export type ClientAccount = {
  id: string;
  email: string;
  preferences: SessionPreferences;
  notifications: Record<string, boolean>;
  version: number;
};
export const emailCategories = {
  schedule: 'Lịch hẹn',
  selection: 'Hạn chọn ảnh',
  proofs: 'Bản duyệt',
  messages: 'Lời nhắn',
  delivery: 'Bàn giao & sao lưu',
  agreement: 'Thỏa thuận & chi phí',
} as const;
export function clientTasks(detail: BookingDetail) {
  const b = detail.booking,
    u = { ...emptyUpgrade(), ...detail.upgrade };
  if (b.status === 'cancelled') return [];
  const tasks: { id: string; title: string; tab: string; due?: string | null }[] = [];
  if (
    ['discussion', 'awaiting_deposit', 'confirmed'].includes(b.status) &&
    u.brief_submitted_version !== u.brief_version
  )
    tasks.push({ id: 'brief', title: 'Hoàn thiện và gửi brief buổi chụp', tab: 'prepare' });
  if (b.status === 'awaiting_deposit' && b.paid < b.quote.deposit)
    tasks.push({ id: 'deposit', title: 'Thanh toán cọc để giữ lịch', tab: 'payments' });
  if (u.proposals.some((p) => p.status === 'pending'))
    tasks.push({ id: 'charges', title: 'Phản hồi chi phí bổ sung', tab: 'payments' });
  if (b.status === 'selecting' && !b.selection_locked)
    tasks.push({
      id: 'selection',
      title: 'Chọn và chốt ảnh retouch',
      tab: 'photos',
      due: b.selection_due,
    });
  if (u.sample_required && u.sample_status === 'pending')
    tasks.push({ id: 'sample', title: 'Duyệt hướng retouch mẫu', tab: 'delivery' });
  if (b.status === 'delivered')
    tasks.push({ id: 'delivery', title: 'Kiểm tra và sao lưu ảnh bàn giao', tab: 'delivery' });
  if (detail.notifications.some((n) => !n.read_at && /lời nhắn/i.test(n.title)))
    tasks.push({ id: 'messages', title: 'Xem lời nhắn mới từ Melody', tab: 'messages' });
  return tasks;
}
