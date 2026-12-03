import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { defaultContent, makeQuote } from './defaults';
import { campaignConfigSchema, contentPreflight, selectionPricing } from './operations';

let db: PGlite;
let legacyId = '';
async function call(
  action: string,
  data: unknown = {},
  bookingId: string | null = null,
  actor = 'admin:test',
) {
  const result = await db.query<{ value: Record<string, unknown> }>(
    'select melody_command($1,$2::jsonb,$3,$4::uuid) as value',
    [action, JSON.stringify(data), actor, bookingId],
  );
  return result.rows[0]!.value;
}
async function overview() {
  return (await db.query<{ value: any }>("select melody_read('overview',null,true) as value"))
    .rows[0]!.value;
}
async function detail(id: string, admin = true) {
  return (
    await db.query<{ value: any }>('select melody_read($1,$2,$3) as value', ['booking', id, admin])
  ).rows[0]!.value;
}
async function booking(extra: Record<string, unknown> = {}) {
  const result = await call('booking_create', {
    name: 'Studio Test',
    contact: 'test@example.test',
    channel: 'email',
    mode: 'fes',
    people: 1,
    concept: 'Operations',
    location: 'Test',
    reference: '',
    quote: makeQuote(defaultContent(), 'fes', 1),
    depositPercent: 50,
    code: `TEST-${randomUUID()}`,
    access_hash: 'test',
    ...extra,
  });
  return String(result.id);
}
const config = () => ({
  name: 'Campaign test',
  description: 'Giảm & tặng ảnh',
  startsAt: new Date(Date.now() - 86400000).toISOString(),
  endsAt: new Date(Date.now() + 7 * 86400000).toISOString(),
  modes: ['fes'],
  people: 0,
  capacity: 1,
  discountKind: 'fixed',
  discount: 10000,
  bonusSolo: 1,
  bonusCouple: 0,
  featured: true,
});
beforeAll(async () => {
  db = new PGlite({ extensions: { unaccent } });
  await db.exec('create role anon;create role authenticated;create role service_role bypassrls;');
  for (const name of [
    '202611280001_portal.sql',
    '202611280003_experience.sql',
    '202611280004_project_urls.sql',
    '202611280005_journey.sql',
    '202611300006_studio_operations.sql',
    '202611300007_studio_attribution.sql',
  ]) {
    if (name === '202611300006_studio_operations.sql') {
      legacyId = await booking();
      await db.query(
        "update melody_bookings set status='selecting',album_published=true,selection_locked=true where id=$1",
        [legacyId],
      );
      for (let index = 0; index < 6; index++) {
        const photo = randomUUID();
        await db.query(
          "insert into melody_photos(id,booking_id,filename,kind,path) values($1,$2,$3,'solo',$4)",
          [photo, legacyId, `legacy-${index}.jpg`, `${photo}.webp`],
        );
        await db.query("insert into melody_selections(booking_id,photo_id,note) values($1,$2,'')", [
          legacyId,
          photo,
        ]);
      }
    }
    await db.exec(
      await readFile(new URL(`../../../supabase/migrations/${name}`, import.meta.url), 'utf8'),
    );
  }
  await db.query('update melody_content set draft=$1::jsonb,published=$1::jsonb,version=1', [
    JSON.stringify(defaultContent()),
  ]);
}, 60000);
afterAll(async () => {
  await db?.close();
});
describe('studio operations database boundaries', () => {
  it('preserves historical locked selections without retroactive fees', async () => {
    const d = await detail(legacyId);
    expect(d.booking.selection_locked).toBe(true);
    expect(d.selections).toHaveLength(6);
    expect(d.booking.extra_approved).toBe(0);
    expect(d.operation_events).toHaveLength(0);
  });
  it('reserves the final campaign slot atomically and snapshots discount and gifts', async () => {
    const c = await call('campaign_save', { expected_version: 0, config: config() });
    await call('campaign_publish', { id: c.id, expected_version: 1 });
    const results = await Promise.allSettled([
      booking({ campaign_id: c.id }),
      booking({ campaign_id: c.id }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const id = (results.find((r) => r.status === 'fulfilled') as PromiseFulfilledResult<string>)
      .value;
    const d = await detail(id);
    const base = makeQuote(defaultContent(), 'fes', 1);
    expect(d.booking.quote.amount).toBe(base.amount - 10000);
    expect(d.booking.quote.solo).toBe(base.solo + 1);
    expect(d.booking.quote.campaign.name).toBe('Campaign test');
    await call('campaign_save', {
      id: c.id,
      expected_version: 2,
      config: { ...config(), discount: 20000 },
    });
    expect((await detail(id)).booking.quote.amount).toBe(base.amount - 10000);
    await call('booking_status', { status: 'cancelled' }, id);
    await expect(booking({ campaign_id: c.id })).resolves.toBeTypeOf('string');
    await expect(call('campaign_pause', { id: c.id, expected_version: 1 })).rejects.toThrow(
      'VERSION_CONFLICT',
    );
  });
  it('rejects wrong audience and paused/out-of-date campaigns', async () => {
    await expect(
      call('campaign_save', { expected_version: 0, config: config() }, null, 'client'),
    ).rejects.toThrow('FORBIDDEN');
    const c = await call('campaign_save', {
      expected_version: 0,
      config: { ...config(), featured: false },
    });
    await expect(booking({ campaign_id: c.id })).rejects.toThrow('CAMPAIGN_UNAVAILABLE');
    expect(
      campaignConfigSchema.safeParse({ ...config(), discountKind: 'percent', discount: 101 })
        .success,
    ).toBe(false);
  });
  it('bills only finalized selections, replaces extras after reopening, and keeps payments intact', async () => {
    const id = await booking();
    await db.query(
      "update melody_bookings set status='selecting',album_published=true,quote=jsonb_set(quote,'{solo}','1') where id=$1",
      [id],
    );
    const photos = [randomUUID(), randomUUID(), randomUUID()];
    for (const [index, photo] of photos.entries())
      await db.query(
        "insert into melody_photos(id,booking_id,filename,kind,path) values($1,$2,$3,'solo',$4)",
        [photo, id, `FRAME-${index}.jpg`, `${photo}.webp`],
      );
    await call(
      'selection_save',
      {
        expected_version: 0,
        selections: photos.map((photo_id) => ({ photo_id, note: 'Giữ màu tự nhiên' })),
        note: 'Không làm mịn quá tay',
      },
      id,
      'client',
    );
    let d = await detail(id);
    expect(d.booking.extra_approved).toBe(0);
    expect(d.booking.selection_note).toBe('Không làm mịn quá tay');
    const pricing = selectionPricing(d.booking, 3, 0);
    await expect(
      call('selection_lock', { expected_version: 1, expected_total: 1 }, id, 'client'),
    ).rejects.toThrow('VERSION_CONFLICT');
    await call(
      'selection_lock',
      { expected_version: 1, expected_total: pricing.total },
      id,
      'client',
    );
    await call(
      'selection_lock',
      { expected_version: 1, expected_total: pricing.total },
      id,
      'client',
    );
    d = await detail(id);
    expect(d.booking.extra_approved).toBe(pricing.additional);
    await expect(
      call('selection_lock', { expected_version: 1, expected_total: 1 }, id, 'client'),
    ).rejects.toThrow('VERSION_CONFLICT');
    expect(d.operation_events.filter((e: any) => e.action === 'selection_billed')).toHaveLength(1);
    expect(
      d.operation_events.find((e: any) => e.action === 'selection_billed').details.selections,
    ).toHaveLength(3);
    await call(
      'payment_create',
      { amount: pricing.total, kind: 'payment', note: 'Thanh toán', request_key: randomUUID() },
      id,
    );
    await call('selection_reopen', {}, id);
    expect((await detail(id)).booking.extra_approved).toBe(pricing.additional);
    const reopened = await detail(id);
    await call(
      'selection_save',
      {
        expected_version: reopened.booking.selection_version,
        selections: [{ photo_id: photos[0], note: '' }],
      },
      id,
      'client',
    );
    d = await detail(id);
    const next = selectionPricing(d.booking, 1, 0);
    await call(
      'selection_lock',
      { expected_version: d.booking.selection_version, expected_total: next.total },
      id,
      'client',
    );
    d = await detail(id);
    expect(d.booking.extra_approved).toBe(0);
    expect(d.booking.paid).toBe(pricing.total);
    expect(d.booking.total).toBeLessThan(d.booking.paid);
    expect((await detail(id, false)).operation_events).toBeUndefined();
  });
  it('summarizes private media without leaking internal operations to clients', async () => {
    const o = await overview();
    expect(
      o.studio.summaries.some(
        (s: any) => s.selected_solo === 1 && s.cover?.startsWith('/api/admin/media/'),
      ),
    ).toBe(true);
    const id = await booking();
    const d = await detail(id, false);
    expect(d.studio).toBeUndefined();
    expect(d.expenses).toBeUndefined();
  });
  it('versions expenses and records void history', async () => {
    const expense = {
      booking_id: null,
      title: 'Thuê studio',
      category: 'studio',
      amount: 500000,
      paid_on: '2026-11-30',
      note: 'Thanh toán tiền mặt',
    };
    const e = await call('expense_save', { expected_version: 0, expense });
    await call('expense_save', {
      id: e.id,
      expected_version: 1,
      expense: { ...expense, amount: 600000 },
    });
    await expect(
      call('expense_void', { id: e.id, expected_version: 1, reason: 'Sai phiếu' }),
    ).rejects.toThrow('VERSION_CONFLICT');
    await call('expense_void', { id: e.id, expected_version: 2, reason: 'Ghi trùng' });
    const studio = (await overview()).studio;
    expect(studio.expenses.find((x: any) => x.id === e.id).status).toBe('void');
    expect(
      studio.events.filter((x: any) => x.action.startsWith('expense_')).length,
    ).toBeGreaterThanOrEqual(3);
    await expect(
      call('expense_save', { expected_version: 0, expense }, null, 'client'),
    ).rejects.toThrow('FORBIDDEN');
  });
  it('enforces five active posts, preserves missing metrics, and archives without losing snapshots', async () => {
    const posts: Record<string, unknown>[] = [];
    for (let i = 0; i < 5; i++)
      posts.push(
        await call('facebook_save', {
          expected_version: 0,
          post: {
            url: `https://facebook.com/test/posts/${i}`,
            title: `Post ${i}`,
            posted_on: '2026-11-30',
            campaign_id: null,
            thumbnail: '',
            note: '',
          },
        }),
      );
    const post = {
      url: 'https://facebook.com/test/posts/overflow',
      title: 'Overflow',
      posted_on: '2026-11-30',
      campaign_id: null,
      thumbnail: '',
      note: '',
    };
    await expect(call('facebook_save', { expected_version: 0, post })).rejects.toThrow(
      'POST_LIMIT',
    );
    const key = randomUUID(),
      stats = { reactions: 10, comments: null, shares: 0, reach: null, clicks: null };
    await call('facebook_stats', { id: posts[0]!.id, request_key: key, stats });
    await call('facebook_stats', { id: posts[0]!.id, request_key: key, stats });
    await call('facebook_archive', { id: posts[0]!.id, expected_version: 1, archived: true });
    await call('facebook_save', { expected_version: 0, post });
    await expect(
      call('facebook_archive', { id: posts[0]!.id, expected_version: 2, archived: false }),
    ).rejects.toThrow('POST_LIMIT');
    const p = (await overview()).studio.posts.find((p: any) => p.id === posts[0]!.id);
    expect(p.snapshots).toHaveLength(1);
    expect(p.snapshots[0].comments).toBeNull();
  });
  it('sends system reminders once, honors pauses and global disable, and does not clear client inbox work', async () => {
    const id = await booking();
    await call('booking_status', { status: 'awaiting_deposit' }, id);
    await db.query("update melody_bookings set created_at=now()-interval '2 days' where id=$1", [
      id,
    ]);
    await call(
      'booking_reminders',
      { paused_until: new Date(Date.now() + 86400000).toISOString() },
      id,
    );
    await db.query('select melody_reminders()');
    expect((await detail(id)).messages).toHaveLength(0);
    await call('booking_reminders', { paused_until: null }, id);
    await Promise.all([
      db.query('select melody_reminders()'),
      db.query('select melody_reminders()'),
    ]);
    const d = await detail(id);
    expect(d.messages.filter((m: any) => m.actor === 'system')).toHaveLength(1);
    await call('message', { body: 'Cần tư vấn thêm' }, id, 'client');
    await db.query('select melody_reminders()');
    const inbox = (await db.query<{ value: any }>("select melody_inbox('message',0) as value"))
      .rows[0]!.value;
    expect(inbox.items.some((x: any) => x.booking_id === id)).toBe(true);
    await call('reminder_settings', { enabled: false, expected_version: 0 });
    const other = await booking();
    await call('booking_status', { status: 'awaiting_deposit' }, other);
    await db.query("update melody_bookings set created_at=now()-interval '2 days' where id=$1", [
      other,
    ]);
    await db.query('select melody_reminders()');
    expect((await detail(other)).messages).toHaveLength(0);
  });
  it('provides preflight warnings and private RPC grants', async () => {
    expect(contentPreflight(defaultContent()).some((i) => i.section === 'portfolio')).toBe(true);
    const rights = (
      await db.query<{ allowed: boolean }>(
        "select has_function_privilege('anon','melody_studio_read()','EXECUTE') as allowed",
      )
    ).rows[0]!.allowed;
    expect(rights).toBe(false);
  });
  it('retains manually attributed Facebook source when converting an inquiry', async () => {
    const post = (await overview()).studio.posts[0];
    const inquiry = await call(
      'request_create',
      {
        name: 'Source test',
        contact: 'source@example.test',
        channel: 'facebook',
        mode: 'fes',
        people: 1,
        concept: 'Source',
        preferred_date: '',
        location: '',
        reference: '',
        request_key: randomUUID(),
      },
      null,
      'public',
    );
    await call('request_update', {
      id: inquiry.id,
      status: 'contacted',
      notes: 'Đã trao đổi',
      source_post_id: post.id,
    });
    const id = await booking({ request_id: inquiry.id });
    expect((await detail(id)).booking.source_post_id).toBe(post.id);
  });
});
