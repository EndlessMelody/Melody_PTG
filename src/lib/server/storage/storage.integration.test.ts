import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { readFile, readdir } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';

let db: PGlite;
const storage = async (action: string, data: Record<string, unknown> = {}) =>
  (
    await db.query<{ v: any }>('select melody_storage($1,$2::jsonb) v', [
      action,
      JSON.stringify(data),
    ])
  ).rows[0]!.v;

beforeAll(async () => {
  db = new PGlite({ extensions: { unaccent } });
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  const root = new URL('../../../../supabase/migrations/', import.meta.url);
  for (const file of (await readdir(root))
    .filter((n) => n.endsWith('.sql') && !n.includes('002_storage'))
    .sort())
    await db.exec(await readFile(new URL(file, root), 'utf8'));
}, 60000);

describe('melody_storage', () => {
  it('records and finds objects, enforcing provider rules', async () => {
    const row = await storage('record', {
      path: 'private/b1/a.webp',
      provider: 'drive',
      file_id: 'drive_file_123',
      content_type: 'image/webp',
      size: 10,
    });
    expect(row).toMatchObject({ provider: 'drive', file_id: 'drive_file_123', size: 10 });
    expect(await storage('find', { path: 'private/b1/a.webp' })).toMatchObject({
      provider: 'drive',
    });
    expect(await storage('find', { path: 'private/b1/none.webp' })).toBeNull();
    // Drive objects need a file id; other providers must not have one.
    await expect(
      storage('record', {
        path: 'public/x.webp',
        provider: 'drive',
        content_type: 'image/webp',
        size: 1,
      }),
    ).rejects.toThrow();
    await expect(
      storage('record', {
        path: '../etc.webp',
        provider: 'local',
        content_type: 'image/webp',
        size: 1,
      }),
    ).rejects.toThrow();
    expect(await storage('stats')).toMatchObject({ drive: 1, drive_bytes: 10, legacy: 0 });
  });

  it('connects, toggles writing, disconnects but remembers the account', async () => {
    expect(await storage('connection')).toBeNull();
    await expect(storage('set_write', { enabled: false })).rejects.toThrow(/NOT_FOUND/);
    await storage('connect', {
      account_email: 'melody@gmail.com',
      refresh_token: 'v1.sealed',
      scope: 'https://www.googleapis.com/auth/drive.file',
      root_folder_id: 'root_folder_1234',
      quota_limit: 100,
      quota_usage: 5,
    });
    expect(await storage('connection')).toMatchObject({ write_enabled: true, quota_limit: 100 });
    await storage('set_write', { enabled: false });
    await storage('health', { error: 'DRIVE_FULL' });
    expect(await storage('connection')).toMatchObject({
      write_enabled: false,
      last_error: 'DRIVE_FULL',
      quota_usage: 5,
    });
    await storage('health', { error: '', quota_usage: 7 });
    expect(await storage('connection')).toMatchObject({ last_error: null, quota_usage: 7 });
    await storage('disconnect');
    expect(await storage('connection')).toMatchObject({
      account_email: 'melody@gmail.com',
      refresh_token: null,
      write_enabled: false,
      root_folder_id: 'root_folder_1234',
    });
    await expect(storage('set_write', { enabled: true })).rejects.toThrow(/NOT_FOUND/);
    await expect(storage('nonsense')).rejects.toThrow(/INVALID_INPUT/);
  });

  it('is not callable by browser roles', async () => {
    const grants = await db.query<{ ok: boolean }>(
      "select has_function_privilege('anon','public.melody_storage(text,jsonb)','execute') ok",
    );
    expect(grants.rows[0]!.ok).toBe(false);
  });
});

describe('melody_original', () => {
  const original = async (action: string, data: Record<string, unknown> = {}) =>
    (
      await db.query<{ v: any }>('select melody_original($1,$2::jsonb) v', [
        action,
        JSON.stringify(data),
      ])
    ).rows[0]!.v;
  it('starts, finishes once and links the original to the photo', async () => {
    const booking = (
      await db.query<{ id: string }>(
        "with c as (insert into melody_customers(name,contact,channel) values('Orig','o@example.test','email') returning id) insert into melody_bookings(code,customer_id,mode,people,quote,access_hash) select 'ORIG-1',id,'studio',1,'{}'::jsonb,'x' from c returning id",
      )
    ).rows[0]!.id;
    const photo = (
      await db.query<{ id: string }>(
        "insert into melody_photos(booking_id,filename,path,kind) values($1::uuid,'a.jpg','private/'||$1::text||'/p.webp','solo') returning id",
        [booking],
      )
    ).rows[0]!.id;
    const id = '33333333-3333-4333-8333-333333333333';
    const path = `private/${booking}/originals/${id}.jpg`;
    const start = {
      id,
      booking_id: booking,
      target: 'photo',
      target_id: photo,
      path,
      filename: 'IMG.JPG',
      content_type: 'image/jpeg',
      size: 25000000,
    };
    expect(await original('start', start)).toMatchObject({ id, completed_at: null });
    // Another booking cannot attach to this photo.
    await expect(
      original('start', {
        ...start,
        id: '44444444-4444-4444-8444-444444444444',
        booking_id: '55555555-5555-4555-8555-555555555555',
      }),
    ).rejects.toThrow(/NOT_FOUND/);
    expect(
      await original('finish', {
        id,
        booking_id: booking,
        file_id: 'drive_file_12345',
        actor: 'admin:test',
      }),
    ).toEqual({ path });
    expect(
      await original('finish', { id, booking_id: booking, file_id: 'drive_file_12345' }),
    ).toMatchObject({ duplicate: true });
    expect(
      (
        await db.query<{ original_path: string }>(
          'select original_path from melody_photos where id=$1',
          [photo],
        )
      ).rows[0]!.original_path,
    ).toBe(path);
    expect(await storage('find', { path })).toMatchObject({
      provider: 'drive',
      file_id: 'drive_file_12345',
      size: 25000000,
    });
    expect(
      await original('file', { booking_id: booking, target: 'photo', target_id: photo }),
    ).toMatchObject({ file_id: 'drive_file_12345' });
    await expect(
      original('start', {
        ...start,
        id: '66666666-6666-4666-8666-666666666666',
        path: path.replace(id, '66666666-6666-4666-8666-666666666666'),
      }),
    ).rejects.toThrow(/DUPLICATE/);
  });
});
