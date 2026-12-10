import { env, AppError } from './config';
import type { PromotionContent, Mode } from '../portal/types';
import {
  BEHIND_SCENES_SLOTS,
  DEMO_SLOTS,
  GEAR_SLOTS,
  SETUP_SLOTS,
  matchDriveSlots,
  parseFocus,
  type Focus,
} from '../portal/drive-slots';

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  resourceKey?: string;
  /** Public custom properties (readable with the API key), e.g. melodyFocus. */
  properties?: Record<string, string>;
}
export interface DrivePhoto {
  id: string;
  key: string;
  url: string;
  title: string;
  alt: string;
  category: string;
  credit: string;
  modes: string[];
  moods: string[];
}
export interface DriveSnapshot {
  folders: Record<string, string>;
  sample: (DriveFile & { mode: Mode })[];
  promotion: DriveFile[];
  /** Images the website cannot serve (over 20 MB): shown to Studio, never to visitors. */
  tooLarge?: (DriveFile & { folder: string })[];
  checkedAt: number;
}
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
/** The media route refuses bigger downloads, so such files never reach a page. */
export const DRIVE_IMAGE_MAX = 20_000_000;
const oversized = (f: DriveFile) => Number(f.size || 0) > DRIVE_IMAGE_MAX;
export const driveConfigured = () => !!(env('MELODY_DRIVE_API_KEY') && env('MELODY_DRIVE_ROOT_ID'));
const validId = /^[\w-]{10,200}$/;

/** Read-only public-folder client. Injectable transport keeps API boundary tests deterministic. */
export class DriveEngine {
  private resourceKeys = new Map<string, string>();
  constructor(
    private key: string,
    private root: string,
    private transport: typeof fetch = fetch,
    rootResourceKey = '',
  ) {
    if (rootResourceKey) this.resourceKeys.set(root, rootResourceKey);
  }
  async request(
    path: string,
    params: Record<string, string>,
    resource?: { id: string; key?: string },
  ) {
    const url = new URL(`https://www.googleapis.com/drive/v3/${path}`);
    Object.entries({ ...params, key: this.key }).forEach(([k, v]) => url.searchParams.set(k, v));
    const response = await this.transport(url, {
      signal: AbortSignal.timeout(15000),
      ...(resource?.key
        ? { headers: { 'X-Goog-Drive-Resource-Keys': `${resource.id}/${resource.key}` } }
        : {}),
    });
    if (!response.ok)
      throw new AppError(
        response.status === 429 ? 429 : 503,
        'DRIVE_UNAVAILABLE',
        'Không thể đọc thư viện Drive. Kiểm tra quyền chia sẻ và API key rồi thử lại.',
      );
    return response;
  }
  async list(parent: string): Promise<DriveFile[]> {
    if (!validId.test(parent)) throw new AppError(400, 'DRIVE_FOLDER_INVALID');
    const files: DriveFile[] = [];
    const tokens = new Set<string>();
    let pageToken = '';
    do {
      const response = await this.request(
        'files',
        {
          q: `'${parent}' in parents and trashed = false`,
          pageSize: '1000',
          fields: 'nextPageToken,files(id,name,mimeType,modifiedTime,size,resourceKey,properties)',
          ...(pageToken ? { pageToken } : {}),
        },
        { id: parent, key: this.resourceKeys.get(parent) },
      );
      const data = (await response.json()) as { files?: DriveFile[]; nextPageToken?: string };
      files.push(...(data.files || []));
      for (const file of data.files || [])
        if (file.resourceKey) this.resourceKeys.set(file.id, file.resourceKey);
      pageToken = data.nextPageToken || '';
      if (pageToken && tokens.has(pageToken)) throw new AppError(503, 'DRIVE_PAGINATION_ERROR');
      tokens.add(pageToken);
      if (files.length > 10000) throw new AppError(422, 'DRIVE_LIBRARY_TOO_LARGE');
    } while (pageToken);
    return files.sort(
      (a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }) || a.id.localeCompare(b.id),
    );
  }
  folder(files: DriveFile[], name: string) {
    // Folder names match regardless of capitals or stray spaces: `Fes`, `fes ` and `FES` all count.
    const wanted = name.toLowerCase();
    const matches = files.filter(
      (f) =>
        f.mimeType === 'application/vnd.google-apps.folder' &&
        f.name.trim().toLowerCase() === wanted,
    );
    if (matches.length !== 1)
      throw new AppError(
        422,
        'DRIVE_FOLDER_STRUCTURE',
        `Cần đúng một thư mục “${name}”. Tìm thấy ${matches.length}.`,
      );
    return matches[0]!.id;
  }
  async snapshot(): Promise<DriveSnapshot> {
    const root = await this.list(this.root);
    const sample = this.folder(root, 'Sample');
    const promotion = this.folder(root, 'promotion');
    const categories = await this.list(sample);
    const folders = {
      sample,
      promotion,
      fes: this.folder(categories, 'fes'),
      studio: this.folder(categories, 'studio'),
      outdoor: this.folder(categories, 'outdoor'),
    };
    const [fes, studio, outdoor, promos] = await Promise.all([
      this.list(folders.fes),
      this.list(folders.studio),
      this.list(folders.outdoor),
      this.list(promotion),
    ]);
    const image = (f: DriveFile) => imageTypes.has(f.mimeType);
    const usable = (f: DriveFile) => image(f) && !oversized(f);
    const big = (files: DriveFile[], folder: string) =>
      files.filter((f) => image(f) && oversized(f)).map((f) => ({ ...f, folder }));
    return {
      folders,
      sample: [
        ...fes.filter(usable).map((f) => ({ ...f, mode: 'fes' as const })),
        ...studio.filter(usable).map((f) => ({ ...f, mode: 'studio' as const })),
        ...outdoor.filter(usable).map((f) => ({ ...f, mode: 'outdoor' as const })),
      ],
      promotion: promos.filter(usable),
      tooLarge: [
        ...big(fes, 'Sample/fes'),
        ...big(studio, 'Sample/studio'),
        ...big(outdoor, 'Sample/outdoor'),
        ...big(promos, 'promotion'),
      ],
      checkedAt: Date.now(),
    };
  }
  async bytes(id: string, resourceKey?: string) {
    if (!validId.test(id)) throw new AppError(404, 'NOT_FOUND');
    const response = await this.request(
      `files/${id}`,
      { alt: 'media' },
      { id, key: resourceKey || this.resourceKeys.get(id) },
    );
    if (Number(response.headers.get('content-length') || 0) > DRIVE_IMAGE_MAX)
      throw new AppError(413, 'DRIVE_IMAGE_TOO_LARGE');
    const reader = response.body?.getReader();
    if (!reader) throw new AppError(503, 'DRIVE_UNAVAILABLE');
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > DRIVE_IMAGE_MAX) {
        await reader.cancel();
        throw new AppError(413, 'DRIVE_IMAGE_TOO_LARGE');
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  }
}
export const driveEngine = () => {
  if (!driveConfigured())
    throw new AppError(503, 'DRIVE_NOT_CONFIGURED', 'Chưa cấu hình Google Drive.');
  return new DriveEngine(
    env('MELODY_DRIVE_API_KEY'),
    env('MELODY_DRIVE_ROOT_ID'),
    fetch,
    env('MELODY_DRIVE_ROOT_RESOURCE_KEY'),
  );
};
let cache: { source: string; promise: Promise<DriveSnapshot>; expires: number } | undefined;
export function driveSnapshot(force = false) {
  const source = `${env('MELODY_DRIVE_ROOT_ID')}:${env('MELODY_DRIVE_ROOT_RESOURCE_KEY')}:${env('MELODY_DRIVE_API_KEY')}`;
  if (!force && cache?.source === source && cache.expires > Date.now()) return cache.promise;
  const promise = driveEngine().snapshot();
  cache = { source, promise, expires: Date.now() + 300000 };
  promise.catch(() => {
    if (cache?.promise === promise) cache = undefined;
  });
  return promise;
}
export const drivePhotoUrl = (id: string) => `/api/public/drive/media/${id}.webp`;
export function drivePhotos(snapshot: DriveSnapshot, content?: PromotionContent): DrivePhoto[] {
  return snapshot.sample.map((file) => {
    const detail = content?.drivePhotoDetails?.[file.id];
    const title =
      detail?.title ||
      file.name
        .replace(/\.[^.]+$/, '')
        .replace(/^\d+[-_\s]+/, '')
        .replace(/[_-]+/g, ' ');
    return {
      id: file.id,
      key: `drive:${file.id}`,
      url: drivePhotoUrl(file.id),
      title,
      alt: detail?.alt || title,
      credit: detail?.credit || '',
      category: file.mode === 'fes' ? 'FES' : file.mode === 'studio' ? 'Studio' : 'Outdoor',
      modes: [file.mode],
      moods: [],
    };
  });
}
export async function validateDriveReferences(content: PromotionContent) {
  const ids = [
    ...JSON.stringify(content).matchAll(/\/api\/public\/drive\/media\/([\w-]+)\.webp/g),
  ].map((m) => m[1]!);
  if (!ids.length) return;
  const snapshot = await driveSnapshot(true);
  const known = new Set([...snapshot.sample, ...snapshot.promotion].map((f) => f.id));
  if (ids.some((id) => !known.has(id)))
    throw new AppError(
      422,
      'PHOTO_UNAVAILABLE',
      'Một ảnh Drive đã bị gỡ hoặc chuyển khỏi thư mục. Hãy chọn lại ảnh trước khi xuất bản.',
    );
}

/** Files in promotion/ that currently fill a named website spot (see drive-slots.ts). */
export const driveSlotFiles = (snapshot: DriveSnapshot) =>
  matchDriveSlots(snapshot.promotion).chosen;

/**
 * Drive files named after a spot win over photos picked in Studio (see drive-slots.ts):
 * `hero`, `card-*`, `about-portrait`, `behind-N`, `gear-N`, `setup-N`, `demo-N`. A numbered
 * spot replaces the Nth item's photo and keeps its text; `behind-N` and `demo-N` add an item
 * when there is none yet. Focus points saved on the files go to `content.driveFocus`.
 */
export function applyDriveSlots(
  content: PromotionContent,
  snapshot: DriveSnapshot,
): PromotionContent {
  const chosen = driveSlotFiles(snapshot);
  if (!Object.keys(chosen).length) return content;
  const url = (name: string) => (chosen[name] ? drivePhotoUrl(chosen[name]!.id) : '');
  const driveFocus: Record<string, Focus> = { ...content.driveFocus };
  for (const [name, file] of Object.entries(chosen)) {
    const focus = parseFocus(file.properties?.melodyFocus);
    if (focus) driveFocus[name] = focus;
  }
  const next: PromotionContent = { ...content, driveFocus };
  if (url('hero')) {
    next.heroImage = url('hero');
    next.heroFocal = driveFocus.hero || { x: 50, y: 50 };
  }
  const cards = ['cosplay', 'portrait', 'outdoor'].filter((c) => url(`card-${c}`));
  if (cards.length) next.driveCards = Object.fromEntries(cards.map((c) => [c, url(`card-${c}`)]));
  const about = {
    ...content.about,
    behindScenes: [...content.about.behindScenes],
    setups: [...content.about.setups],
  };
  if (url('about-portrait')) about.portrait = url('about-portrait');
  for (let n = 1; n <= BEHIND_SCENES_SLOTS; n += 1) {
    const photo = url(`behind-${n}`);
    if (!photo) continue;
    const existing = about.behindScenes[n - 1];
    if (existing) about.behindScenes[n - 1] = { ...existing, url: photo };
    else about.behindScenes.push({ id: `drive-behind-${n}`, url: photo, alt: '', caption: '' });
  }
  for (let n = 1; n <= SETUP_SLOTS; n += 1) {
    const photo = url(`setup-${n}`);
    if (photo && about.setups[n - 1])
      about.setups[n - 1] = { ...about.setups[n - 1]!, image: photo };
  }
  next.about = about;
  next.gear = content.gear.map((item, i) =>
    i < GEAR_SLOTS && url(`gear-${i + 1}`) ? { ...item, image: url(`gear-${i + 1}`) } : item,
  );
  const demo = [...content.demoPhotos];
  for (let n = 1; n <= DEMO_SLOTS; n += 1) {
    const photo = url(`demo-${n}`);
    if (!photo) continue;
    if (demo[n - 1]) demo[n - 1] = { ...demo[n - 1]!, url: photo };
    else demo[n - 1] = { url: photo, alt: `Ảnh demo ${n}` };
  }
  // demo-N keeps its place (the demo page shows a placeholder frame for any gap).
  next.demoPhotos = Array.from(demo, (photo, i) => photo || { url: '', alt: `Ảnh demo ${i + 1}` });
  return next;
}
/** @deprecated use applyDriveSlots */
export const applyAboutDriveSlots = applyDriveSlots;

/** Never lets a slow or broken Drive hold up a page: falls back to the content as saved. */
export async function withDriveSlots(content: PromotionContent, waitMs = 2500) {
  if (!driveConfigured()) return content;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const snapshot = await Promise.race([
      driveSnapshot(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), waitMs);
      }),
    ]);
    return snapshot ? applyDriveSlots(content, snapshot) : content;
  } catch {
    return content;
  } finally {
    clearTimeout(timer);
  }
}
