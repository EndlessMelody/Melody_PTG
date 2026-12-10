import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { GET } from '../../pages/api/public/drive/media/[id]';
import { driveSnapshot, driveEngine } from './drive';
import { publishedContent } from './content';
import { requireAdmin } from './auth';
import { AppError } from './config';
import { defaultContent } from '../portal/defaults';
vi.mock('./drive', async () => {
  const { matchDriveSlots } = await import('../portal/drive-slots');
  return {
    driveSnapshot: vi.fn(),
    driveEngine: vi.fn(),
    drivePhotoUrl: (id: string) => `/api/public/drive/media/${id}.webp`,
    driveSlotFiles: (snapshot: { promotion: { id: string; name: string }[] }) =>
      matchDriveSlots(snapshot.promotion).chosen,
  };
});
vi.mock('./content', () => ({ publishedContent: vi.fn() }));
vi.mock('./auth', async (original) => ({
  ...(await original<typeof import('./auth')>()),
  requireAdmin: vi.fn(),
}));
let photo: Buffer;
const ctx = (id: string) =>
  ({
    params: { id },
    url: new URL(`https://example.test/api/public/drive/media/${id}`),
    request: new Request(`https://example.test/api/public/drive/media/${id}`),
  }) as unknown as Parameters<typeof GET>[0];
beforeAll(async () => {
  photo = await sharp({ create: { width: 8, height: 10, channels: 3, background: '#283050' } })
    .png()
    .toBuffer();
});
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(driveSnapshot).mockResolvedValue({
    folders: {},
    sample: [{ id: 'sample_photo_123', name: 'sample.jpg', mimeType: 'image/jpeg', mode: 'fes' }],
    promotion: [
      { id: 'promo_photo_123', name: 'holiday.jpg', mimeType: 'image/jpeg' },
      { id: 'portrait_photo_123', name: 'about-portrait.jpg', mimeType: 'image/jpeg' },
    ],
    checkedAt: Date.now(),
  });
  vi.mocked(driveEngine).mockReturnValue({
    bytes: vi.fn(async () => photo),
  } as unknown as ReturnType<typeof driveEngine>);
  vi.mocked(publishedContent).mockResolvedValue(defaultContent());
  vi.mocked(requireAdmin).mockRejectedValue(new AppError(401, 'UNAUTHORIZED'));
});
describe('Drive media publication boundary', () => {
  it('serves a validated sample as optimized WebP with bounded public caching', async () => {
    const response = await GET(ctx('sample_photo_123.webp'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=0, s-maxage=300');
    expect((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).format).toBe('webp');
    expect(requireAdmin).not.toHaveBeenCalled();
  });
  it('denies unknown files and malformed file IDs', async () => {
    expect((await GET(ctx('unknown_photo_123.webp'))).status).toBe(404);
    expect((await GET(ctx('../private'))).status).toBe(404);
    expect(driveEngine).not.toHaveBeenCalled();
  });
  it('keeps unassigned promotion files private while allowing authenticated previews', async () => {
    expect((await GET(ctx('promo_photo_123.webp'))).status).toBe(401);
    vi.mocked(requireAdmin).mockResolvedValue('admin:fixture');
    const preview = await GET(ctx('promo_photo_123.webp'));
    expect(preview.status).toBe(200);
    expect(preview.headers.get('cache-control')).toBe('private, no-store');
  });
  it('serves a published promotion image without requiring a visitor login', async () => {
    vi.mocked(publishedContent).mockResolvedValue({
      ...defaultContent(),
      heroImage: '/api/public/drive/media/promo_photo_123.webp',
    });
    expect((await GET(ctx('promo_photo_123.webp'))).status).toBe(200);
    expect(requireAdmin).not.toHaveBeenCalled();
  });
  it('serves a promotion file named after a website spot without a visitor login', async () => {
    const response = await GET(ctx('portrait_photo_123.webp'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=0, s-maxage=300');
    expect(requireAdmin).not.toHaveBeenCalled();
  });
  it('returns an image error for malformed content without crashing the route', async () => {
    vi.mocked(driveEngine).mockReturnValue({
      bytes: vi.fn(async () => Buffer.from('not an image')),
    } as unknown as ReturnType<typeof driveEngine>);
    const response = await GET(ctx('sample_photo_123.webp'));
    expect(response.status).toBe(422);
    expect((await response.json()).code).toBe('INVALID_IMAGE');
  });
});
