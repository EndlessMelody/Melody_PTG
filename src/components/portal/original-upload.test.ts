// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const target = {
  bookingId: '11111111-1111-4111-8111-111111111111',
  target: 'photo' as const,
  targetId: '22222222-2222-4222-8222-222222222222',
};
const CHUNK = 256 * 1024;

/** Fake Google resumable endpoint: stores bytes, answers 308 + Range, 200 + id at the end. */
class FakeGoogle {
  received = 0;
  puts: string[] = [];
  failNext = 0;
  exposeRange = true;
  constructor(public total: number) {}
  respond(range: string, size: number) {
    this.puts.push(range);
    if (this.failNext > 0) {
      this.failNext--;
      return { status: 0, error: true };
    }
    const status = range.match(/^bytes \*\/(\d+)$/);
    if (!status) {
      const [, start, end] = range.match(/^bytes (\d+)-(\d+)\/\d+$/)!;
      if (Number(start) !== this.received) return { status: 400 };
      expect(Number(end) - Number(start) + 1).toBe(size);
      this.received = Number(end) + 1;
    }
    if (this.received >= this.total)
      return { status: 200, body: JSON.stringify({ id: 'drive_file_12345' }) };
    return {
      status: 308,
      range: this.received && this.exposeRange ? `bytes=0-${this.received - 1}` : null,
    };
  }
}
let google: FakeGoogle;
class FakeXHR {
  status = 0;
  responseText = '';
  timeout = 0;
  upload: { onprogress?: (e: { loaded: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  ontimeout?: () => void;
  private headers: Record<string, string> = {};
  private range: string | null = null;
  open() {}
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  getResponseHeader(name: string) {
    return name === 'Range' ? this.range : null;
  }
  send(body: Blob | null) {
    const size = body?.size || 0;
    queueMicrotask(() => {
      const r = google.respond(this.headers['Content-Range']!, size) as {
        status: number;
        body?: string;
        range?: string | null;
        error?: boolean;
      };
      if (r.error) return this.onerror?.();
      this.upload.onprogress?.({ loaded: size });
      this.status = r.status;
      this.responseText = r.body || '';
      this.range = r.range ?? null;
      this.onload?.();
    });
  }
}

let fetchMock: ReturnType<typeof vi.fn>;
async function load() {
  vi.resetModules();
  return import('./original-upload');
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  vi.stubGlobal('XMLHttpRequest', FakeXHR);
  fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith('/start'))
      return Response.json({
        uploadId: '33333333-3333-4333-8333-333333333333',
        sessionUrl: 'https://www.googleapis.com/upload/drive/v3/files?upload_id=x',
        chunkSize: CHUNK,
      });
    return Response.json({ path: 'private/x/originals/y.jpg' });
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const file = (size: number) => new File([new Uint8Array(size)], 'IMG.JPG', { type: 'image/jpeg' });
const run = async <T>(p: Promise<T>): Promise<T> => {
  // Observe the outcome first so a rejection is never unhandled while back-off timers elapse.
  const settled = p.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  for (let i = 0; i < 50; i++) await vi.advanceTimersByTimeAsync(20000);
  const r = await settled;
  if ('error' in r) throw r.error;
  return r.value;
};

describe('uploadOriginal', () => {
  it('sends the file in chunks, reports progress and finishes with the Drive id', async () => {
    const { uploadOriginal } = await load();
    google = new FakeGoogle(CHUNK * 2 + 100);
    const progress: number[] = [];
    expect(await run(uploadOriginal(file(google.total), target, (p) => progress.push(p)))).toBe(
      'saved',
    );
    expect(google.puts).toEqual([
      `bytes 0-${CHUNK - 1}/${google.total}`,
      `bytes ${CHUNK}-${2 * CHUNK - 1}/${google.total}`,
      `bytes ${2 * CHUNK}-${google.total - 1}/${google.total}`,
    ]);
    expect(progress.at(-1)).toBe(1);
    const finish = fetchMock.mock.calls.find(([u]) => String(u).endsWith('/finish'))!;
    expect(JSON.parse(finish[1].body)).toEqual({
      bookingId: target.bookingId,
      uploadId: '33333333-3333-4333-8333-333333333333',
      fileId: 'drive_file_12345',
    });
  });
  it('asks Google for its offset after a network error and resumes there', async () => {
    const { uploadOriginal } = await load();
    google = new FakeGoogle(CHUNK * 3);
    const upload = uploadOriginal(file(google.total), target);
    google.puts.length = 0;
    // First chunk succeeds, the second drops once.
    const original = google.respond.bind(google);
    let calls = 0;
    google.respond = (range, size) =>
      ++calls === 2 ? ({ status: 0, error: true } as never) : original(range, size);
    expect(await run(upload)).toBe('saved');
    expect(google.puts).toContain(`bytes */${google.total}`);
    expect(google.received).toBe(google.total);
  });
  it('skips quietly when Drive storage is off, and remembers it', async () => {
    const { uploadOriginal } = await load();
    fetchMock.mockImplementation(async () =>
      Response.json({ error: 'off', code: 'DRIVE_REQUIRED' }, { status: 409 }),
    );
    expect(await uploadOriginal(file(10), target)).toBe('skipped');
    expect(await uploadOriginal(file(10), target)).toBe('skipped');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('treats an already linked original as saved', async () => {
    const { uploadOriginal } = await load();
    fetchMock.mockImplementation(async () =>
      Response.json({ error: 'dup', code: 'DUPLICATE' }, { status: 409 }),
    );
    expect(await uploadOriginal(file(10), target)).toBe('saved');
  });
  it('gives up after repeated failures', async () => {
    const { uploadOriginal } = await load();
    google = new FakeGoogle(CHUNK);
    google.failNext = 100;
    await expect(run(uploadOriginal(file(CHUNK), target))).rejects.toThrow(/Mất kết nối/);
  });
});
