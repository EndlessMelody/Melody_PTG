import { randomUUID } from 'node:crypto';
import { AppError } from '../config';
import type { Mode } from '../../portal/types';
import type { DriveStorageClient } from './google';
import { looksLike, originalTypes } from './originals';
import { WEBSITE_FOLDER_NAME } from './website-library';
import {
  formatFocus,
  matchDriveSlots,
  parseFocus,
  slotByName,
  slotNameOf,
  websiteSlots,
  type Focus,
} from '../../portal/drive-slots';
import { driveConfigured, driveSnapshot, drivePhotoUrl } from '../drive';

/**
 * Studio "Ảnh website": photos dropped in Studio go straight to the Studio-created
 * "Melody Website" Drive folder, named after their website spot (`hero.jpg`, `behind-3.png`)
 * or numbered inside Sample/<mode>. The browser sends the bytes to Google itself (resumable
 * session), so the 4.5 MB Vercel body limit never applies.
 */

/** Same limit as the public media route, which refuses to serve anything bigger. */
export const WEBSITE_IMAGE_MAX = 20_000_000;
/** Older files a new upload replaces are moved here rather than deleted. */
export const ARCHIVE_FOLDER_NAME = '_cu';
const MODES: Mode[] = ['fes', 'studio', 'outdoor'];

export type WebsiteTarget = { slot: string } | { sample: Mode };

const missingLibrary = () =>
  new AppError(
    409,
    'WEBSITE_LIBRARY_MISSING',
    'Chưa có thư mục “Melody Website”. Vào Studio Desk → Cài đặt & nhật ký → Thư viện ảnh website → Tạo thư mục website trước.',
  );
const notOurs = () =>
  new AppError(
    409,
    'DRIVE_FILE_NOT_STUDIO',
    'Ảnh này được thả trực tiếp trên Google Drive nên Studio không sửa được. Hãy tải ảnh lên lại qua Studio.',
  );

async function libraryRoot(drive: DriveStorageClient) {
  const root = await drive.findFolder(WEBSITE_FOLDER_NAME, 'root');
  if (!root) throw missingLibrary();
  return root;
}

/** The folder a target's files live in; folders missing from an older setup are recreated. */
async function targetFolder(drive: DriveStorageClient, root: string, target: WebsiteTarget) {
  return 'slot' in target
    ? drive.folder(root, ['promotion'])
    : drive.folder(root, ['Sample', target.sample]);
}

function validTarget(target: WebsiteTarget) {
  if ('slot' in target) {
    if (!slotByName(target.slot))
      throw new AppError(400, 'UNKNOWN_SLOT', 'Vị trí ảnh không tồn tại.');
  } else if (!MODES.includes(target.sample)) throw new AppError(400, 'UNKNOWN_SLOT');
}

/** `Ảnh Cosplay (1).JPG` → `anh-cosplay-1`, safe for a Drive name and readable as a title. */
export function sampleBaseName(filename: string) {
  const base = filename
    .replace(/\.[^.]+$/, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/^\d+[-_\s]+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || 'anh';
}

/** Next `NN-` number in a Sample folder, after the highest one already there. */
export function nextSampleNumber(names: string[]) {
  const highest = Math.max(0, ...names.map((n) => Number(/^(\d+)[-_\s]/.exec(n)?.[1] || 0)));
  return String(highest + 1).padStart(2, '0');
}

export async function startWebsiteUpload(
  drive: DriveStorageClient,
  input: {
    target: WebsiteTarget;
    filename: string;
    size: number;
    contentType: string;
    focus?: Focus;
    origin: string;
  },
) {
  validTarget(input.target);
  const extension = originalTypes[input.contentType];
  if (!extension) throw new AppError(400, 'INVALID_FILE', 'Chỉ nhận ảnh JPG, PNG, WebP hoặc AVIF.');
  if (input.size > WEBSITE_IMAGE_MAX)
    throw new AppError(
      413,
      'TOO_LARGE',
      'Ảnh lớn hơn 20 MB. Hãy xuất lại ảnh nhỏ hơn (cạnh dài khoảng 3000–4000 px là đủ đẹp).',
    );
  const root = await libraryRoot(drive);
  const parent = await targetFolder(drive, root, input.target);
  let name: string;
  if ('slot' in input.target) name = `${input.target.slot}.${extension}`;
  else {
    const existing = (await drive.listFiles(parent)).map((f) => f.name);
    name = `${nextSampleNumber(existing)}-${sampleBaseName(input.filename)}.${extension}`;
  }
  const token = randomUUID();
  const sessionUrl = await drive.startResumable({
    parent,
    name,
    contentType: input.contentType,
    size: input.size,
    origin: input.origin,
    appProperties: { melody_website_upload: token },
    ...(input.focus ? { properties: { melodyFocus: formatFocus(input.focus) } } : {}),
  });
  return { token, sessionUrl, name, chunkSize: 64 * 256 * 1024 };
}

/** Best-effort refresh so the website shows the change now instead of within 5 minutes. */
async function refreshWebsite() {
  if (!driveConfigured()) return;
  await driveSnapshot(true).catch(() => undefined);
}

async function archive(drive: DriveStorageClient, root: string, id: string, from: string) {
  const archiveFolder = await drive.folder(root, ['promotion', ARCHIVE_FOLDER_NAME]);
  await drive.updateFile(id, { addParents: archiveFolder, removeParents: from });
}

export async function finishWebsiteUpload(
  drive: DriveStorageClient,
  input: { target: WebsiteTarget; token: string; fileId: string },
) {
  validTarget(input.target);
  const root = await libraryRoot(drive);
  const parent = await targetFolder(drive, root, input.target);
  const meta = await drive.metadata(input.fileId);
  // The browser reports the file id; only accept the exact file this upload session created.
  if (
    meta.appProperties?.melody_website_upload !== input.token ||
    meta.trashed ||
    !meta.parents?.includes(parent) ||
    ('slot' in input.target && slotNameOf(meta.name || '') !== input.target.slot) ||
    !meta.mimeType ||
    !originalTypes[meta.mimeType] ||
    Number(meta.size) > WEBSITE_IMAGE_MAX
  )
    throw new AppError(
      409,
      'UPLOAD_CONFLICT',
      'Tệp trên Drive không khớp lần upload này. Hãy tải lại.',
    );
  if (!looksLike(meta.mimeType, await drive.head(meta.id))) {
    await archive(drive, root, meta.id, parent).catch(() => undefined);
    throw new AppError(400, 'INVALID_FILE', 'Tệp không phải ảnh hợp lệ.');
  }
  // Older files for the same spot move to promotion/_cu/ (Studio can only move its own files;
  // a file dropped by hand on Drive stays, but the newest file wins on the website anyway).
  let kept = 0;
  if ('slot' in input.target) {
    const slot = input.target.slot;
    for (const file of await drive.listFiles(parent)) {
      if (file.id === meta.id || slotNameOf(file.name) !== slot) continue;
      await archive(drive, root, file.id, parent).catch(() => {
        kept += 1;
      });
    }
  }
  await refreshWebsite();
  return { id: meta.id, name: meta.name || '', olderKept: kept };
}

/** The Studio-uploaded file currently filling a spot (newest first). */
async function slotFile(drive: DriveStorageClient, slot: string) {
  if (!slotByName(slot)) throw new AppError(400, 'UNKNOWN_SLOT', 'Vị trí ảnh không tồn tại.');
  const root = await libraryRoot(drive);
  const parent = await drive.folder(root, ['promotion']);
  const files = (await drive.listFiles(parent))
    .filter((f) => slotNameOf(f.name) === slot)
    .sort((a, b) => Date.parse(b.modifiedTime || '0') - Date.parse(a.modifiedTime || '0'));
  return { root, parent, file: files[0] };
}

export async function setSlotFocus(drive: DriveStorageClient, slot: string, focus: Focus) {
  const { file } = await slotFile(drive, slot);
  if (!file) throw notOurs();
  await drive.updateFile(file.id, { properties: { melodyFocus: formatFocus(focus) } });
  await refreshWebsite();
  return { focus: parseFocus(formatFocus(focus))! };
}

/** Takes a photo off the website: moved to promotion/_cu/ (or out of Sample) — never deleted. */
export async function removeWebsiteImage(
  drive: DriveStorageClient,
  target: { slot: string } | { fileId: string; sample: Mode },
) {
  if ('slot' in target) {
    const { root, parent, file } = await slotFile(drive, target.slot);
    if (!file) throw notOurs();
    await archive(drive, root, file.id, parent);
  } else {
    validTarget({ sample: target.sample });
    const root = await libraryRoot(drive);
    const parent = await targetFolder(drive, root, { sample: target.sample });
    const meta = await drive.metadata(target.fileId).catch(() => null);
    if (!meta || !meta.parents?.includes(parent)) throw notOurs();
    await archive(drive, root, meta.id, parent).catch(() => {
      throw notOurs();
    });
  }
  await refreshWebsite();
  return { removed: true };
}

export interface WebsiteImageFile {
  id: string;
  name: string;
  url: string;
  modifiedTime: string;
  focus: Focus | null;
}

/** What the website shows today, read the way the website reads it (public API key). */
export async function websiteImages() {
  const toFile = (f: {
    id: string;
    name: string;
    modifiedTime?: string;
    properties?: Record<string, string>;
  }): WebsiteImageFile => ({
    id: f.id,
    name: f.name,
    url: drivePhotoUrl(f.id),
    modifiedTime: f.modifiedTime || '',
    focus: parseFocus(f.properties?.melodyFocus) || null,
  });
  const empty = {
    readable: false,
    checkedAt: 0,
    slots: websiteSlots.map((slot) => ({
      ...slot,
      file: null as WebsiteImageFile | null,
      duplicates: 0,
    })),
    samples: { fes: [], studio: [], outdoor: [] } as Record<Mode, WebsiteImageFile[]>,
    tooLarge: [] as { name: string; folder: string; megabytes: number }[],
  };
  if (!driveConfigured()) return empty;
  const snapshot = await driveSnapshot().catch(() => null);
  if (!snapshot) return empty;
  const match = matchDriveSlots(snapshot.promotion);
  return {
    readable: true,
    checkedAt: snapshot.checkedAt,
    tooLarge: (snapshot.tooLarge || []).map((f) => ({
      name: f.name,
      folder: f.folder,
      megabytes: Math.round(Number(f.size || 0) / 100_000) / 10,
    })),
    slots: websiteSlots.map((slot) => ({
      ...slot,
      file: match.chosen[slot.name] ? toFile(match.chosen[slot.name]!) : null,
      duplicates: Math.max(0, (match.duplicates[slot.name]?.length || 1) - 1),
    })),
    samples: Object.fromEntries(
      MODES.map((mode) => [mode, snapshot.sample.filter((f) => f.mode === mode).map(toFile)]),
    ) as Record<Mode, WebsiteImageFile[]>,
  };
}
