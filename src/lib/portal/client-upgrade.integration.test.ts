import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { defaultContent, makeQuote } from './defaults';
import { emptyPreferences, clientTasks } from './client-upgrade';
let db: PGlite, bookingId: string, accountId: string, otherId: string, legacyId: string;
const sql = async (q: string, params: unknown[] = []) => (await db.query(q, params)).rows;
const cmd = async (action: string, data: unknown = {}, actor = 'admin:test', booking = bookingId) =>
  (
    await db.query<{ v: any }>('select melody_command($1,$2::jsonb,$3,$4::uuid) v', [
      action,
      JSON.stringify(data),
      actor,
      booking,
    ])
  ).rows[0]!.v;
const detail = async (admin = true) =>
  (await db.query<{ v: any }>("select melody_read('booking',$1,$2) v", [bookingId, admin])).rows[0]!
    .v;
const account = async (action: string, id: string | null, data = {}) =>
  (
    await db.query<{ v: any }>('select melody_account($1,$2::uuid,$3::jsonb) v', [
      action,
      id,
      JSON.stringify(data),
    ])
  ).rows[0]!.v;
beforeAll(async () => {
  db = new PGlite({ extensions: { unaccent } });
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  const root = new URL('../../../supabase/migrations/', import.meta.url);
  for (const file of (await readdir(root))
    .filter((n) => n.endsWith('.sql') && !n.includes('002_storage'))
    .sort()) {
    if (file.includes('008_client_upgrade')) {
      const legacy = await cmd(
        'booking_create',
        {
          name: 'Historical',
          contact: 'legacy@example.test',
          channel: 'email',
          mode: 'studio',
          people: 1,
          concept: 'Legacy',
          location: '',
          reference: '',
          quote: makeQuote(defaultContent(), 'studio', 1),
          depositPercent: 25,
          code: 'LEGACY-UPGRADE',
          access_hash: 'legacy-secret-hash',
        },
        'admin:test',
        null as any,
      );
      legacyId = legacy.id;
      await cmd(
        'charge_add',
        {
          title: 'Historical fee',
          amount: 100000,
          note: 'Already agreed',
          request_key: randomUUID(),
        },
        'admin:test',
        legacyId,
      );
      await sql(
        'update melody_bookings set selection_locked=true,extra_approved=25000 where id=$1',
        [legacyId],
      );
    }
    await db.exec(await readFile(new URL(file, root), 'utf8'));
  }
  const content = defaultContent();
  await sql('update melody_content set draft=$1::jsonb,published=$1::jsonb', [
    JSON.stringify(content),
  ]);
  const b = await cmd(
    'booking_create',
    {
      name: 'Client upgrade',
      contact: 'client@example.test',
      channel: 'email',
      mode: 'studio',
      people: 1,
      concept: 'Upgrade',
      location: 'Studio',
      reference: '',
      quote: makeQuote(content, 'studio', 1),
      depositPercent: 25,
      code: 'UPGRADE-TEST',
      access_hash: 'test',
    },
    'admin:test',
    null as any,
  );
  bookingId = b.id;
  accountId = (await account('upsert', null, { email: 'owner@example.test' })).id;
  otherId = (await account('upsert', null, { email: 'other@example.test' })).id;
}, 60000);
afterAll(async () => {
  await db?.close();
});
describe('client upgrade database boundaries', () => {
  it('rejects missing or expired account sessions', async () => {
    const missing = await account('session', null, { hash: 'unknown-session' });
    expect(missing?.id || null).toBeNull();
    await account('session_create', accountId, { hash: 'expired-session' });
    await sql(
      "update melody_account_sessions set expires_at=now()-interval '1 second' where token_hash='expired-session'",
    );
    const expired = await account('session', null, { hash: 'expired-session' });
    expect(expired?.id || null).toBeNull();
  });
  it('preserves historical fees, access credentials and locked selections during migration', async () => {
    const legacy = (
      await db.query<{ v: any }>("select melody_read('booking',$1,true) v", [legacyId])
    ).rows[0]!.v;
    expect(legacy.booking.total).toBe(makeQuote(defaultContent(), 'studio', 1).amount + 125000);
    expect(legacy.booking.selection_locked).toBe(true);
    expect(legacy.charges).toHaveLength(1);
    expect(legacy.upgrade.proposals).toHaveLength(0);
    expect(
      (await sql('select access_hash from melody_bookings where id=$1', [legacyId]))[0],
    ).toEqual({ access_hash: 'legacy-secret-hash' });
  });
  it('links only one owner and rejects a second claim or cross-account command', async () => {
    await account('claim', accountId, { booking_id: bookingId });
    await expect(account('claim', otherId, { booking_id: bookingId })).rejects.toThrow(
      'OWNER_REQUIRED',
    );
    await expect(cmd('brief_submit', { expected_version: 0 }, `client:${otherId}`)).rejects.toThrow(
      'FORBIDDEN',
    );
  });
  it('versions the brief and invalidates approval after an edit', async () => {
    await cmd(
      'brief_save',
      { expected_version: 0, items: [], note: 'Concept', preferences: emptyPreferences() },
      `client:${accountId}`,
    );
    await expect(
      cmd('brief_save', {
        expected_version: 0,
        items: [],
        note: 'Stale',
        preferences: emptyPreferences(),
      }),
    ).rejects.toThrow('VERSION_CONFLICT');
    await cmd('brief_submit', { expected_version: 1 }, `client:${accountId}`);
    await cmd('brief_approve', { expected_version: 1 });
    expect((await detail()).upgrade.brief_approved_version).toBe(1);
    await cmd('brief_save', {
      expected_version: 1,
      items: [],
      note: 'Changed',
      preferences: emptyPreferences(),
    });
    expect((await detail()).upgrade.brief_approved_version).toBeNull();
  });
  it('does not bill pending charges and bills an approved version exactly once', async () => {
    const before = (await detail()).booking.total;
    const request_key = randomUUID();
    const p = await cmd('charge_propose', {
      expected_version: 0,
      title: 'Studio',
      amount: 100000,
      note: 'Extra hour',
      request_key,
    });
    expect((await detail()).booking.total).toBe(before);
    await expect(
      cmd(
        'charge_reply',
        { id: p.id, expected_version: 0, approved: true, response: '' },
        `client:${accountId}`,
      ),
    ).rejects.toThrow('VERSION_CONFLICT');
    await cmd(
      'charge_reply',
      { id: p.id, expected_version: 1, approved: true, response: '' },
      `client:${accountId}`,
    );
    expect((await detail()).booking.total).toBe(before + 100000);
    await expect(
      cmd(
        'charge_reply',
        { id: p.id, expected_version: 1, approved: true, response: '' },
        `client:${accountId}`,
      ),
    ).rejects.toThrow('VERSION_CONFLICT');
    expect((await detail()).booking.total).toBe(before + 100000);
    const billed = (await detail()).charges.find((c: any) => c.title === 'Studio');
    await cmd('charge_void', { id: billed.id, reason: 'No longer needed' });
    expect((await detail()).upgrade.proposals.find((v: any) => v.id === p.id).status).toBe('void');
    expect((await detail()).booking.total).toBe(before);
  });
  it('restricts attachments to their uploader until sent and validates reply ownership', async () => {
    const id = randomUUID();
    await cmd(
      'attachment_add',
      {
        id,
        filename: 'ref.webp',
        path: `private/${bookingId}/${id}.webp`,
        content_type: 'image/webp',
        size: 50,
        purpose: 'message',
      },
      `client:${accountId}`,
    );
    const read = async (actor: string) =>
      (await db.query<{ v: any }>('select melody_attachment($1,$2,$3) v', [id, bookingId, actor]))
        .rows[0]!.v;
    expect(await read(`legacy:${bookingId}`)).toBeNull();
    expect((await read(`client:${accountId}`)).id).toBe(id);
    const m = await cmd('message', { body: 'Reference', attachments: [id] }, `client:${accountId}`);
    expect((await read(`legacy:${bookingId}`)).message_id).toBe(m.id);
    await expect(
      cmd('message', { body: 'Reuse', attachments: [id] }, `client:${accountId}`),
    ).rejects.toThrow('FORBIDDEN');
    await cmd('message', { body: 'Reply', reply_to: m.id, attachments: [] });
  });
  it('publishes only explicit sample proofs, gates delivery, and keeps sample feedback out of revision quota', async () => {
    const photo = randomUUID(),
      sample = randomUUID(),
      hidden = randomUUID();
    await sql(
      "insert into melody_photos(id,booking_id,filename,kind,path) values($1,$2,'frame.jpg','solo',$3)",
      [photo, bookingId, `private/${photo}.webp`],
    );
    await sql("insert into melody_selections(booking_id,photo_id,note) values($1,$2,'')", [
      bookingId,
      photo,
    ]);
    await sql(
      'insert into melody_proofs(id,booking_id,photo_id,version,path) values($1,$2,$3,1,$4),($5,$2,$3,2,$6)',
      [hidden, bookingId, photo, `private/${hidden}.webp`, sample, `private/${sample}.webp`],
    );
    await sql(
      "update melody_bookings set status='retouching',selection_locked=true,album_published=true,drive_url='https://drive.google.com/test' where id=$1",
      [bookingId],
    );
    await cmd('sample_settings', { required: true, expected_version: 0, reason: '' });
    await expect(cmd('booking_status', { status: 'delivered' })).rejects.toThrow('SAMPLE_REQUIRED');
    await cmd('sample_publish', { expected_version: 1, proofs: [sample], note: 'Color' });
    expect((await detail(false)).proofs.map((p: any) => p.id)).toEqual([sample]);
    const path = (id: string) =>
      db.query<{ v: any }>('select melody_proof_path($1,$2,false) v', [id, bookingId]);
    expect((await path(hidden)).rows[0]!.v).toBeNull();
    await cmd(
      'sample_reply',
      { expected_version: 2, approved: true, body: 'Approved', annotations: [] },
      `client:${accountId}`,
    );
    await cmd('sample_settings', { required: true, expected_version: 2, reason: '' });
    expect((await detail()).upgrade.sample_status).toBe('approved');
    await cmd('sample_publish', {
      expected_version: 2,
      proofs: [sample],
      note: 'New sample round',
    });
    await expect(
      cmd(
        'sample_reply',
        { expected_version: 2, approved: true, body: '', annotations: [] },
        `client:${accountId}`,
      ),
    ).rejects.toThrow('VERSION_CONFLICT');
    await expect(cmd('booking_status', { status: 'delivered' })).rejects.toThrow('SAMPLE_REQUIRED');
    await cmd(
      'sample_reply',
      { expected_version: 3, approved: true, body: '', annotations: [] },
      `client:${accountId}`,
    );
    expect((await detail()).revisions).toHaveLength(0);
    await cmd('booking_status', { status: 'delivered' });
    expect((await detail()).booking.status).toBe('delivered');
  });
  it('limits companion views, stops voting at selection lock, and revokes all reads', async () => {
    await sql("update melody_bookings set status='selecting',selection_locked=false where id=$1", [
      bookingId,
    ]);
    const photos = await sql('select id from melody_photos where booking_id=$1', [bookingId]);
    const photo = (photos[0] as any).id;
    await cmd('photo_group', { photos: [photo], group: 'Outfit A' });
    await cmd(
      'photo_progress',
      { photo_id: photo, seen: true, uncertain: true },
      `client:${accountId}`,
    );
    const invite = await cmd(
      'companion_create',
      {
        name: 'Friend',
        groups: ['Outfit A'],
        request_key: randomUUID(),
        _token_hash: 'invite-hash',
      },
      `client:${accountId}`,
    );
    const read = async (action = 'read', p_photo_id: string | null = null) =>
      (
        await db.query<{ v: any }>('select melody_companion($1,$2,$3::uuid,true) v', [
          'invite-hash',
          action,
          p_photo_id,
        ])
      ).rows[0]!.v;
    const guest = await read();
    expect(Object.keys(guest).sort()).toEqual(['expires_at', 'locked', 'name', 'photos', 'votes']);
    await read('vote', photo);
    await sql('update melody_bookings set selection_locked=true where id=$1', [bookingId]);
    await expect(read('vote', photo)).rejects.toThrow('SELECTION_LOCKED');
    await cmd('companion_revoke', { id: invite.id }, `client:${accountId}`);
    await expect(read()).rejects.toThrow('UNAUTHORIZED');
    await expect(read('media', photo)).rejects.toThrow('UNAUTHORIZED');
  });
  it('queues future opt-in emails once and cancels unsent jobs after opting out', async () => {
    await account('save', accountId, {
      expected_version: 0,
      preferences: emptyPreferences(),
      notifications: { messages: true },
    });
    await cmd('message', { body: 'A message', attachments: [] });
    let rows = await sql('select * from melody_email_outbox');
    expect(rows).toHaveLength(1);
    expect((rows[0] as any).status).toBe('pending');
    await account('save', accountId, {
      expected_version: 1,
      preferences: emptyPreferences(),
      notifications: {},
    });
    await db.query("select melody_email('claim')");
    rows = await sql('select * from melody_email_outbox');
    expect((rows[0] as any).status).toBe('cancelled');
    expect(clientTasks(await detail(false)).every((t) => !!t.tab)).toBe(true);
  });
  it('transfers ownership, rotates old booking credentials and stops the previous account', async () => {
    const before = await sql('select access_version from melody_bookings where id=$1', [bookingId]);
    await cmd('owner_transfer', {
      email: 'other@example.test',
      reason: 'Owner requested transfer',
      _access_hash: 'new-secret-hash',
    });
    expect(await account('owns', accountId, { booking_id: bookingId })).toBe(false);
    expect(await account('owns', otherId, { booking_id: bookingId })).toBe(true);
    expect(
      (
        await sql('select access_hash,access_version from melody_bookings where id=$1', [bookingId])
      )[0],
    ).toEqual({
      access_hash: 'new-secret-hash',
      access_version: (before[0] as any).access_version + 1,
    });
    await expect(
      cmd('message', { body: 'Old owner', attachments: [] }, `client:${accountId}`),
    ).rejects.toThrow('FORBIDDEN');
    expect(
      (await detail()).operation_events.some(
        (e: any) => e.action === 'owner_transfer' && !('_access_hash' in e.details),
      ),
    ).toBe(true);
  });
  it('does not grant browser database roles direct reads or execution of privileged RPCs', async () => {
    await db.exec('set role authenticated');
    try {
      await expect(sql('select * from melody_booking_owners')).rejects.toThrow('permission denied');
      await expect(sql("select melody_account('list',$1)", [accountId])).rejects.toThrow(
        'permission denied',
      );
      await expect(
        sql("select melody_command('message','{}','client',$1)", [bookingId]),
      ).rejects.toThrow('permission denied');
    } finally {
      await db.exec('reset role');
    }
  });
});
