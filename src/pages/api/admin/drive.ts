import { endpoint, json, sameOrigin, limit } from '../../../lib/server/http';
import { requireAdmin } from '../../../lib/server/auth';
import { driveConfigured, driveSnapshot, drivePhotoUrl } from '../../../lib/server/drive';
async function read(force: boolean) {
  if (!driveConfigured()) return json({ configured: false, photos: [], sample: [] });
  const snapshot = await driveSnapshot(force);
  return json({
    configured: true,
    checkedAt: snapshot.checkedAt,
    folders: snapshot.folders,
    photos: snapshot.promotion.map((f) => ({
      id: f.id,
      filename: f.name,
      url: drivePhotoUrl(f.id),
    })),
    sample: snapshot.sample.map((f) => ({
      id: f.id,
      filename: f.name,
      mode: f.mode,
      url: drivePhotoUrl(f.id),
    })),
  });
}
export const GET = endpoint(async (ctx) => {
  await requireAdmin(ctx);
  return read(false);
});
export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  await requireAdmin(ctx);
  await limit(ctx, 'drive-refresh', 10, 60);
  return read(true);
});
