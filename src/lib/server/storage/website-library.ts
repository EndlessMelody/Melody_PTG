import sharp from 'sharp';
import type { DriveStorageClient } from './google';
import { env } from '../config';
import { driveConfigured, driveSnapshot } from '../drive';

/**
 * One-click setup of the public website photo library on the owner's Drive.
 *
 * The public site reads this folder with a read-only API key, which cannot create anything, so
 * Studio uses its OAuth connection (drive.file scope) to build the folder tree, share it as
 * "anyone with the link can view" and drop a few labelled test images into `_mau-thu/`. That
 * folder is never read by the website: test images only appear if the owner moves them into
 * Sample/… or promotion/ on purpose.
 */
export const WEBSITE_FOLDER_NAME = 'Melody Website';
export const SAMPLE_FOLDER_NAME = '_mau-thu';
const TREE = [
  ['Sample'],
  ['Sample', 'fes'],
  ['Sample', 'studio'],
  ['Sample', 'outdoor'],
  ['promotion'],
];

export interface SampleImage {
  name: string;
  bytes: Uint8Array;
}

const SAMPLES: { name: string; width: number; height: number; hue: number }[] = [
  { name: 'about-portrait.jpg', width: 1200, height: 1500, hue: 250 },
  { name: 'behind-1.jpg', width: 1600, height: 1200, hue: 210 },
  { name: 'behind-2.jpg', width: 1600, height: 1200, hue: 280 },
  { name: '01-fes-mau.jpg', width: 1200, height: 1500, hue: 330 },
  { name: '01-studio-mau.jpg', width: 1200, height: 1500, hue: 190 },
  { name: '01-outdoor-mau.jpg', width: 1200, height: 1500, hue: 140 },
];

/** Plain gradient cards with the target file name; ASCII only so any server font renders. */
export async function sampleImages(): Promise<SampleImage[]> {
  return Promise.all(
    SAMPLES.map(async ({ name, width, height, hue }) => {
      const label = name.replace(/\.jpg$/, '');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="hsl(${hue},55%,62%)"/><stop offset="1" stop-color="hsl(${hue + 40},45%,18%)"/>
  </linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <rect x="6%" y="6%" width="88%" height="88%" fill="none" stroke="white" stroke-opacity=".55" stroke-width="4"/>
  <text x="50%" y="46%" text-anchor="middle" font-family="sans-serif" font-size="${Math.round(width / 11)}" font-weight="700" fill="white">MAU THU</text>
  <text x="50%" y="56%" text-anchor="middle" font-family="monospace" font-size="${Math.round(width / 22)}" fill="white">${label}</text>
</svg>`;
      const bytes = await sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toBuffer();
      return { name, bytes: new Uint8Array(bytes) };
    }),
  );
}

const GUIDE = `MELODY WEBSITE - THU VIEN ANH CONG KHAI

Sample/fes, Sample/studio, Sample/outdoor
  Moi anh dat truc tiep o day tu hien tren trang anh mau (sap xep theo ten, vd 01-, 02-).

promotion/
  Dat DUNG TEN de tu hien thi tren trang gioi thieu:
    about-portrait   -> anh chan dung
    behind-1 ... behind-12 -> anh hau truong
  Duoi .jpg .png .webp .avif deu duoc. Anh ten khac chi hien khi chon trong Studio.

_mau-thu/
  Anh thu. Website KHONG doc thu muc nay. Keo mot anh vao Sample/... hoac promotion/ de thu,
  roi keo ra lai. Xoa thu muc nay khi khong can.

Luu y: thu muc nay chia se "Bat ky ai co duong lien ket deu xem duoc".
Dung de anh rieng tu hoac anh cua khach o day.
`;

export interface WebsiteLibraryResult {
  rootId: string;
  url: string;
  created: boolean;
  samplesAdded: number;
}

export async function setupWebsiteLibrary(
  drive: DriveStorageClient,
  makeSamples: () => Promise<SampleImage[]> = sampleImages,
): Promise<WebsiteLibraryResult> {
  const existing = await drive.findFolder(WEBSITE_FOLDER_NAME, 'root');
  const rootId = existing || (await drive.createFolder(WEBSITE_FOLDER_NAME));
  // Sharing the top folder covers everything inside it, including folders added later.
  await drive.shareWithAnyone(rootId);
  for (const path of TREE) await drive.folder(rootId, path);
  let samplesAdded = 0;
  if (!(await drive.findFolder(SAMPLE_FOLDER_NAME, rootId))) {
    const samples = await drive.folder(rootId, [SAMPLE_FOLDER_NAME]);
    for (const image of await makeSamples()) {
      await drive.upload(samples, image.name, image.bytes, 'image/jpeg');
      samplesAdded += 1;
    }
    await drive.upload(rootId, 'HUONG-DAN.txt', new TextEncoder().encode(GUIDE), 'text/plain');
  }
  return {
    rootId,
    url: `https://drive.google.com/drive/folders/${rootId}`,
    created: !existing,
    samplesAdded,
  };
}

export interface WebsiteLibraryStatus {
  rootId: string | null;
  url: string | null;
  apiKeySet: boolean;
  rootIdSet: boolean;
  /** MELODY_DRIVE_ROOT_ID points at the folder Studio created. */
  rootMatches: boolean;
  /** The website's read-only key can list the configured folder. */
  readable: boolean;
  readError: string | null;
  counts: { sample: number; promotion: number } | null;
}

export async function websiteLibraryStatus(
  drive: DriveStorageClient | null,
): Promise<WebsiteLibraryStatus> {
  const rootId = drive ? (await drive.findFolder(WEBSITE_FOLDER_NAME, 'root')) || null : null;
  const configuredRoot = env('MELODY_DRIVE_ROOT_ID');
  const status: WebsiteLibraryStatus = {
    rootId,
    url: rootId ? `https://drive.google.com/drive/folders/${rootId}` : null,
    apiKeySet: !!env('MELODY_DRIVE_API_KEY'),
    rootIdSet: !!configuredRoot,
    rootMatches: !!rootId && configuredRoot === rootId,
    readable: false,
    readError: null,
    counts: null,
  };
  if (!driveConfigured()) return status;
  try {
    const snapshot = await driveSnapshot(true);
    status.readable = true;
    status.counts = { sample: snapshot.sample.length, promotion: snapshot.promotion.length };
  } catch (e) {
    status.readError = e instanceof Error ? e.message : 'Không đọc được thư mục.';
  }
  return status;
}
