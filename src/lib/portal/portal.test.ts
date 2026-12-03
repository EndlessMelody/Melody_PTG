import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { defaultContent, makeQuote } from './defaults';
import {
  contentSchema,
  contentDraftSchema,
  inquirySchema,
  quoteSchema,
  commandSchemas,
} from './validation';
import { hashAccess, verifyAccess } from '../server/auth';

describe('Portal inputs and secrets', () => {
  it('imports the current prices, allowances and terms without changing them', () => {
    const c = contentSchema.parse(defaultContent());
    expect(makeQuote(c, 'outdoor', 2)).toMatchObject({
      amount: 1000000,
      solo: 20,
      couple: 8,
      revisionLimit: 2,
    });
    expect(makeQuote(c, 'fes', 1)).toMatchObject({ deposit: 75000, solo: 4 });
    expect(c.rules[0]!.items.join(' ')).toContain('25% hoặc 60%');
  });
  it('rejects unsafe URLs, missing contact, and impossible quotes', () => {
    expect(commandSchemas.delivery_update.safeParse({ drive_url: 'not-a-url' }).success).toBe(
      false,
    );
    expect(
      inquirySchema.safeParse({
        name: 'An',
        contact: '',
        channel: 'email',
        mode: '',
        people: 1,
        concept: '',
        preferred_date: '',
        location: '',
        reference: 'javascript:alert(1)',
        request_key: randomUUID(),
      }).success,
    ).toBe(false);
    expect(
      quoteSchema.safeParse({ ...makeQuote(defaultContent(), 'fes', 1), deposit: 9999999 }).success,
    ).toBe(false);
    const c = defaultContent();
    c.heroImage = 'https://untrusted.example/image';
    expect(contentSchema.safeParse(c).success).toBe(false);
  });
  it('hashes access codes with a random salt and verifies without plaintext storage', async () => {
    const a = await hashAccess('private-code');
    const b = await hashAccess('private-code');
    expect(a).not.toBe(b);
    expect(a).not.toContain('private-code');
    expect(await verifyAccess('private-code', a)).toBe(true);
    expect(await verifyAccess('wrong', a)).toBe(false);
  });
});

describe('Postgres portal transactions', () => {
  let db: PGlite;
  let bid: string;
  let other: string;
  let photo: string;
  const quote = makeQuote(defaultContent(), 'studio', 1);
  async function command(
    action: string,
    data: unknown = {},
    id: string | null = bid,
    actor = 'admin:test',
  ) {
    if (
      ['selection_save', 'selection_lock', 'content_save', 'content_publish'].includes(action) &&
      !Object.hasOwn(data as object, 'expected_version')
    ) {
      const version = action.startsWith('content_')
        ? (
            await db.query<{ version: number }>(
              'select draft_revision as version from melody_content',
            )
          ).rows[0]!.version
        : (await detail(true, id!)).booking.selection_version;
      data = { ...(data as object), expected_version: version };
    }
    return (
      await db.query<{ result: Record<string, unknown> }>(
        'select melody_command($1,$2::jsonb,$3,$4::uuid) as result',
        [action, JSON.stringify(data), actor, id],
      )
    ).rows[0]!.result;
  }
  async function detail(admin = true, id = bid) {
    return (
      await db.query<{ result: import('./types').BookingDetail }>(
        "select melody_read('booking',$1::uuid,$2) as result",
        [id, admin],
      )
    ).rows[0]!.result;
  }
  async function create(code: string) {
    const r = await command(
      'booking_create',
      {
        code,
        name: 'Khách thử',
        contact: 'test@example.com',
        channel: 'email',
        mode: 'studio',
        people: 1,
        concept: 'Test',
        location: 'HCM',
        reference: '',
        quote,
        access_hash: 'test-hash',
      },
      null,
    );
    return r.id as string;
  }
  beforeAll(async () => {
    db = new PGlite({ extensions: { unaccent } });
    await db.exec('create role anon;create role authenticated;create role service_role bypassrls;');
    await db.exec(
      await readFile(
        new URL('../../../supabase/migrations/202611280001_portal.sql', import.meta.url),
        'utf8',
      ),
    );
    bid = await create('MEL-TEST-A');
    other = await create('MEL-TEST-B');
    await db.exec(
      await readFile(
        new URL('../../../supabase/migrations/202611280003_experience.sql', import.meta.url),
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        new URL('../../../supabase/migrations/202611280004_project_urls.sql', import.meta.url),
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        new URL('../../../supabase/migrations/202611280005_journey.sql', import.meta.url),
        'utf8',
      ),
    );
    expect((await detail()).booking.code).toBe('MEL-TEST-A');
    expect((await detail()).booking.selection_version).toBe(0);
  }, 30000);
  afterAll(async () => {
    await db?.close();
  });
  it('requires a deposit and blocks overlapping confirmed bookings', async () => {
    const overview = (
      await db.query<{ result: import('./types').AdminOverview }>(
        "select melody_read('overview',null,true) as result",
      )
    ).rows[0]!.result;
    expect(overview.bookings[0]!.quote).not.toHaveProperty('rules');
    const fields = {
      concept: 'Test',
      location: 'HCM',
      reference: '',
      internal_notes: 'private',
      starts_at: '2027-01-10T03:00:00Z',
      ends_at: '2027-01-10T05:00:00Z',
      retouch_due: null,
    };
    await command('booking_update', fields);
    await command('booking_status', { status: 'awaiting_deposit' });
    await expect(command('booking_status', { status: 'confirmed' })).rejects.toThrow(
      'DEPOSIT_REQUIRED',
    );
    const key = randomUUID();
    await command('payment_create', {
      amount: 125000,
      kind: 'payment',
      note: 'Bank ref',
      request_key: key,
    });
    await command('payment_create', {
      amount: 125000,
      kind: 'payment',
      note: 'Bank ref',
      request_key: key,
    });
    expect((await detail()).booking.paid).toBe(125000);
    await command('booking_status', { status: 'confirmed' });
    await command('booking_update', fields, other);
    await command('booking_status', { status: 'awaiting_deposit' }, other);
    await command(
      'payment_create',
      { amount: 125000, kind: 'payment', note: 'Other ref', request_key: randomUUID() },
      other,
    );
    await expect(command('booking_status', { status: 'confirmed' }, other)).rejects.toThrow(
      'SCHEDULE_CONFLICT',
    );
    await expect(
      command(
        'block_create',
        { title: 'Busy', starts_at: fields.starts_at, ends_at: fields.ends_at },
        null,
      ),
    ).rejects.toThrow('SCHEDULE_CONFLICT');
    await expect(command('quote_update', { quote: { ...quote, amount: 900000 } })).rejects.toThrow(
      'QUOTE_FROZEN',
    );
    await expect(
      command('payment_create', {
        amount: 125001,
        kind: 'refund',
        note: 'Too much',
        request_key: randomUUID(),
      }),
    ).rejects.toThrow('REFUND_EXCEEDS_PAID');
  });
  it('separates private data, unpublished albums, and selections across bookings', async () => {
    await command('delivery_update', { drive_url: 'https://drive.google.com/file/d/test/view' });
    const client = await detail(false);
    expect(client.booking).not.toHaveProperty('internal_notes');
    expect(client.booking).not.toHaveProperty('access_hash');
    expect(client.booking.drive_url).toBe('');
    const r = await command('photo_add', {
      filename: 'frame-01.jpg',
      path: 'private/test.webp',
      kind: 'solo',
      sort_order: 0,
    });
    photo = r.id as string;
    expect((await detail(false)).photos).toHaveLength(0);
    await command('booking_status', { status: 'shot' });
    await command('album_publish');
    expect((await detail(false)).photos).toHaveLength(1);
    await expect(
      command('selection_save', { selections: [{ photo_id: photo, note: '' }] }, other, 'client'),
    ).rejects.toThrow();
    await command(
      'selection_save',
      { selections: [{ photo_id: photo, note: 'Tóc bên trái' }] },
      bid,
      'client',
    );
    await command('selection_lock', {}, bid, 'client');
    await expect(command('selection_save', { selections: [] }, bid, 'client')).rejects.toThrow(
      'SELECTION_LOCKED',
    );
    await expect(command('quote_update', { quote }, bid, 'client')).rejects.toThrow('FORBIDDEN');
  });
  it('counts extra photos only after explicit approval and follows revision limits', async () => {
    await command('selection_reopen');
    await command('photo_update', { id: photo, kind: 'couple', sort_order: 1 });
    await command(
      'selection_save',
      { selections: [{ photo_id: photo, note: 'Extra couple frame' }] },
      bid,
      'client',
    );
    await command('selection_lock', {}, bid, 'client');
    expect((await detail()).booking.extra_approved).toBe(0);
    await command('extra_approve');
    expect((await detail()).booking.extra_approved).toBe(25000);
    await command('booking_status', { status: 'retouching' });
    await command('booking_status', { status: 'delivered' });
    expect((await detail(false)).booking.drive_url).toContain('drive.google.com');
    for (let i = 0; i < 2; i++) {
      await command('revision_create', { body: `Round ${i}` }, bid, 'client');
      const revision = (await detail()).revisions.find((r) => r.status === 'open')!;
      await command('revision_resolve', { id: revision.id, status: 'done', response: 'Đã xử lý' });
    }
    await expect(command('revision_create', { body: 'Round 3' }, bid, 'client')).rejects.toThrow(
      'REVISION_LIMIT',
    );
  });
  it('records agreed charges separately from a frozen quote, with idempotency and void history', async () => {
    const input = {
      title: 'Địa điểm',
      amount: 100000,
      note: 'Khách đã thống nhất chi phí địa điểm.',
      request_key: randomUUID(),
    };
    const original = (await detail()).booking.total;
    await command('charge_add', input);
    await command('charge_add', input);
    const d = await detail(false);
    expect(d.charges).toHaveLength(1);
    expect(d.booking.total).toBe(original + 100000);
    expect(d.booking.quote.amount).toBe(quote.amount);
    await expect(
      command('charge_add', { ...input, request_key: randomUUID() }, bid, 'client'),
    ).rejects.toThrow('FORBIDDEN');
    await command('charge_void', {
      id: d.charges[0]!.id,
      reason: 'Địa điểm đổi, không còn thu phí.',
    });
    const after = await detail();
    expect(after.booking.total).toBe(original);
    expect(after.charges[0]!.status).toBe('void');
  });
  it('does not double-store inquiries and reminders, and rotates sessions', async () => {
    const input = {
      name: 'An',
      contact: 'an@example.com',
      channel: 'email',
      mode: 'studio',
      people: 1,
      concept: '',
      location: '',
      reference: '',
      preferred_date: '',
      request_key: randomUUID(),
    };
    await command('request_create', input, null, 'public');
    await command('request_create', input, null, 'public');
    expect(
      (await db.query<{ n: number }>('select count(*)::int as n from melody_requests')).rows[0]!.n,
    ).toBe(1);
    await db.query("insert into melody_sessions values($1,$2,1,now()+interval '1 day')", [
      'hash',
      bid,
    ]);
    await command('access_rotate', { access_hash: 'new-hash' });
    expect((await db.query('select * from melody_sessions')).rows).toHaveLength(0);
    await db.exec(
      "update melody_bookings set status='retouching',retouch_due=now()-interval '1 day';select melody_reminders();select melody_reminders();",
    );
    const reminders = await db.query<{ event_key: string }>(
      'select event_key from melody_notifications where event_key is not null',
    );
    expect(new Set(reminders.rows.map((r) => r.event_key)).size).toBe(reminders.rows.length);
    const limited = await db.query<{ ok: boolean }>("select melody_rate_limit('test',1,60) as ok");
    expect(limited.rows[0]!.ok).toBe(true);
    expect(
      (await db.query<{ ok: boolean }>("select melody_rate_limit('test',1,60) as ok")).rows[0]!.ok,
    ).toBe(false);
  });
  it('denies direct data and RPC access to browser roles', async () => {
    await db.exec('set role anon');
    await expect(db.query('select * from melody_bookings')).rejects.toThrow('permission denied');
    await expect(db.query("select melody_read('overview',null,true)")).rejects.toThrow(
      'permission denied',
    );
    await db.exec('reset role');
  });
  it('rejects stale autosaves and locks atomically, and keeps private proof versions immutable', async () => {
    const id = await create('MEL-VERSION');
    const { id: frame } = await command(
      'photo_add',
      { filename: 'proof.jpg', path: 'private/version.webp', kind: 'solo', sort_order: 0 },
      id,
    );
    await db.query(
      "update melody_bookings set status='selecting',album_published=true where id=$1",
      [id],
    );
    const initial = (await detail(true, id)).booking.selection_version;
    const result = await command(
      'selection_save',
      { selections: [{ photo_id: frame, note: 'left' }], expected_version: initial },
      id,
      'client',
    );
    expect(result.version).toBe(initial + 1);
    await expect(
      command('selection_save', { selections: [], expected_version: initial }, id, 'client'),
    ).rejects.toThrow('VERSION_CONFLICT');
    await expect(
      command('selection_lock', { expected_version: initial }, id, 'client'),
    ).rejects.toThrow('VERSION_CONFLICT');
    await command('selection_lock', { expected_version: result.version }, id, 'client');
    await expect(
      command('selection_save', { selections: [], expected_version: result.version }, id, 'client'),
    ).rejects.toThrow('VERSION_CONFLICT');
    const proof = await command(
      'proof_add',
      { photo_id: frame, path: 'private/proof-v1.webp' },
      id,
    );
    const proof2 = await command(
      'proof_add',
      { photo_id: frame, path: 'private/proof-v2.webp' },
      id,
    );
    expect(proof.version).toBe(1);
    expect(proof2.version).toBe(2);
    expect((await detail(false, id)).proofs).toHaveLength(0);
    await db.query("update melody_bookings set status='delivered',delivered_at=now() where id=$1", [
      id,
    ]);
    const d = await detail(false, id);
    expect(d.proofs).toHaveLength(2);
    expect(d.proofs[0]).not.toHaveProperty('path');
    await expect(
      command(
        'revision_create',
        {
          body: 'bad scope',
          annotations: [{ proofId: proof.id, x: 0.2, y: 0.3, note: 'wrong booking' }],
        },
        bid,
        'client',
      ),
    ).rejects.toThrow('INVALID_PHOTO');
    await command(
      'revision_create',
      { body: 'Check', annotations: [{ proofId: proof.id, x: 0.2, y: 0.3, note: 'Hair' }] },
      id,
      'client',
    );
    expect((await detail(false, id)).revisions[0]!.annotations[0]).toMatchObject({
      proofId: proof.id,
      x: 0.2,
      y: 0.3,
    });
  });
  it('autosaves incomplete drafts, checks publication revisions, and searches Vietnamese without accents', async () => {
    const draft = defaultContent();
    draft.heroTitle = '';
    expect(contentDraftSchema.safeParse(draft).success).toBe(true);
    expect(contentSchema.safeParse(draft).success).toBe(false);
    const saved = await command('content_save', { content: draft, expected_version: 0 }, null);
    await expect(
      command('content_save', { content: defaultContent(), expected_version: 0 }, null),
    ).rejects.toThrow('VERSION_CONFLICT');
    await expect(
      command('content_publish', { content: defaultContent(), expected_version: 0 }, null),
    ).rejects.toThrow('VERSION_CONFLICT');
    expect(saved.version).toBe(1);
    const results = await db.query<{ result: { title: string }[] }>(
      "select melody_search('khach thu') as result",
    );
    expect(results.rows[0]!.result.length).toBeGreaterThan(0);
    await db.exec('set role authenticated');
    await expect(db.query("select melody_search('khach')")).rejects.toThrow('permission denied');
    await expect(
      db.query("select melody_command_v1('content_publish','{}','admin:x',null)"),
    ).rejects.toThrow('permission denied');
    await db.exec('reset role');
  });
  it('reserves project URLs across unpublishing and rejects duplicate slugs', async () => {
    const content = defaultContent();
    const project = {
      id: randomUUID(),
      comparisons: [],
      slug: 'permanent-story',
      title: 'Story',
      category: 'Portrait',
      mood: '',
      cover: `/api/public/media/${randomUUID()}.webp`,
      focal: { x: 50, y: 50 },
      story: 'Story',
      preparation: [],
      photos: [],
      feedback: [],
      recommended: '' as const,
    };
    content.projects = [project];
    await command('content_save', { content }, null);
    await command('content_publish', { content }, null);
    content.projects = [];
    await command('content_save', { content }, null);
    await command('content_publish', { content }, null);
    content.projects = [{ ...project, slug: 'changed-story' }];
    await command('content_save', { content }, null);
    await expect(command('content_publish', { content }, null)).rejects.toThrow('SLUG_FROZEN');
    content.projects = [project, { ...project, id: randomUUID() }];
    expect(contentSchema.safeParse(content).success).toBe(false);
  });
});
