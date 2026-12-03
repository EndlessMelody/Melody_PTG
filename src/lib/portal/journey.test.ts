import { beforeAll, afterAll, it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { defaultContent, makeQuote } from './defaults';
import type { BookingDetail, Booking } from './types';
import { bookingCalendar } from './calendar';
import { matchProof } from './proof-matching';
let db: PGlite;
const cmd = async (
  action: string,
  data: unknown = {},
  id: string | null = null,
  actor = 'admin:test',
) =>
  (
    await db.query<{ r: any }>('select melody_command($1,$2::jsonb,$3,$4::uuid) r', [
      action,
      JSON.stringify(data),
      actor,
      id,
    ])
  ).rows[0]!.r;
const detail = async (id: string, admin = true) =>
  (await db.query<{ r: BookingDetail }>("select melody_read('booking',$1,$2) r", [id, admin]))
    .rows[0]!.r;
const inbox = async (kind = '') =>
  (await db.query<{ r: any }>('select melody_inbox($1,0) r', [kind])).rows[0]!.r;
const create = async (request_id?: string) =>
  (
    await cmd('booking_create', {
      code: randomUUID(),
      name: 'Khách v3',
      contact: 'journey@example.test',
      channel: 'email',
      mode: 'studio',
      people: 1,
      concept: 'Story',
      location: 'HCM',
      reference: '',
      quote: makeQuote(defaultContent(), 'studio', 1),
      access_hash: 'test',
      request_id,
    })
  ).id as string;
const frame = async (id: string, name = 'IMG_001.JPG') =>
  (
    await cmd(
      'photo_add',
      { filename: name, path: `private/${randomUUID()}.webp`, kind: 'solo', sort_order: 0 },
      id,
    )
  ).id as string;
beforeAll(async () => {
  db = new PGlite({ extensions: { unaccent } });
  await db.exec('create role anon;create role authenticated;create role service_role bypassrls;');
  for (const file of [
    '202611280001_portal.sql',
    '202611280003_experience.sql',
    '202611280004_project_urls.sql',
    '202611280005_journey.sql',
  ])
    await db.exec(
      await readFile(new URL(`../../../supabase/migrations/${file}`, import.meta.url), 'utf8'),
    );
}, 30000);
afterAll(async () => {
  await db?.close();
});
it('carries a stable inquiry moodboard into the booking without mutating it on retry', async () => {
  const data = {
    name: 'Ý tưởng',
    contact: 'test@example.test',
    channel: 'email',
    mode: 'studio',
    people: 1,
    concept: 'Story',
    preferred_date: '',
    location: '',
    reference: '',
    request_key: randomUUID(),
    moodboard: {
      items: [
        {
          key: 'public:a',
          url: '/api/public/media/a.webp',
          title: 'Ảnh',
          alt: 'Ảnh',
          note: 'Ánh sáng',
        },
      ],
      note: 'Màu tím',
    },
  };
  const { id } = await cmd('request_create', data, null, 'public');
  await cmd(
    'request_create',
    { ...data, moodboard: { items: [], note: 'changed' } },
    null,
    'public',
  );
  const bid = await create(id);
  expect((await detail(bid)).booking.moodboard).toEqual(data.moodboard);
});
it('keeps favorites independent from fees/selections with CAS and scope checks', async () => {
  const id = await create(),
    p = await frame(id),
    foreign = await frame(await create());
  await db.query("update melody_bookings set status='selecting',album_published=true where id=$1", [
    id,
  ]);
  const before = (await detail(id)).booking.total;
  await cmd('favorites_save', { photos: [p], expected_version: 0 }, id, 'client');
  expect((await detail(id)).favorites).toEqual([p]);
  expect((await detail(id)).selections).toEqual([]);
  expect((await detail(id)).booking.total).toBe(before);
  await expect(
    cmd('favorites_save', { photos: [], expected_version: 0 }, id, 'client'),
  ).rejects.toThrow('VERSION_CONFLICT');
  await expect(
    cmd('favorites_save', { photos: [foreign], expected_version: 1 }, id, 'client'),
  ).rejects.toThrow('INVALID_PHOTO');
  await cmd(
    'selection_save',
    { selections: [{ photo_id: p, note: 'Direct retouch' }], expected_version: 0 },
    id,
    'client',
  );
  await cmd('selection_lock', { expected_version: 1 }, id, 'client');
  await expect(
    cmd('favorites_save', { photos: [], expected_version: 1 }, id, 'client'),
  ).rejects.toThrow('SELECTION_LOCKED');
  await cmd(
    'retouch_task_save',
    { photo_id: p, status: 'in_progress', note: 'Private retouch note', expected_version: 0 },
    id,
  );
  await expect(
    cmd(
      'retouch_task_save',
      { photo_id: p, status: 'done', note: 'stale', expected_version: 0 },
      id,
    ),
  ).rejects.toThrow('VERSION_CONFLICT');
  expect((await detail(id, false)).retouch_tasks).toEqual([]);
  expect(JSON.stringify(await detail(id, false))).not.toContain('Private retouch note');
  expect((await detail(id)).booking.total).toBe(before);
});
it('makes proof retries immutable and permissions exact to a proof version', async () => {
  const id = await create(),
    p = await frame(id);
  await db.query("update melody_bookings set status='selecting',album_published=true where id=$1", [
    id,
  ]);
  await cmd(
    'selection_save',
    { selections: [{ photo_id: p, note: '' }], expected_version: 0 },
    id,
    'client',
  );
  await cmd('selection_lock', { expected_version: 1 }, id, 'client');
  const input = {
    photo_id: p,
    path: 'private/v1.webp',
    request_key: randomUUID(),
    fingerprint: 'one',
    change_note: 'Skin tones',
  };
  const proof = await cmd('proof_add', input, id);
  expect((await cmd('proof_add', input, id)).id).toBe(proof.id);
  expect((await detail(id)).proofs).toHaveLength(1);
  await expect(cmd('proof_add', { ...input, fingerprint: 'two' }, id)).rejects.toThrow(
    'UPLOAD_CONFLICT',
  );
  expect((await detail(id, false)).proofs).toHaveLength(0);
  await db.query("update melody_bookings set status='delivered',delivered_at=now() where id=$1", [
    id,
  ]);
  await cmd(
    'consent_save',
    { proof_id: proof.id, credit: 'An', allow: true, expected_version: 0 },
    id,
    'client',
  );
  let consent = (await detail(id)).consents[0]!;
  await expect(
    cmd(
      'consent_resolve',
      { id: consent.id, expected_version: 0, status: 'approved', response: 'stale' },
      id,
    ),
  ).rejects.toThrow('VERSION_CONFLICT');
  await cmd(
    'consent_resolve',
    { id: consent.id, expected_version: consent.version, status: 'approved', response: 'Duyệt' },
    id,
  );
  consent = (await detail(id)).consents[0]!;
  const url = `/api/public/media/${randomUUID()}.webp`;
  await cmd(
    'public_asset_register',
    {
      id: randomUUID(),
      consent_id: consent.id,
      consent_version: consent.version,
      url,
      filename: 'public.webp',
    },
    id,
  );
  let content = defaultContent();
  content.heroImage = url;
  let version = (await db.query<{ v: number }>('select draft_revision v from melody_content'))
    .rows[0]!.v;
  await cmd('content_save', { content, expected_version: version });
  await cmd('content_publish', { content, expected_version: version + 1 });
  await cmd(
    'consent_save',
    { proof_id: proof.id, credit: 'An', allow: false, expected_version: consent.version },
    id,
    'client',
  );
  consent = (await detail(id)).consents[0]!;
  expect(consent.status).toBe('withdrawal_pending');
  await expect(cmd('content_publish', { content, expected_version: version + 1 })).rejects.toThrow(
    'CONSENT_REQUIRED',
  );
  await expect(
    cmd(
      'consent_resolve',
      { id: consent.id, expected_version: consent.version, status: 'withdrawn', response: 'Gỡ' },
      id,
    ),
  ).rejects.toThrow('PUBLICATION_IN_USE');
  content.heroImage = '';
  await cmd('content_save', { content, expected_version: version + 1 });
  await cmd('content_publish', { content, expected_version: version + 2 });
  await cmd(
    'consent_resolve',
    { id: consent.id, expected_version: consent.version, status: 'withdrawn', response: 'Đã gỡ' },
    id,
  );
  await db.query("update melody_bookings set status='retouching' where id=$1", [id]);
  const v2 = await cmd(
    'proof_add',
    { ...input, request_key: randomUUID(), fingerprint: 'two', path: 'private/v2.webp' },
    id,
  );
  const client = await detail(id, false);
  expect(client.proofs).toHaveLength(2);
  expect(client.proofs[0]!.change_note).toBe('Skin tones');
  expect(client.consents.some((c) => c.proof_id === v2.id)).toBe(false);
  expect(JSON.stringify(client.proofs)).not.toMatch(/private\/|fingerprint|request_key/);
});
it('keeps pending inbox separate from notification reads and resolves canonical sources', async () => {
  const id = await create();
  await cmd('message', { body: 'Hello' }, id, 'client');
  await cmd('payment_notice', {}, id, 'client');
  await cmd('payment_notice', {}, id, 'client');
  let items = (await inbox()).items;
  expect(items.some((i: any) => i.kind === 'message' && i.booking_id === id)).toBe(true);
  expect(items.filter((i: any) => i.kind === 'payment' && i.booking_id === id)).toHaveLength(1);
  await cmd('notifications_read', {});
  expect((await inbox('message')).items.some((i: any) => i.booking_id === id)).toBe(true);
  await cmd('message_resolve', { note: 'Đã trả lời qua Zalo' }, id);
  expect((await inbox('message')).items.some((i: any) => i.booking_id === id)).toBe(false);
  const n = (await detail(id)).payment_notices[0]!;
  await cmd(
    'payment_notice_resolve',
    { id: n.id, payment_id: null, reason: 'Chưa thấy giao dịch' },
    id,
  );
  expect((await inbox('payment')).items.some((i: any) => i.booking_id === id)).toBe(false);
  await db.query('update melody_bookings set delivered_at=now() where id=$1', [id]);
  const data = { body: 'Cảm ơn', request_key: randomUUID() };
  await cmd('feedback_create', data, id, 'client');
  await cmd('feedback_create', data, id, 'client');
  let d = await detail(id);
  expect(d.feedback).toHaveLength(1);
  expect((await inbox('feedback')).items.some((i: any) => i.booking_id === id)).toBe(true);
  await cmd('feedback_resolve', { id: d.feedback[0]!.id, response: 'Cảm ơn bạn' }, id);
  expect((await inbox('feedback')).items.some((i: any) => i.booking_id === id)).toBe(false);
});
it('restores history into a new draft, keeps permanent slugs and bounds retention', async () => {
  const content = defaultContent(),
    pid = randomUUID(),
    project = {
      id: pid,
      slug: 'old-draft',
      title: 'Story',
      category: 'Portrait',
      mood: '',
      cover: `/api/public/media/${randomUUID()}.webp`,
      focal: { x: 50, y: 50 },
      story: 'Story',
      preparation: [],
      photos: [],
      comparisons: [],
      feedback: [],
      recommended: '' as const,
    };
  content.projects = [project];
  let v = (await db.query<{ v: number }>('select draft_revision v from melody_content')).rows[0]!.v;
  await cmd('content_save', { content, expected_version: v++ });
  await cmd('content_publish', { content, expected_version: v });
  let history = (await db.query<{ r: any }>('select melody_history(null,0) r')).rows[0]!.r;
  const snapshot = history.items[0].id;
  // Simulate a pre-publication draft URL; registry is authoritative during restore.
  await db.query(
    "update melody_content_history set content=jsonb_set(content,'{projects,0,slug}','\"unpublished-slug\"') where id=$1",
    [snapshot],
  );
  content.heroTitle = 'New current headline';
  await cmd('content_save', { content, expected_version: v++ });
  await expect(cmd('content_restore', { id: snapshot, expected_version: v - 1 })).rejects.toThrow(
    'VERSION_CONFLICT',
  );
  await cmd('content_restore', { id: snapshot, expected_version: v });
  const restored = (await db.query<{ r: any }>("select melody_read('overview',null,true) r"))
    .rows[0]!.r;
  expect(restored.draft.projects[0].slug).toBe('old-draft');
  expect(restored.draft.heroTitle).not.toBe('New current headline');
  expect(restored.draft_revision).toBe(v + 1);
  for (let i = 0; i < 55; i++) await db.query("select melody_snapshot('{}','test','admin:test')");
  expect(
    (await db.query<{ n: number }>('select count(*)::int n from melody_content_history')).rows[0]!
      .n,
  ).toBe(50);
  const expired = randomUUID();
  await db.query(
    "insert into melody_content_history(id,content,reason,actor,created_at) values($1,'{}','test','admin:test',now()-interval '91 days')",
    [expired],
  );
  expect(
    (await db.query<{ r: unknown }>('select melody_history($1,0) r', [expired])).rows[0]!.r,
  ).toBeNull();
  await expect(cmd('content_restore', { id: expired, expected_version: v + 1 })).rejects.toThrow(
    'NOT_FOUND',
  );
  await db.exec('set role anon');
  for (const fn of [
    'melody_history(null,0)',
    "melody_inbox('',0)",
    "melody_command_v2('content_publish','{}','admin:test',null)",
  ])
    await expect(db.query(`select ${fn}`)).rejects.toThrow('permission denied');
  await db.exec('reset role');
});
it('matches exact filenames without guessing and emits escaped, folded calendar events', () => {
  const photos = [
    { id: 'one', filename: 'IMG_001.JPG' },
    { id: 'two', filename: 'IMG_002.jpg' },
  ];
  expect(matchProof('img_001.webp', photos)).toBe('one');
  expect(matchProof('IMG_001-edited.jpg', photos)).toBe('');
  expect(matchProof('img_001.png', [...photos, { id: 'three', filename: 'img_001.png' }])).toBe('');
  const text = bookingCalendar({
    id: 'test',
    reschedule_count: 2,
    starts_at: '2027-01-01T03:00:00Z',
    ends_at: '2027-01-01T04:00:00Z',
    concept: 'Ảnh đẹp'.repeat(30),
    location: 'HCM, Quận 1; studio',
    session_note: 'Dòng 1\nDòng 2',
  } as Booking);
  expect(text).toContain('DTSTART:20270101T030000Z');
  expect(text).toContain('SEQUENCE:2');
  expect(text).toContain('HCM\\, Quận 1\\; studio');
  expect(text).toContain('Dòng 1\\nDòng 2');
  for (const line of text.split('\r\n'))
    expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
});
