import { ApiError, api } from './ui';

export type OriginalTarget = { bookingId: string; target: 'photo' | 'proof'; targetId: string };
export type OriginalResult = 'saved' | 'skipped';

/** Preview saved, original not: the caller can offer a retry of just the original. */
export class OriginalUploadError extends Error {
  constructor(
    public file: File,
    public original: OriginalTarget,
    reason: string,
  ) {
    super(`${file.name}: đã lưu ảnh xem trước, nhưng bản gốc chưa lên Google Drive (${reason}).`);
  }
}

// Once the server says Drive is off, stop asking for the rest of this page visit.
let driveOff = false;

interface Chunk {
  status: number;
  body: string;
  range: string | null;
}
/** XHR rather than fetch: upload progress events, and Google's 308 is not treated as a redirect. */
function put(url: string, body: Blob | null, range: string, onSent?: (bytes: number) => void) {
  return new Promise<Chunk>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Range', range);
    if (onSent) xhr.upload.onprogress = (e) => onSent(e.loaded);
    xhr.onload = () =>
      resolve({
        status: xhr.status,
        body: xhr.responseText,
        range: xhr.getResponseHeader('Range'),
      });
    xhr.onerror = () => reject(new Error('Mất kết nối khi gửi lên Google Drive.'));
    xhr.ontimeout = xhr.onerror;
    xhr.timeout = 10 * 60 * 1000;
    xhr.send(body);
  });
}
/** "bytes=0-1048575" → next offset 1048576. Null when Google did not expose the header. */
const nextOffset = (range: string | null) => {
  const end = range?.match(/bytes=0-(\d+)/)?.[1];
  return end === undefined ? null : Number(end) + 1;
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sends a file to a Google Drive resumable upload session in chunks, resuming after network
 * errors. Returns the new Drive file id.
 */
export async function sendResumable(
  sessionUrl: string,
  file: Blob,
  chunkSize: number,
  onProgress?: (fraction: number) => void,
): Promise<string> {
  const total = file.size;
  let offset = 0,
    fileId = '',
    failures = 0;
  while (!fileId) {
    const end = Math.min(offset + chunkSize, total);
    try {
      const r = await put(
        sessionUrl,
        file.slice(offset, end),
        `bytes ${offset}-${end - 1}/${total}`,
        (sent) => onProgress?.((offset + sent) / total),
      );
      if (r.status === 200 || r.status === 201) {
        fileId = (JSON.parse(r.body) as { id?: string }).id || '';
        if (!fileId) throw new Error('Google Drive không trả về mã tệp.');
      } else if (r.status === 308) {
        offset = nextOffset(r.range) ?? end;
        failures = 0;
      } else if (r.status === 404 || r.status === 410) {
        throw new Error('Phiên upload đã hết hạn. Hãy thử lại.');
      } else throw new Error(`Google Drive báo lỗi ${r.status}.`);
    } catch (e) {
      if (++failures > 4 || (e instanceof Error && /hết hạn|mã tệp/.test(e.message))) throw e;
      await wait(1000 * 2 ** failures);
      // Ask Google how much it already has, then continue from there.
      const status = await put(sessionUrl, null, `bytes */${total}`).catch(() => null);
      if (status && (status.status === 200 || status.status === 201))
        fileId = (JSON.parse(status.body) as { id?: string }).id || '';
      else if (status?.status === 308) offset = nextOffset(status.range) ?? 0;
    }
  }
  onProgress?.(1);
  return fileId;
}

/**
 * Sends a full-resolution original straight to Google Drive in resumable chunks, then asks the
 * server to verify and link it. Returns 'skipped' when Drive storage is not active.
 */
export async function uploadOriginal(
  file: File,
  target: OriginalTarget,
  onProgress?: (fraction: number) => void,
): Promise<OriginalResult> {
  if (driveOff) return 'skipped';
  let session: { uploadId: string; sessionUrl: string; chunkSize: number };
  try {
    session = await api('/api/admin/originals/start', {
      ...target,
      filename: file.name,
      size: file.size,
      contentType: file.type,
    });
  } catch (e) {
    if (e instanceof ApiError && e.code === 'DRIVE_REQUIRED') {
      driveOff = true;
      return 'skipped';
    }
    if (e instanceof ApiError && e.code === 'DUPLICATE') return 'saved';
    throw e;
  }
  const fileId = await sendResumable(session.sessionUrl, file, session.chunkSize, onProgress);
  await api('/api/admin/originals/finish', {
    bookingId: target.bookingId,
    uploadId: session.uploadId,
    fileId,
  });
  return 'saved';
}
