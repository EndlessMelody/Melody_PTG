import { describe, expect, it } from 'vitest';
import {
  finishWebsiteUpload,
  nextSampleNumber,
  removeWebsiteImage,
  sampleBaseName,
  setSlotFocus,
  startWebsiteUpload,
} from './website-slots';
import type { DriveStorageClient } from './google';

const JPEG = Buffer.from('ffd8ffe000104a464946', 'hex');
type Item = {
  id: string;
  name: string;
  parent: string;
  mimeType: string;
  modifiedTime: string;
  size: string;
  appProperties?: Record<string, string>;
  properties?: Record<string, string>;
};

/** In-memory stand-in for the parts of DriveStorageClient the website uploads use. */
function fakeDrive(options: { library?: boolean; foreign?: string[] } = {}) {
  const folders = new Map<string, string>(); // "parent/name" → id
  const files: Item[] = [];
  const sessions: {
    parent: string;
    name: string;
    appProperties: Record<string, string>;
    properties?: Record<string, string>;
  }[] = [];
  const foreign = new Set(options.foreign || []);
  let n = 0;
  const id = (p: string) => `${p}_${String(++n).padStart(10, '0')}`;
  if (options.library !== false) folders.set('root/Melody Website', 'rootfolder0001');
  const drive = {
    async findFolder(name: string, parent: string) {
      return folders.get(`${parent}/${name}`);
    },
    async folder(root: string, names: string[]) {
      let parent = root;
      for (const name of names) {
        const key = `${parent}/${name}`;
        if (!folders.has(key)) folders.set(key, id('folder'));
        parent = folders.get(key)!;
      }
      return parent;
    },
    async listFiles(parent: string) {
      return files.filter((f) => f.parent === parent);
    },
    async startResumable(input: (typeof sessions)[number]) {
      sessions.push(input);
      return 'https://www.googleapis.com/upload/drive/v3/files?upload_id=x';
    },
    async metadata(fileId: string) {
      const f = files.find((x) => x.id === fileId);
      if (!f) throw new Error('NOT_FOUND');
      return { ...f, parents: [f.parent], trashed: false };
    },
    async head() {
      return JPEG;
    },
    async updateFile(
      fileId: string,
      change: { addParents?: string; removeParents?: string; properties?: Record<string, string> },
    ) {
      if (foreign.has(fileId)) throw new Error('403');
      const f = files.find((x) => x.id === fileId)!;
      if (change.addParents) f.parent = change.addParents;
      if (change.properties) f.properties = { ...f.properties, ...change.properties };
    },
  };
  /** What Google does when the browser finishes sending the bytes of the last session. */
  const complete = (modifiedTime = '2026-12-10T00:00:00Z') => {
    const s = sessions.at(-1)!;
    const item: Item = {
      id: id('file'),
      name: s.name,
      parent: s.parent,
      mimeType: 'image/jpeg',
      modifiedTime,
      size: '1000',
      appProperties: s.appProperties,
      properties: s.properties,
    };
    files.push(item);
    return item;
  };
  const add = (
    item: Omit<Item, 'mimeType' | 'size' | 'modifiedTime'> & { modifiedTime?: string },
  ) =>
    files.push({
      mimeType: 'image/jpeg',
      size: '1000',
      modifiedTime: '2026-11-01T00:00:00Z',
      ...item,
    });
  return { drive: drive as unknown as DriveStorageClient, folders, files, sessions, complete, add };
}
const upload = {
  filename: 'IMG_01.JPG',
  size: 1000,
  contentType: 'image/jpeg',
  origin: 'https://site.test',
};

describe('Website photos uploaded from Studio', () => {
  it('names a spot upload after the spot and saves its focus as a public property', async () => {
    const fake = fakeDrive();
    const started = await startWebsiteUpload(fake.drive, {
      ...upload,
      target: { slot: 'hero' },
      focus: { x: 40.4, y: 25 },
    });
    const session = fake.sessions[0]!;
    expect(session.name).toBe('hero.jpg');
    expect(session.parent).toBe(fake.folders.get('rootfolder0001/promotion'));
    expect(session.properties).toEqual({ melodyFocus: '40,25' });
    expect(session.appProperties.melody_website_upload).toBe(started.token);
  });

  it('numbers Sample uploads after the highest existing number', async () => {
    const fake = fakeDrive();
    const parent = await fake.drive.folder('rootfolder0001', ['Sample', 'fes']);
    fake.add({ id: 'aaaaaaaaaa1', name: '07-asuka.jpg', parent });
    fake.add({ id: 'aaaaaaaaaa2', name: 'notes.jpg', parent });
    await startWebsiteUpload(fake.drive, {
      ...upload,
      filename: 'Ảnh Cosplay Đẹp (1).JPG',
      target: { sample: 'fes' },
    });
    expect(fake.sessions[0]!.name).toBe('08-anh-cosplay-dep-1.jpg');
    expect(nextSampleNumber([])).toBe('01');
    expect(sampleBaseName('12_raiden shogun.png')).toBe('raiden-shogun');
  });

  it('refuses unknown spots, wrong types, big files and a missing library', async () => {
    const fake = fakeDrive();
    await expect(
      startWebsiteUpload(fake.drive, { ...upload, target: { slot: 'behind-13' } }),
    ).rejects.toMatchObject({ code: 'UNKNOWN_SLOT' });
    await expect(
      startWebsiteUpload(fake.drive, {
        ...upload,
        contentType: 'image/gif',
        target: { slot: 'hero' },
      }),
    ).rejects.toMatchObject({ code: 'INVALID_FILE' });
    await expect(
      startWebsiteUpload(fake.drive, { ...upload, size: 20_000_001, target: { slot: 'hero' } }),
    ).rejects.toMatchObject({ code: 'TOO_LARGE' });
    await expect(
      startWebsiteUpload(fakeDrive({ library: false }).drive, {
        ...upload,
        target: { slot: 'hero' },
      }),
    ).rejects.toMatchObject({ code: 'WEBSITE_LIBRARY_MISSING' });
  });

  it('moves the older photo of the same spot to promotion/_cu and keeps hand-dropped ones', async () => {
    const fake = fakeDrive({ foreign: ['handdropped1'] });
    const promotion = await fake.drive.folder('rootfolder0001', ['promotion']);
    fake.add({ id: 'olderhero01', name: 'hero.png', parent: promotion });
    fake.add({ id: 'handdropped1', name: 'Hero.JPG', parent: promotion });
    fake.add({ id: 'otherspot01', name: 'behind-1.jpg', parent: promotion });
    const { token } = await startWebsiteUpload(fake.drive, { ...upload, target: { slot: 'hero' } });
    const created = fake.complete();
    const result = await finishWebsiteUpload(fake.drive, {
      target: { slot: 'hero' },
      token,
      fileId: created.id,
    });
    expect(result).toEqual({ id: created.id, name: 'hero.jpg', olderKept: 1 });
    const archive = fake.folders.get(`${promotion}/_cu`);
    expect(fake.files.find((f) => f.id === 'olderhero01')!.parent).toBe(archive);
    expect(fake.files.find((f) => f.id === 'otherspot01')!.parent).toBe(promotion);
    expect(fake.files.find((f) => f.id === created.id)!.parent).toBe(promotion);
  });

  it('only accepts the exact file its upload session created', async () => {
    const fake = fakeDrive();
    const { token } = await startWebsiteUpload(fake.drive, { ...upload, target: { slot: 'hero' } });
    const created = fake.complete();
    await expect(
      finishWebsiteUpload(fake.drive, {
        target: { slot: 'hero' },
        token: crypto.randomUUID(),
        fileId: created.id,
      }),
    ).rejects.toMatchObject({ code: 'UPLOAD_CONFLICT' });
    await expect(
      finishWebsiteUpload(fake.drive, {
        target: { slot: 'about-portrait' },
        token,
        fileId: created.id,
      }),
    ).rejects.toMatchObject({ code: 'UPLOAD_CONFLICT' });
  });

  it('updates the focus point and takes a photo off the website without deleting it', async () => {
    const fake = fakeDrive();
    const promotion = await fake.drive.folder('rootfolder0001', ['promotion']);
    fake.add({ id: 'portrait001', name: 'about-portrait.jpg', parent: promotion });
    await expect(setSlotFocus(fake.drive, 'about-portrait', { x: 10, y: 90 })).resolves.toEqual({
      focus: { x: 10, y: 90 },
    });
    expect(fake.files[0]!.properties).toEqual({ melodyFocus: '10,90' });
    await removeWebsiteImage(fake.drive, { slot: 'about-portrait' });
    expect(fake.files[0]!.parent).toBe(fake.folders.get(`${promotion}/_cu`));
    await expect(setSlotFocus(fake.drive, 'about-portrait', { x: 1, y: 1 })).rejects.toMatchObject({
      code: 'DRIVE_FILE_NOT_STUDIO',
    });
  });
});
