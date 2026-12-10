import { describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import type { DriveStorageClient } from './google';
import { sampleImages, setupWebsiteLibrary } from './website-library';

/** In-memory stand-in for the app-created part of a Drive. */
function fakeDrive() {
  const folders = new Map<string, string>(); // `${parent}/${name}` -> id
  const uploads: { parent: string; name: string }[] = [];
  const shared: string[] = [];
  let n = 0;
  const create = (name: string, parent = 'root') => {
    const id = `folder_id_${++n}`.padEnd(12, '0');
    folders.set(`${parent}/${name}`, id);
    return id;
  };
  const drive = {
    findFolder: vi.fn(async (name: string, parent: string) => folders.get(`${parent}/${name}`)),
    createFolder: vi.fn(async (name: string, parent?: string) => create(name, parent)),
    shareWithAnyone: vi.fn(async (id: string) => void shared.push(id)),
    folder: vi.fn(async (root: string, names: string[]) => {
      let parent = root;
      for (const name of names) parent = folders.get(`${parent}/${name}`) || create(name, parent);
      return parent;
    }),
    upload: vi.fn(async (parent: string, name: string) => {
      uploads.push({ parent, name });
      return { id: `file_id_${uploads.length}`.padEnd(12, '0') };
    }),
  };
  return { drive: drive as unknown as DriveStorageClient, folders, uploads, shared };
}
const fewSamples = async () => [{ name: 'about-portrait.jpg', bytes: new Uint8Array([1]) }];

describe('website library setup', () => {
  it('creates the public tree, shares only the top folder and keeps test images in _mau-thu', async () => {
    const { drive, folders, uploads, shared } = fakeDrive();
    const result = await setupWebsiteLibrary(drive, fewSamples);
    const root = folders.get('root/Melody Website')!;
    expect(result).toMatchObject({ rootId: root, created: true, samplesAdded: 1 });
    expect(shared).toEqual([root]);
    const sample = folders.get(`${root}/Sample`)!;
    for (const name of ['fes', 'studio', 'outdoor'])
      expect(folders.has(`${sample}/${name}`)).toBe(true);
    expect(folders.has(`${root}/promotion`)).toBe(true);
    const testFolder = folders.get(`${root}/_mau-thu`)!;
    expect(uploads).toEqual([
      { parent: testFolder, name: 'about-portrait.jpg' },
      { parent: root, name: 'HUONG-DAN.txt' },
    ]);
  });

  it('is safe to run again: reuses the folder and adds no duplicate test images', async () => {
    const { drive, uploads } = fakeDrive();
    const first = await setupWebsiteLibrary(drive, fewSamples);
    const second = await setupWebsiteLibrary(drive, fewSamples);
    expect(second).toMatchObject({ rootId: first.rootId, created: false, samplesAdded: 0 });
    expect(uploads).toHaveLength(2);
  });

  it('renders every test image as a real JPEG named after its target', async () => {
    const images = await sampleImages();
    expect(images.map((i) => i.name)).toContain('about-portrait.jpg');
    for (const image of images)
      expect((await sharp(Buffer.from(image.bytes)).metadata()).format).toBe('jpeg');
  });
});
