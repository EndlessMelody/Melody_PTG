import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { readFile, readdir } from 'node:fs/promises';
import { defaultContent, makeQuote } from './defaults';

let db: PGlite, bookingId: string;
const cmd = async (action: string, data: unknown, actor = 'admin:test', booking = bookingId) =>
  (
    await db.query<{ v: any }>('select melody_command($1,$2::jsonb,$3,$4::uuid) v', [
      action,
      JSON.stringify(data),
      actor,
      booking,
    ])
  ).rows[0]!.v;
const photos = async (admin: boolean) =>
  (await db.query<{ v: any }>("select melody_read('booking',$1,$2) v", [bookingId, admin])).rows[0]!
    .v.photos;

beforeAll(async () => {
  db = new PGlite({ extensions: { unaccent } });
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  const root = new URL('../../../supabase/migrations/', import.meta.url);
  for (const file of (await readdir(root))
    .filter((n) => n.endsWith('.sql') && !n.includes('002_storage'))
    .sort())
    await db.exec(await readFile(new URL(file, root), 'utf8'));
  const content = defaultContent();
  await db.query('update melody_content set draft=$1::jsonb,published=$1::jsonb', [
    JSON.stringify(content),
  ]);
  bookingId = (
    await cmd(
      'booking_create',
      {
        name: 'Metadata',
        contact: 'meta@example.test',
        channel: 'email',
        mode: 'studio',
        people: 1,
        concept: 'Metadata',
        location: 'Studio',
        reference: '',
        quote: makeQuote(content, 'studio', 1),
        depositPercent: 25,
        code: 'META-TEST',
        access_hash: 'test',
      },
      'admin:test',
      null as any,
    )
  ).id;
}, 60000);
afterAll(async () => {
  await db?.close();
});

describe('photo metadata', () => {
  let photoId: string;

  it('stores size, capture time, EXIF and colour from the upload', async () => {
    photoId = (
      await cmd('photo_add', {
        filename: 'IMG_0412.jpg',
        path: 'private/x/a.webp',
        kind: 'solo',
        sort_order: 0,
        meta: {
          width: 4000,
          height: 6000,
          taken_at: '2026-11-14T15:30:05+07:00',
          exif: { model: 'ILCE-7M4', iso: 400 },
          dominant_color: '#1234ff',
        },
      })
    ).id;
    const [photo] = await photos(true);
    expect(photo).toMatchObject({
      id: photoId,
      width: 4000,
      height: 6000,
      exif: { model: 'ILCE-7M4', iso: 400 },
      dominant_color: '#1234ff',
      focal_x: 50,
      focal_y: 50,
      pick: 'none',
      rating: 0,
    });
    expect(Date.parse(photo.taken_at)).toBe(Date.parse('2026-11-14T08:30:05Z'));
  });

  it('keeps photos without metadata valid', async () => {
    const id = (
      await cmd('photo_add', {
        filename: 'old.jpg',
        path: 'private/x/b.webp',
        kind: 'solo',
        sort_order: 1,
      })
    ).id;
    const photo = (await photos(true)).find((p: any) => p.id === id);
    expect(photo).toMatchObject({ width: null, height: null, exif: {}, dominant_color: null });
  });

  it('lets the Studio cull and set a focal point, even after the selection is locked', async () => {
    await db.query('update melody_bookings set selection_locked=true where id=$1', [bookingId]);
    await cmd('photo_cull', { id: photoId, pick: 'pick', rating: 4 });
    await cmd('photo_cull', { id: photoId, rating: 5 });
    await cmd('photo_focal', { id: photoId, x: 30, y: 22.5 });
    const photo = (await photos(true)).find((p: any) => p.id === photoId);
    expect(photo).toMatchObject({ pick: 'pick', rating: 5, focal_x: 30, focal_y: 22.5 });
  });

  it('refuses culling from clients and for photos of another booking', async () => {
    await expect(cmd('photo_cull', { id: photoId, pick: 'reject' }, 'client')).rejects.toThrow(
      /FORBIDDEN/,
    );
    await expect(
      cmd('photo_cull', { id: '00000000-0000-4000-8000-000000000000', rating: 1 }),
    ).rejects.toThrow(/NOT_FOUND/);
    await expect(cmd('photo_cull', { id: photoId, rating: 9 })).rejects.toThrow();
  });

  it('hides culling marks and the Drive original from client reads', async () => {
    await db.query(
      "update melody_photos set original_path='private/x/originals/o.jpg' where id=$1",
      [photoId],
    );
    await db.query('update melody_bookings set album_published=true where id=$1', [bookingId]);
    const [photo] = await photos(false);
    expect(photo.width).toBe(4000);
    expect(photo.dominant_color).toBe('#1234ff');
    expect(photo).not.toHaveProperty('pick');
    expect(photo).not.toHaveProperty('rating');
    expect(photo).not.toHaveProperty('original_path');
    expect((await photos(true))[0]).toHaveProperty('pick', 'pick');
  });
});
