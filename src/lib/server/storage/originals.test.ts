import { randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seal } from './seal';
import { forgetDriveConnection, type Rpc } from './index';
import { finishOriginal, looksLike, startOriginal, type Upload } from './originals';
import type { DriveStorageClient } from './google';

const key = randomBytes(32);
process.env.MELODY_TOKEN_KEY = key.toString('base64');
process.env.MELODY_GOOGLE_CLIENT_ID = 'client-id';
process.env.MELODY_GOOGLE_CLIENT_SECRET = 'client-secret';
const booking = '11111111-1111-4111-8111-111111111111';
const photo = '22222222-2222-4222-8222-222222222222';
const jpeg = Buffer.from('ffd8ffe000104a464946', 'hex');

function setup(over: { write?: boolean; upload?: Partial<Upload> } = {}) {
  const calls: { action: string; data: Record<string, unknown> }[] = [];
  let upload: Upload | null = null;
  const rpc = vi.fn(async (_n: string, args: Record<string, unknown> = {}) => {
    const data = args.p_data as Record<string, unknown>;
    calls.push({ action: args.p_action as string, data });
    if (args.p_action === 'connection')
      return {
        account_email: 'melody@gmail.com',
        refresh_token: seal('refresh', key),
        root_folder_id: 'root_folder_1234',
        write_enabled: over.write ?? true,
      };
    if (args.p_action === 'start') {
      upload = {
        ...(data as unknown as Upload),
        completed_at: null,
        file_id: null,
        ...over.upload,
      };
      return upload;
    }
    if (args.p_action === 'get') return upload;
    if (args.p_action === 'finish') return { path: upload!.path };
    throw new Error(String(args.p_action));
  }) as unknown as Rpc;
  const drive = {
    folder: vi.fn(async () => 'originals_folder_1'),
    startResumable: vi.fn(
      async () => 'https://www.googleapis.com/upload/drive/v3/files?upload_id=abc',
    ),
    metadata: vi.fn(),
    head: vi.fn(async () => jpeg),
  };
  return { rpc, calls, drive, client: () => drive as unknown as DriveStorageClient };
}
const start = {
  bookingId: booking,
  target: 'photo' as const,
  targetId: photo,
  filename: 'IMG_0001.JPG',
  size: 25_000_000,
  contentType: 'image/jpeg',
  origin: 'https://melody.test',
};

beforeEach(() => forgetDriveConnection());

describe('looksLike', () => {
  it('checks magic bytes per type', () => {
    expect(looksLike('image/jpeg', jpeg)).toBe(true);
    expect(looksLike('image/png', jpeg)).toBe(false);
    expect(looksLike('image/png', Buffer.from('89504e470d0a1a0a0000', 'hex'))).toBe(true);
    expect(looksLike('image/webp', Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1'))).toBe(true);
    expect(looksLike('image/avif', Buffer.from('\0\0\0\x1cftypavif\0\0\0\0', 'latin1'))).toBe(true);
    expect(looksLike('image/jpeg', Buffer.from('<html>'))).toBe(false);
  });
});

describe('startOriginal', () => {
  it('records the upload, then opens a session in the booking originals folder', async () => {
    const s = setup();
    const result = await startOriginal(s.rpc, start, s.client);
    expect(result.sessionUrl).toContain('upload_id');
    expect(result.chunkSize % (256 * 1024)).toBe(0);
    const recorded = s.calls.find((c) => c.action === 'start')!.data;
    expect(recorded.path).toBe(`private/${booking}/originals/${result.uploadId}.jpg`);
    expect(s.drive.folder).toHaveBeenCalledWith('root_folder_1234', [
      'Bookings',
      booking,
      'originals',
    ]);
    expect(s.drive.startResumable).toHaveBeenCalledWith(
      expect.objectContaining({
        origin: 'https://melody.test',
        size: 25_000_000,
        appProperties: { melody_upload: result.uploadId, melody_booking: booking },
      }),
    );
  });
  it('refuses when Drive writing is off, and rejects bad types and sizes', async () => {
    await expect(
      startOriginal(setup({ write: false }).rpc, start, setup().client),
    ).rejects.toMatchObject({
      code: 'DRIVE_REQUIRED',
    });
    const s = setup();
    await expect(
      startOriginal(s.rpc, { ...start, contentType: 'image/tiff' }, s.client),
    ).rejects.toMatchObject({
      code: 'INVALID_FILE',
    });
    await expect(
      startOriginal(s.rpc, { ...start, size: 300_000_000 }, s.client),
    ).rejects.toMatchObject({
      code: 'TOO_LARGE',
    });
  });
});

describe('finishOriginal', () => {
  async function started() {
    const s = setup();
    const { uploadId } = await startOriginal(s.rpc, start, s.client);
    const good = {
      id: 'drive_file_12345',
      size: '25000000',
      mimeType: 'image/jpeg',
      trashed: false,
      parents: ['originals_folder_1'],
      appProperties: { melody_upload: uploadId },
      md5Checksum: 'abc',
    };
    const finish = () =>
      finishOriginal(
        s.rpc,
        { bookingId: booking, uploadId, fileId: good.id, actor: 'admin:x' },
        s.client,
      );
    return { s, good, finish };
  }
  it('links a file that matches the session', async () => {
    const { s, good, finish } = await started();
    s.drive.metadata.mockResolvedValue(good);
    expect(await finish()).toEqual({ path: expect.stringMatching(/originals\/.+\.jpg$/) });
    expect(s.calls.find((c) => c.action === 'finish')!.data).toMatchObject({
      file_id: 'drive_file_12345',
      checksum: 'abc',
      actor: 'admin:x',
    });
  });
  it.each([
    ['another upload', { appProperties: { melody_upload: 'other' } }],
    ['a different size', { size: '10' }],
    ['a trashed file', { trashed: true }],
    ['a file outside the folder', { parents: ['elsewhere_folder'] }],
    ['another type', { mimeType: 'image/png' }],
  ])('rejects %s', async (_label, patch) => {
    const { s, good, finish } = await started();
    s.drive.metadata.mockResolvedValue({ ...good, ...patch });
    await expect(finish()).rejects.toMatchObject({ code: 'UPLOAD_CONFLICT' });
    expect(s.calls.some((c) => c.action === 'finish')).toBe(false);
  });
  it('rejects content that is not really an image', async () => {
    const { s, good, finish } = await started();
    s.drive.metadata.mockResolvedValue(good);
    s.drive.head.mockResolvedValue(Buffer.from('<html><body>'));
    await expect(finish()).rejects.toMatchObject({ code: 'INVALID_FILE' });
  });
});
