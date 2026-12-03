import { randomUUID } from 'node:crypto';
import { AppError } from '../config';
import type { DriveStorageClient } from './google';
import { googleConfigured } from './google';
import { driveClient, driveConnection, type Rpc } from './index';
import { unseal } from './seal';

export const MAX_ORIGINAL = 200_000_000;
/** Google requires chunks in multiples of 256 KiB; 16 MiB keeps retries cheap on slow links. */
export const CHUNK_SIZE = 64 * 256 * 1024;
export const originalTypes: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

export interface Upload {
  id: string;
  booking_id: string;
  target: 'photo' | 'proof';
  target_id: string;
  path: string;
  filename: string;
  content_type: string;
  size: number;
  file_id: string | null;
  completed_at: string | null;
  expires_at: string;
}

/** Magic bytes, so a renamed file cannot pose as a photo. */
export function looksLike(contentType: string, b: Uint8Array) {
  const hex = Buffer.from(b).toString('hex');
  const ascii = Buffer.from(b).toString('latin1');
  if (contentType === 'image/jpeg') return hex.startsWith('ffd8ff');
  if (contentType === 'image/png') return hex.startsWith('89504e470d0a1a0a');
  if (contentType === 'image/webp')
    return ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP';
  if (contentType === 'image/avif')
    return ascii.slice(4, 8) === 'ftyp' && /avi[fs]/.test(ascii.slice(8, 32));
  return false;
}

async function activeDrive(rpc: Rpc, client: (t: string) => DriveStorageClient) {
  const connection = await driveConnection(rpc);
  if (!connection?.refresh_token || !connection.write_enabled || !googleConfigured())
    throw new AppError(
      409,
      'DRIVE_REQUIRED',
      'Bản gốc chỉ lưu được khi đã kết nối Google Drive và bật lưu ảnh mới vào Drive.',
    );
  return { connection, drive: client(unseal(connection.refresh_token)) };
}

export async function startOriginal(
  rpc: Rpc,
  input: {
    bookingId: string;
    target: 'photo' | 'proof';
    targetId: string;
    filename: string;
    size: number;
    contentType: string;
    origin: string;
  },
  client: (t: string) => DriveStorageClient = (t) => driveClient(t),
) {
  const ext = originalTypes[input.contentType];
  if (!ext) throw new AppError(400, 'INVALID_FILE', 'Bản gốc cần là JPG, PNG, WebP hoặc AVIF.');
  if (!Number.isInteger(input.size) || input.size <= 0 || input.size > MAX_ORIGINAL)
    throw new AppError(413, 'TOO_LARGE', 'Bản gốc cần nhỏ hơn 200 MB.');
  const { connection, drive } = await activeDrive(rpc, client);
  const id = randomUUID();
  const path = `private/${input.bookingId}/originals/${id}.${ext}`;
  await rpc('melody_original', {
    p_action: 'start',
    p_data: {
      id,
      booking_id: input.bookingId,
      target: input.target,
      target_id: input.targetId,
      path,
      filename: input.filename,
      content_type: input.contentType,
      size: input.size,
    },
  });
  const parent = await drive.folder(connection.root_folder_id, [
    'Bookings',
    input.bookingId,
    'originals',
  ]);
  const sessionUrl = await drive.startResumable({
    parent,
    // Readable name in Drive; the portal itself only uses the file id.
    name: input.filename.replace(/[\\/\u0000-\u001f]/g, '_').slice(0, 200),
    contentType: input.contentType,
    size: input.size,
    origin: input.origin,
    appProperties: { melody_upload: id, melody_booking: input.bookingId },
  });
  return { uploadId: id, sessionUrl, chunkSize: CHUNK_SIZE };
}

export async function finishOriginal(
  rpc: Rpc,
  input: { bookingId: string; uploadId: string; fileId: string; actor: string },
  client: (t: string) => DriveStorageClient = (t) => driveClient(t),
) {
  const upload = await rpc<Upload | null>('melody_original', {
    p_action: 'get',
    p_data: { id: input.uploadId, booking_id: input.bookingId },
  });
  if (!upload) throw new AppError(404, 'NOT_FOUND');
  if (upload.completed_at) return { path: upload.path, duplicate: true };
  const { connection, drive } = await activeDrive(rpc, client);
  const meta = await drive.metadata(input.fileId);
  const parent = await drive.folder(connection.root_folder_id, [
    'Bookings',
    input.bookingId,
    'originals',
  ]);
  // The browser reports the file id; only accept the exact file this session created.
  if (
    meta.appProperties?.melody_upload !== upload.id ||
    Number(meta.size) !== Number(upload.size) ||
    meta.mimeType !== upload.content_type ||
    meta.trashed ||
    !meta.parents?.includes(parent)
  )
    throw new AppError(
      409,
      'UPLOAD_CONFLICT',
      'Tệp trên Drive không khớp lần upload này. Hãy tải lại.',
    );
  if (!looksLike(upload.content_type, await drive.head(meta.id)))
    throw new AppError(400, 'INVALID_FILE', 'Tệp không phải ảnh hợp lệ.');
  return rpc<{ path: string }>('melody_original', {
    p_action: 'finish',
    p_data: {
      id: upload.id,
      booking_id: input.bookingId,
      file_id: meta.id,
      checksum: meta.md5Checksum || '',
      actor: input.actor,
    },
  });
}

/** Drive file id of a photo's or proof's original, for the owner to open in Google Drive. */
export async function originalFile(
  rpc: Rpc,
  input: { bookingId: string; target: 'photo' | 'proof'; targetId: string },
) {
  const file = await rpc<{ file_id: string; size: number } | null>('melody_original', {
    p_action: 'file',
    p_data: { booking_id: input.bookingId, target: input.target, target_id: input.targetId },
  });
  if (!file) throw new AppError(404, 'NOT_FOUND');
  return file;
}
