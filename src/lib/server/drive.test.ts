import { describe, expect, it, vi } from 'vitest';
import { DriveEngine, drivePhotos, type DriveFile } from './drive';
import { defaultContent } from '../portal/defaults';
import { resolveMoodboard } from './public-photos';
const folder = (id: string, name: string): DriveFile => ({
  id,
  name,
  mimeType: 'application/vnd.google-apps.folder',
});
const image = (id: string, name: string): DriveFile => ({ id, name, mimeType: 'image/jpeg' });
function fixture(extraRoot: DriveFile[] = []) {
  const contents: Record<string, DriveFile[]> = {
    root_folder_123: [
      folder('sample_folder_123', 'Sample'),
      folder('promo_folder_123', 'promotion'),
      ...extraRoot,
    ],
    sample_folder_123: [
      folder('fes_folder_123', 'fes'),
      folder('studio_folder_123', 'studio'),
      folder('outdoor_folder_123', 'outdoor'),
    ],
    fes_folder_123: [image('fes_photo_123', '01-festival.jpg')],
    studio_folder_123: [image('studio_photo_123', '02-studio.jpg')],
    outdoor_folder_123: [
      image('outdoor_photo_10', '10-forest.jpg'),
      image('outdoor_photo_02', '02-forest.jpg'),
      { id: 'ignored_file_123', name: 'notes.pdf', mimeType: 'application/pdf' },
      folder('ignored_folder_123', 'subfolder'),
    ],
    promo_folder_123: [image('hero_photo_123', 'hero.jpg')],
  };
  const transport = vi.fn(async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    const parent = url.searchParams.get('q')?.match(/^'([^']+)'/)?.[1] || '';
    return Response.json({ files: contents[parent] || [] });
  }) as unknown as typeof fetch;
  return {
    contents,
    transport,
    engine: new DriveEngine('private-api-key', 'root_folder_123', transport),
  };
}
describe('Drive gallery boundary', () => {
  it('maps loose images by folder, sorts naturally, ignores other files, and keeps stable identities', async () => {
    const { engine } = fixture();
    const snapshot = await engine.snapshot();
    expect(snapshot.sample.map((p) => p.id)).toEqual([
      'fes_photo_123',
      'studio_photo_123',
      'outdoor_photo_02',
      'outdoor_photo_10',
    ]);
    const content = defaultContent();
    content.drivePhotoDetails = {
      outdoor_photo_02: { title: 'Forest story', alt: 'A character in a forest', credit: 'Model' },
    };
    const photos = drivePhotos(snapshot, content);
    expect(photos[2]).toMatchObject({
      key: 'drive:outdoor_photo_02',
      title: 'Forest story',
      modes: ['outdoor'],
      credit: 'Model',
      url: '/api/public/drive/media/outdoor_photo_02.webp',
    });
    expect(JSON.stringify(photos)).not.toContain('private-api-key');
    expect(
      resolveMoodboard(
        content,
        { items: [{ key: photos[2]!.key, note: 'lighting' }], note: 'A forest' },
        photos,
      ).items[0]?.note,
    ).toBe('lighting');
    expect(() =>
      resolveMoodboard(
        content,
        { items: [{ key: 'drive:removed_photo', note: '' }], note: '' },
        photos,
      ),
    ).toThrow();
  });
  it('detects missing and duplicate folders instead of choosing arbitrary content', async () => {
    await expect(
      fixture([folder('duplicate_sample_123', 'Sample')]).engine.snapshot(),
    ).rejects.toMatchObject({ code: 'DRIVE_FOLDER_STRUCTURE' });
    const { contents, engine } = fixture();
    contents.sample_folder_123 = [];
    await expect(engine.snapshot()).rejects.toMatchObject({ code: 'DRIVE_FOLDER_STRUCTURE' });
    // `Sample` and `SAMPLE` are the same folder name, so two of them still count as a duplicate.
    await expect(
      fixture([folder('upper_sample_123', 'SAMPLE')]).engine.snapshot(),
    ).rejects.toMatchObject({ code: 'DRIVE_FOLDER_STRUCTURE' });
  });
  it('matches folder names regardless of capital letters or stray spaces', async () => {
    const { contents, engine } = fixture();
    contents.root_folder_123 = [
      folder('sample_folder_123', 'Sample'),
      folder('promo_folder_123', 'Promotion '),
    ];
    contents.sample_folder_123 = [
      folder('fes_folder_123', 'Fes'),
      folder('studio_folder_123', 'STUDIO'),
      folder('outdoor_folder_123', 'Outdoor'),
    ];
    const snapshot = await engine.snapshot();
    expect(snapshot.sample).toHaveLength(4);
    expect(snapshot.promotion.map((p) => p.id)).toEqual(['hero_photo_123']);
  });
  it('paginates and fails on repeated tokens', async () => {
    let count = 0;
    const transport = vi.fn(async () =>
      Response.json(
        ++count === 1
          ? { files: [image('first_photo_123', '1.jpg')], nextPageToken: 'page2' }
          : { files: [image('second_photo_123', '2.jpg')] },
      ),
    ) as unknown as typeof fetch;
    expect(
      await new DriveEngine('key', 'root_folder_123', transport).list('root_folder_123'),
    ).toHaveLength(2);
    const repeated = vi.fn(async () =>
      Response.json({ files: [], nextPageToken: 'repeat' }),
    ) as unknown as typeof fetch;
    await expect(
      new DriveEngine('key', 'root_folder_123', repeated).list('root_folder_123'),
    ).rejects.toMatchObject({ code: 'DRIVE_PAGINATION_ERROR' });
  });
  it('handles permission/quota failures and rejects invalid IDs without fetching', async () => {
    for (const status of [403, 429]) {
      const transport = vi.fn(async () => new Response('', { status })) as unknown as typeof fetch;
      await expect(
        new DriveEngine('key', 'root_folder_123', transport).snapshot(),
      ).rejects.toMatchObject({ code: 'DRIVE_UNAVAILABLE' });
    }
    const { engine, transport } = fixture();
    await expect(engine.list("bad'id")).rejects.toMatchObject({ code: 'DRIVE_FOLDER_INVALID' });
    expect(transport).not.toHaveBeenCalled();
  });
  it('uses resource-key headers and bounds downloads before decoding', async () => {
    const transport = vi.fn(async (_input: URL | RequestInfo, init?: RequestInit) => {
      expect(new Headers(init?.headers).get('X-Goog-Drive-Resource-Keys')).toBe(
        'photo_file_123/resource-secret',
      );
      return new Response('', { headers: { 'content-length': '20000001' } });
    }) as unknown as typeof fetch;
    await expect(
      new DriveEngine('key', 'root_folder_123', transport).bytes(
        'photo_file_123',
        'resource-secret',
      ),
    ).rejects.toMatchObject({ code: 'DRIVE_IMAGE_TOO_LARGE' });
  });
  it('reflects moves, replacements, and removals on the next read', async () => {
    const { contents, engine } = fixture();
    const first = await engine.snapshot();
    contents.outdoor_folder_123 = [];
    contents.studio_folder_123 = [
      { ...image('outdoor_photo_02', 'replacement.jpg'), modifiedTime: '2026-11-30T00:00:00Z' },
    ];
    const next = await engine.snapshot();
    const before = drivePhotos(first).find((p) => p.id === 'outdoor_photo_02')!;
    const after = drivePhotos(next).find((p) => p.id === 'outdoor_photo_02')!;
    expect(after.key).toBe(before.key);
    expect(after.modes).toEqual(['studio']);
    expect(next.sample.some((p) => p.id === 'outdoor_photo_10')).toBe(false);
  });
});
