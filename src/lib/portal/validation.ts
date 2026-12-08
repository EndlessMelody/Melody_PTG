import { z } from 'zod';
import { statuses } from './types';
import { upgradeSchemas, upgradeClientActions } from './client-upgrade';
import {
  campaignConfigSchema,
  expenseSchema,
  facebookPostSchema,
  postStatsSchema,
} from './operations';
const text = (max = 2000) => z.string().trim().max(max);
const required = (max = 180) => text(max).min(1, 'Vui lòng điền đủ thông tin.');
const cash = z.number().int().min(0).max(1000000000);
const date = z.iso.datetime({ offset: true }).nullable();
const id = z.uuid();
export const safeUrl = z
  .string()
  .max(2000)
  .refine((v) => {
    if (!v) return true;
    try {
      const u = new URL(v);
      return u.protocol === 'https:' && !u.username && !u.password;
    } catch {
      return false;
    }
  }, 'Liên kết phải bắt đầu bằng https://.');
const photoUrl = z
  .string()
  .max(2000)
  .refine(
    (v) =>
      !v ||
      /^\/api\/public\/media\/[a-f0-9-]+\.webp$/.test(v) ||
      /^\/api\/public\/drive\/media\/[\w-]{10,200}\.webp$/.test(v),
    'Hãy upload ảnh từ thư viện quản trị.',
  );
const person = {
  name: required(),
  contact: required(300),
  channel: z.enum(['facebook', 'instagram', 'zalo', 'email', 'phone']),
};
export const moodboardInput = z
  .object({
    items: z
      .array(z.object({ key: text(300).min(1), note: text(500) }))
      .max(8)
      .refine((a) => new Set(a.map((i) => i.key)).size === a.length),
    note: text(1400),
  })
  .default({ items: [], note: '' });
export const inquirySchema = z.object({
  ...person,
  mode: z.enum(['', 'fes', 'studio', 'outdoor']),
  people: z.number().int().min(1).max(2),
  concept: text(),
  preferred_date: text(150),
  location: text(300),
  reference: safeUrl,
  website: text(200).default(''), // Honeypot. Never store it.
  request_key: z.uuid(),
  moodboard: moodboardInput,
});
const pkg = z.object({
  name: required(),
  price: required(40),
  meta: text(200),
  description: required(2000),
  summary: text(400).optional(),
});
const group = z.object({
  label: required(),
  code: required(),
  eyebrow: required(),
  setting: required(),
  accent: z.enum(['event', 'studio', 'outdoor']),
  intro: required(3000),
  packages: z.array(pkg).length(3),
  notes: z.array(required()).min(1).max(20),
});
const allowance = z.object({
  amount: cash.positive(),
  solo: z.number().int().min(0).max(2000),
  couple: z.number().int().min(0).max(2000),
});
const rule = z.object({
  id: z.enum(['booking', 'prepare', 'capture', 'retouch', 'delivery']),
  code: required(20),
  title: required(),
  summary: required(500),
  items: z.array(required(5000)).min(1).max(100),
});
const focal = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) });
const version = z.number().int().min(0);
const makeContentSchema = (required: (max?: number) => z.ZodString, draft = false) => {
  const draftRule = rule.extend({
    title: text(180),
    summary: text(500),
    items: z.array(text(5000)).min(1).max(100),
  });
  const draftGroup = group.extend({
    label: text(180),
    code: text(180),
    eyebrow: text(180),
    setting: text(180),
    intro: text(3000),
    notes: z.array(text(180)).min(1).max(20),
    packages: z
      .array(pkg.extend({ name: text(180), price: text(40), description: text(2000) }))
      .length(3),
  });
  const catalogItem = draft ? allowance.extend({ amount: cash }) : allowance;
  return z
    .object({
      english: z.record(z.string().min(1).max(10000), z.string().max(10000)).default({}),
      // Size and dominant colour of each public photo, filled by the server on save.
      photoMeta: z
        .record(
          z.string().regex(/^\/api\/public\/(?:drive\/)?media\/[\w-]+\.webp$/),
          z.object({
            w: z.number().int().min(1).max(20000),
            h: z.number().int().min(1).max(20000),
            c: z.string().regex(/^#[0-9a-f]{6}$/),
          }),
        )
        .default({}),
      // Real capture settings per public photo (EXIF read on upload, or Drive's reading).
      photoExposure: z
        .record(
          z.string().regex(/^\/api\/public\/(?:drive\/)?media\/[\w-]+\.webp$/),
          z.object({
            aperture: z.number().positive().max(64).optional(),
            exposure_time: z.number().positive().max(3600).optional(),
            iso: z.number().positive().max(409600).optional(),
            focal_length: z.number().positive().max(2000).optional(),
            lens: z.string().max(120).optional(),
            model: z.string().max(120).optional(),
          }),
        )
        .default({}),
      drivePhotoDetails: z
        .record(
          z.string().regex(/^[\w-]{10,200}$/),
          z.object({ title: text(200), alt: text(600), credit: text(200) }),
        )
        .default({}),
      featuredProjectIds: z
        .array(id)
        .max(6)
        .default([])
        .refine((a) => new Set(a).size === a.length),
      heroProjectIds: z
        .array(id)
        .max(5)
        .default([])
        .refine((a) => new Set(a).size === a.length, 'Bộ ảnh hero bị trùng.'),
      demoPhotos: z
        .array(z.object({ url: photoUrl.min(1), alt: required(600) }))
        .max(12)
        .default([]),
      heroTitle: required(200),
      heroDescription: required(1500),
      introduction: required(5000),
      about: z
        .object({
          portrait: photoUrl.default(''),
          portraitAlt: text(600).default(''),
          story: text(10000).default(''),
          approach: text(5000).default(''),
          behindScenes: z
            .array(
              z.object({
                id,
                url: draft ? photoUrl : photoUrl.min(1),
                alt: required(600),
                caption: text(1000),
              }),
            )
            .max(12)
            .default([]),
          setups: z
            .array(
              z.object({
                id,
                title: required(200),
                image: draft ? photoUrl : photoUrl.min(1),
                alt: required(600),
                caption: text(2000),
                projectIds: z.array(id).max(40).default([]),
                points: z
                  .array(
                    z.object({
                      id,
                      gearId: id,
                      x: z.number().min(0).max(100),
                      y: z.number().min(0).max(100),
                    }),
                  )
                  .max(8)
                  .default([]),
              }),
            )
            .max(6)
            .default([]),
        })
        .prefault({})
        .refine((a) => draft || !a.portrait || !!a.portraitAlt, {
          path: ['portraitAlt'],
          message: 'Hãy mô tả ảnh chân dung.',
        }),
      gear: z
        .array(
          z.object({
            id,
            category: z.enum(['camera', 'lens', 'lighting', 'accessory']),
            name: required(200),
            image: photoUrl,
            description: required(2000),
          }),
        )
        .max(40)
        .default([])
        .refine(
          (items) => new Set(items.map((g) => g.id)).size === items.length,
          'Thiết bị bị trùng mã.',
        ),
      heroImage: photoUrl,
      heroFocal: focal.default({ x: 50, y: 50 }),
      projects: z
        .array(
          z.object({
            comparisons: z
              .array(
                z.object({
                  id,
                  before: draft ? photoUrl : photoUrl.min(1),
                  after: draft ? photoUrl : photoUrl.min(1),
                  alt: required(600),
                  note: text(2000),
                }),
              )
              .max(8)
              .default([]),
            id: z.uuid(),
            gearIds: z
              .array(id)
              .max(40)
              .default([])
              .refine((ids) => new Set(ids).size === ids.length, 'Thiết bị bị chọn trùng.'),
            slug: z
              .string()
              .max(100)
              .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
            title: required(200),
            category: required(60),
            mood: text(100),
            cover: draft ? photoUrl : photoUrl.min(1),
            focal,
            story: required(10000),
            preparation: z.array(text(1000)).max(30),
            photos: z.array(z.object({ url: photoUrl.min(1), alt: required(600) })).max(100),
            feedback: z.array(z.object({ name: required(), quote: required(3000) })).max(20),
            recommended: z.enum(['', 'fes', 'studio', 'outdoor']),
          }),
        )
        .max(40)
        .default([])
        .refine(
          (projects) =>
            new Set(projects.map((p) => p.slug)).size === projects.length &&
            new Set(projects.map((p) => p.id)).size === projects.length,
          'Mỗi bộ ảnh cần một đường dẫn riêng.',
        ),
      pricing: z.object({
        fes: draft ? draftGroup : group,
        studio: draft ? draftGroup : group,
        outdoor: draft ? draftGroup : group,
      }),
      catalog: z.object({
        fes: z.tuple([catalogItem, catalogItem]),
        studio: z.tuple([catalogItem, catalogItem]),
        outdoor: z.tuple([catalogItem, catalogItem]),
      }),
      extraRate: cash,
      rules: z
        .array(draft ? draftRule : rule)
        .length(5)
        .refine((a) => new Set(a.map((x) => x.id)).size === 5),
      essentials: draft ? z.array(text()).max(30) : z.array(required()).length(5),
      preparation: z.array(required()).min(1).max(30),
      faqs: z
        .array(
          z.object({
            question: required(400),
            answer: required(5000),
            topic: z.enum(['prepare', 'photos', 'delivery']).optional(),
            ruleId: z.enum(['booking', 'prepare', 'capture', 'retouch', 'delivery']).optional(),
          }),
        )
        .min(1)
        .max(60),
      portfolio: z
        .array(
          z.object({
            url: photoUrl.min(1),
            title: required(),
            alt: required(600),
            category: required(60),
            credit: text(400),
          }),
        )
        .max(100),
      quotes: z
        .array(
          z.object({
            name: required(),
            quote: required(3000),
            context: text(500),
            sourceUrl: (draft ? text(2000) : safeUrl).optional(),
          }),
        )
        .max(20),
      banner: z
        .object({ text: text(400), start: z.string().max(40), end: z.string().max(40) })
        .refine(
          (b) =>
            draft ||
            !b.text ||
            (!!b.start &&
              !!b.end &&
              Number.isFinite(Date.parse(b.start)) &&
              Date.parse(b.end) > Date.parse(b.start)),
          'Banner cần khoảng ngày hợp lệ.',
        ),
      settings: z.object({
        facebook: draft ? text(2000) : safeUrl,
        instagram: draft ? text(2000) : safeUrl,
        zalo: draft ? text(2000) : safeUrl,
        bank: text(150),
        account: text(100),
        accountName: text(150),
        qrImage: photoUrl,
      }),
    })
    .refine(
      (content) =>
        draft ||
        content.featuredProjectIds.every((id) => content.projects.some((p) => p.id === id)),
      { path: ['featuredProjectIds'], message: 'Bộ ảnh nổi bật phải có trong danh sách project.' },
    )
    .refine(
      (content) =>
        draft || content.heroProjectIds.every((id) => content.projects.some((p) => p.id === id)),
      {
        path: ['heroProjectIds'],
        message: 'Bộ ảnh hero phải có trong Portfolio.',
      },
    );
};
export const contentSchema = makeContentSchema(required);
export const contentDraftSchema = makeContentSchema((max = 180) => text(max), true);
export const quoteSchema = z
  .object({
    label: required(300),
    amount: cash.positive(),
    deposit: cash.positive(),
    solo: z.number().int().min(0).max(2000),
    couple: z.number().int().min(0).max(2000),
    extraRate: cash,
    exclusions: text(5000),
    rules: z.array(rule).length(5),
    revisionLimit: z.number().int().min(0).max(2),
  })
  .refine((q) => q.deposit <= q.amount, 'Cọc không được vượt giá trị gói.');
export const commandSchemas = {
  ...upgradeSchemas,
  campaign_save: z.object({
    id: id.optional(),
    expected_version: version,
    config: campaignConfigSchema,
  }),
  campaign_publish: z.object({ id, expected_version: version }),
  campaign_pause: z.object({ id, expected_version: version }),
  expense_save: z.object({ id: id.optional(), expected_version: version, expense: expenseSchema }),
  expense_void: z.object({ id, expected_version: version, reason: required(1000) }),
  facebook_save: z.object({
    id: id.optional(),
    expected_version: version,
    post: facebookPostSchema,
  }),
  facebook_archive: z.object({ id, expected_version: version, archived: z.boolean() }),
  facebook_stats: z.object({ id, request_key: id, stats: postStatsSchema }),
  reminder_settings: z.object({ enabled: z.boolean(), expected_version: version }),
  booking_reminders: z.object({ paused_until: date }),
  favorites_save: z.object({
    expected_version: version,
    photos: z
      .array(id)
      .max(2000)
      .refine((a) => new Set(a).size === a.length),
  }),
  retouch_task_save: z.object({
    photo_id: id,
    status: z.enum(['todo', 'in_progress', 'waiting', 'done']),
    note: text(5000),
    expected_version: version,
  }),
  session_update: z.object({ note: text(3000), checklist: z.array(text(500)).max(10) }),
  delivery_presentation: z.object({ title: text(200), note: text(3000), cover: id.nullable() }),
  feedback_create: z.object({ body: required(2000), request_key: id }),
  feedback_resolve: z.object({ id, response: required(3000) }),
  consent_save: z.object({
    proof_id: id,
    credit: text(180),
    allow: z.boolean(),
    expected_version: version,
  }),
  consent_resolve: z.object({
    id,
    expected_version: version,
    status: z.enum(['approved', 'declined', 'withdrawn']),
    response: required(3000),
  }),
  message_resolve: z.object({ note: required(1000) }),
  payment_notice_resolve: z.object({ id, payment_id: id.nullable(), reason: required(1000) }),
  content_restore: z.object({ id, expected_version: version }),
  content_save: z.object({ content: contentDraftSchema, expected_version: version }),
  content_publish: z.object({ expected_version: version }),
  request_update: z.object({
    source_post_id: id.nullable().optional(),
    id,
    status: z.enum(['new', 'contacted', 'closed']),
    notes: text(10000),
  }),
  booking_create: z.object({
    // Existing customer identity is validated here as well as on new records.
    ...person,
    mode: z.enum(['fes', 'studio', 'outdoor']),
    people: z.number().int().min(1).max(2),
    concept: text(),
    location: text(300),
    reference: safeUrl,
    request_id: id.optional(),
    customer_id: id.optional(),
    depositPercent: z.union([z.literal(25), z.literal(50), z.literal(60)]),
    campaign_id: id.optional(),
    source_post_id: id.optional(),
  }),
  booking_update: z
    .object({
      concept: text(),
      location: text(300),
      reference: safeUrl,
      internal_notes: text(10000),
      starts_at: date,
      ends_at: date,
      retouch_due: date,
    })
    .refine(
      (d) =>
        (!d.starts_at && !d.ends_at) ||
        (!!d.starts_at && !!d.ends_at && Date.parse(d.ends_at) > Date.parse(d.starts_at)),
      'Khoảng thời gian không hợp lệ.',
    ),
  quote_update: z.object({ quote: quoteSchema }),
  booking_status: z.object({ status: z.enum(statuses) }),
  payment_create: z.object({
    amount: cash.positive(),
    kind: z.enum(['payment', 'refund']),
    note: required(1000),
    request_key: id,
  }),
  payment_notice: z.object({}),
  customer_update: z.object({ id, ...person }),
  charge_add: z.object({
    title: required(300),
    amount: cash.positive(),
    note: required(2000),
    request_key: id,
  }),
  charge_void: z.object({ id, reason: required(2000) }),
  access_rotate: z.object({}),
  photo_add: z.object({
    filename: required(255),
    path: required(500),
    kind: z.enum(['solo', 'couple']),
    sort_order: z.number().int().min(0),
  }),
  photo_remove: z.object({ id }),
  photo_cull: z
    .object({
      id,
      pick: z.enum(['none', 'pick', 'reject']).optional(),
      rating: z.number().int().min(0).max(5).optional(),
    })
    .refine((v) => v.pick !== undefined || v.rating !== undefined),
  photo_focal: z.object({
    id,
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
  }),
  photo_update: z.object({
    id,
    kind: z.enum(['solo', 'couple']),
    sort_order: z.number().int().min(0).max(100000),
  }),
  album_publish: z.object({}),
  selection_save: z.object({
    note: text(3000).optional(),
    expected_version: version,
    selections: z.array(z.object({ photo_id: id, note: text(1000) })).max(2000),
  }),
  selection_lock: z.object({ expected_version: version, expected_total: cash.optional() }),
  selection_reopen: z.object({}),
  extra_approve: z.object({}),
  checklist: z.object({ checklist: z.array(text(500)).max(40) }),
  message: z.object({
    body: required(5000),
    reply_to: id.nullable().optional(),
    attachments: z
      .array(id)
      .max(5)
      .refine((a) => new Set(a).size === a.length)
      .default([]),
  }),
  revision_create: z.object({
    body: required(10000),
    annotations: z
      .array(
        z.object({
          proofId: id,
          x: z.number().min(0).max(1),
          y: z.number().min(0).max(1),
          note: required(1000),
        }),
      )
      .max(100)
      .default([]),
  }),
  revision_resolve: z.object({
    id,
    status: z.enum(['done', 'rejected']),
    response: required(5000),
  }),
  delivery_update: z.object({
    drive_url: safeUrl.min(1).refine((v) => {
      try {
        return new URL(v).hostname === 'drive.google.com';
      } catch {
        return false;
      }
    }, 'Dùng link Google Drive đã kiểm tra quyền chia sẻ.'),
  }),
  change_create: z.object({ kind: z.enum(['reschedule', 'cancel']), body: required(5000) }),
  change_resolve: z.object({
    id,
    status: z.enum(['accepted', 'rejected']),
    response: required(5000),
    starts_at: date.optional(),
    ends_at: date.optional(),
  }),
  block_create: z
    .object({
      title: required(300),
      starts_at: z.iso.datetime({ offset: true }),
      ends_at: z.iso.datetime({ offset: true }),
    })
    .refine((d) => Date.parse(d.ends_at) > Date.parse(d.starts_at)),
  block_remove: z.object({ id }),
  notifications_read: z.object({}),
};
export type Action = keyof typeof commandSchemas;
export const clientActions: Action[] = [
  ...upgradeClientActions,
  'favorites_save',
  'feedback_create',
  'consent_save',
  'message',
  'checklist',
  'selection_save',
  'selection_lock',
  'revision_create',
  'change_create',
  'payment_notice',
  'notifications_read',
];
export const globalActions: Action[] = [
  'campaign_save',
  'campaign_publish',
  'campaign_pause',
  'expense_save',
  'expense_void',
  'facebook_save',
  'facebook_archive',
  'facebook_stats',
  'reminder_settings',
  'content_restore',
  'customer_update',
  'content_save',
  'content_publish',
  'request_update',
  'booking_create',
  'block_create',
  'block_remove',
  'notifications_read',
];

/** Photo metadata read in the browser at upload time (see src/lib/exif.ts). */
const exifText = z.string().trim().min(1).max(80);
const positive = (max: number) => z.number().positive().max(max);
export const photoExifSchema = z
  .object({
    make: exifText,
    model: exifText,
    lens: exifText,
    focal_length: positive(5000),
    focal_length_35mm: z.number().int().positive().max(5000),
    aperture: positive(128),
    exposure_time: positive(3600),
    iso: z.number().int().positive().max(10000000),
  })
  .partial()
  .strip();
export const photoUploadMetaSchema = z.object({
  width: z.number().int().min(1).max(100000),
  height: z.number().int().min(1).max(100000),
  taken_at: z.iso.datetime({ offset: true }).optional(),
  exif: photoExifSchema.default({}),
});
export type PhotoUploadMeta = z.infer<typeof photoUploadMetaSchema>;
