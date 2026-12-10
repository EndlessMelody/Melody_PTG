import { endpoint, json, sameOrigin, limit } from '../../../lib/server/http';
import { requireAdmin } from '../../../lib/server/auth';
import { driveConfigured, driveSnapshot, drivePhotoUrl } from '../../../lib/server/drive';
import { aboutDriveSlots, matchDriveSlots } from '../../../lib/portal/drive-slots';
async function read(force: boolean) {
  if (!driveConfigured()) return json({ configured: false, photos: [], sample: [], slots: [] });
  const snapshot = await driveSnapshot(force);
  const match = matchDriveSlots(snapshot.promotion);
  const asset = (f: { id: string; name: string; modifiedTime?: string }) => ({
    id: f.id,
    filename: f.name,
    modifiedTime: f.modifiedTime || '',
    url: drivePhotoUrl(f.id),
  });
  return json({
    configured: true,
    checkedAt: snapshot.checkedAt,
    folders: snapshot.folders,
    photos: snapshot.promotion.map((f) => ({
      id: f.id,
      filename: f.name,
      url: drivePhotoUrl(f.id),
    })),
    // Named website spots: which Drive file fills each one, and name collisions to fix.
    slots: aboutDriveSlots.map((slot) => ({
      ...slot,
      file: match.chosen[slot.name] ? asset(match.chosen[slot.name]!) : null,
      duplicates: (match.duplicates[slot.name] || []).map(asset),
    })),
    unmatched: match.unmatched.map(asset),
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
