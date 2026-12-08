import type { Exposure } from '../exposure';
import type { PhotoMeta } from '../photo-size';
import type { pricing } from '../../content/pricing';
import type { StudioData } from './operations';
import type { UpgradeDetail } from './client-upgrade';
import type { PhotoExif } from '../exif';

export const statuses = [
  'discussion',
  'awaiting_deposit',
  'confirmed',
  'shot',
  'selecting',
  'retouching',
  'delivered',
  'completed',
  'cancelled',
] as const;
export type BookingStatus = (typeof statuses)[number];
export const statusLabels: Record<BookingStatus, string> = {
  discussion: 'Đang trao đổi',
  awaiting_deposit: 'Chờ cọc',
  confirmed: 'Đã xác nhận',
  shot: 'Đã chụp',
  selecting: 'Chờ chọn ảnh',
  retouching: 'Đang hậu kỳ',
  delivered: 'Đã bàn giao',
  completed: 'Hoàn tất',
  cancelled: 'Đã hủy',
};
export type Mode = 'fes' | 'studio' | 'outdoor';
export interface CatalogPackage {
  amount: number;
  solo: number;
  couple: number;
}
export interface PromotionContent {
  english?: Record<string, string>;
  drivePhotoDetails?: Record<string, { title: string; alt: string; credit: string }>;
  /** Size and dominant colour per public photo URL, filled by the server on save. */
  photoMeta?: Record<string, PhotoMeta>;
  /** Real capture settings per public photo URL (src/lib/exposure.ts), from EXIF or Drive. */
  photoExposure?: Record<string, Exposure>;
  about: {
    portrait: string;
    portraitAlt: string;
    story: string;
    approach: string;
    behindScenes: { id: string; url: string; alt: string; caption: string }[];
    setups: EquipmentSetup[];
  };
  gear: GearItem[];
  featuredProjectIds: string[];
  heroProjectIds: string[];
  demoPhotos: { url: string; alt: string }[];
  heroTitle: string;
  heroDescription: string;
  introduction: string;
  heroImage: string;
  heroFocal: { x: number; y: number };
  projects: PortfolioProject[];
  pricing: typeof pricing;
  catalog: Record<Mode, [CatalogPackage, CatalogPackage]>;
  extraRate: number;
  rules: { id: string; code: string; title: string; summary: string; items: string[] }[];
  essentials: string[];
  preparation: string[];
  faqs: {
    question: string;
    answer: string;
    topic?: 'prepare' | 'photos' | 'delivery';
    ruleId?: string;
  }[];
  portfolio: { url: string; title: string; alt: string; category: string; credit: string }[];
  quotes: { name: string; quote: string; context: string; sourceUrl?: string }[];
  banner: { text: string; start: string; end: string };
  settings: {
    facebook: string;
    instagram: string;
    zalo: string;
    bank: string;
    account: string;
    accountName: string;
    qrImage: string;
  };
}
export interface PortfolioProject {
  gearIds?: string[];
  comparisons: { id: string; before: string; after: string; alt: string; note: string }[];
  id: string;
  slug: string;
  title: string;
  category: string;
  mood: string;
  cover: string;
  focal: { x: number; y: number };
  story: string;
  preparation: string[];
  photos: { url: string; alt: string }[];
  feedback: { name: string; quote: string }[];
  recommended: Mode | '';
}
export interface GearItem {
  id: string;
  category: 'camera' | 'lens' | 'lighting' | 'accessory';
  name: string;
  image: string;
  description: string;
}
export interface EquipmentSetup {
  id: string;
  title: string;
  image: string;
  alt: string;
  caption: string;
  projectIds: string[];
  points: { id: string; gearId: string; x: number; y: number }[];
}
export interface PhotoProof {
  /** Studio only: full-resolution file on Google Drive, when one was uploaded. */
  original_path?: string | null;
  change_note: string;
  id: string;
  photo_id: string;
  version: number;
  created_at: string;
}
export interface Annotation {
  proofId: string;
  x: number;
  y: number;
  note: string;
}
export interface Quote {
  campaign?: {
    id: string;
    name: string;
    originalAmount: number;
    discount: number;
    bonusSolo: number;
    bonusCouple: number;
  };
  label: string;
  amount: number;
  deposit: number;
  solo: number;
  couple: number;
  extraRate: number;
  exclusions: string;
  rules: PromotionContent['rules'];
  revisionLimit: number;
}
export interface Booking {
  selection_note?: string;
  campaign_id?: string | null;
  source_post_id?: string | null;
  reminders_paused_until?: string | null;
  moodboard: Moodboard;
  favorites_version: number;
  session_note: string;
  session_checklist: string[];
  delivery_title: string;
  delivery_note: string;
  delivery_cover: string | null;
  id: string;
  code: string;
  customer_id: string;
  name: string;
  contact: string;
  channel: string;
  mode: Mode;
  people: number;
  concept: string;
  location: string;
  reference: string;
  status: BookingStatus;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  quote: Quote;
  extra_approved: number;
  paid: number;
  total: number;
  internal_notes?: string;
  checklist: string[];
  selection_locked: boolean;
  selection_version: number;
  album_published: boolean;
  selection_due: string | null;
  retouch_due: string | null;
  delivered_at: string | null;
  drive_url: string;
  reschedule_count: number;
  access_version?: number;
}
export interface Photo {
  group_name?: string;
  id: string;
  booking_id: string;
  filename: string;
  kind: 'solo' | 'couple';
  path: string;
  /** Studio only: full-resolution file on Google Drive, when one was uploaded. */
  original_path?: string | null;
  sort_order: number;
  /** Pixel size after orientation; null for photos uploaded before 4 Dec 2026. */
  width?: number | null;
  height?: number | null;
  taken_at?: string | null;
  exif?: PhotoExif;
  /** Percent from the left/top that a crop must keep in frame. */
  focal_x?: number;
  focal_y?: number;
  /** `#rrggbb`, measured on the preview; matte while loading, source of the adaptive accent. */
  dominant_color?: string | null;
  /** Studio only: culling marks, stripped from client reads. */
  pick?: 'none' | 'pick' | 'reject';
  rating?: number;
}
export interface Selection {
  photo_id: string;
  note: string;
}
export interface Message {
  reply_to?: string | null;
  id: string;
  booking_id: string;
  actor: string;
  body: string;
  created_at: string;
}
export interface Notification {
  id: string;
  booking_id: string;
  audience: string;
  title: string;
  created_at: string;
  read_at: string | null;
}
export interface Revision {
  id: string;
  booking_id: string;
  body: string;
  status: string;
  response: string;
  created_at: string;
  annotations: Annotation[];
}
export interface ChangeRequest {
  id: string;
  booking_id: string;
  kind: string;
  body: string;
  status: string;
  response: string;
  created_at: string;
}
export interface Payment {
  id: string;
  amount: number;
  kind: 'payment' | 'refund';
  note: string;
  created_at: string;
}
export interface Inquiry {
  source_post_id?: string | null;
  moodboard: Moodboard;
  id: string;
  name: string;
  contact: string;
  channel: string;
  mode: string;
  people: number;
  concept: string;
  preferred_date: string;
  location: string;
  reference: string;
  status: string;
  notes: string;
  created_at: string;
}
export interface BookingDetail {
  upgrade?: UpgradeDetail;
  operation_events?: {
    id: string;
    actor: string;
    action: string;
    details: Record<string, unknown>;
    created_at: string;
  }[];
  payment_notices: { id: string; status: string; reason: string; created_at: string }[];
  favorites: string[];
  retouch_tasks: RetouchTask[];
  consents: PhotoConsent[];
  feedback: DeliveryFeedback[];
  draft_scope: string;
  proofs: PhotoProof[];
  booking: Booking;
  photos: Photo[];
  selections: Selection[];
  messages: Message[];
  notifications: Notification[];
  revisions: Revision[];
  changes: ChangeRequest[];
  payments: Payment[];
  charges: {
    id: string;
    title: string;
    amount: number;
    note: string;
    status: 'active' | 'void';
    reason: string;
    created_at: string;
  }[];
}
export interface Moodboard {
  items: { key: string; url: string; title: string; alt: string; note: string }[];
  note: string;
}
export interface RetouchTask {
  photo_id: string;
  status: 'todo' | 'in_progress' | 'waiting' | 'done';
  note: string;
  version: number;
}
export interface PhotoConsent {
  id: string;
  proof_id: string;
  credit: string;
  status: 'pending' | 'approved' | 'declined' | 'withdrawal_pending' | 'withdrawn';
  version: number;
  response: string;
  created_at: string;
}
export interface DeliveryFeedback {
  id: string;
  body: string;
  response: string;
  created_at: string;
}
export interface InboxItem {
  id: string;
  kind: 'inquiry' | 'message' | 'payment' | 'change' | 'revision' | 'consent' | 'feedback';
  booking_id: string | null;
  name: string;
  title: string;
  created_at: string;
  href: string;
}
export interface ContentHistory {
  id: string;
  reason: string;
  actor: string;
  created_at: string;
  content?: PromotionContent;
}
export interface AdminOverview {
  studio?: StudioData;
  public_assets: {
    id: string;
    url: string;
    filename: string;
    credit: string;
    consent_id: string;
  }[];
  bookings: (Omit<Booking, 'quote'> & { quote: Omit<Quote, 'rules'> })[];
  inquiries: Inquiry[];
  customers: { id: string; name: string; contact: string; channel: string }[];
  blocks: { id: string; title: string; starts_at: string; ends_at: string }[];
  notifications: Notification[];
  payments: (Payment & { booking_id: string })[];
  audit: {
    id: string;
    actor: string;
    action: string;
    booking_id: string | null;
    created_at: string;
  }[];
  draft: PromotionContent | null;
  published: PromotionContent | null;
  content_version: number;
  draft_revision: number;
}
export const money = (value: number) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value);
export const dateTime = (value?: string | null) =>
  value
    ? new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(value))
    : 'Chưa chốt';
export const transitions: Record<BookingStatus, BookingStatus[]> = {
  discussion: ['awaiting_deposit', 'cancelled'],
  awaiting_deposit: ['discussion', 'confirmed', 'cancelled'],
  confirmed: ['shot', 'cancelled'],
  shot: ['selecting', 'cancelled'],
  selecting: ['retouching', 'cancelled'],
  retouching: ['delivered', 'cancelled'],
  delivered: ['retouching', 'completed'],
  completed: [],
  cancelled: [],
};
