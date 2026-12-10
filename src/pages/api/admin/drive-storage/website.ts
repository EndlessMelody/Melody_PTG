import { endpoint, json, sameOrigin, limit } from '../../../../lib/server/http';
import { requireAdmin } from '../../../../lib/server/auth';
import { store } from '../../../../lib/server/store';
import { AppError } from '../../../../lib/server/config';
import { driveClient, driveConnection } from '../../../../lib/server/storage';
import { unseal } from '../../../../lib/server/storage/seal';
import {
  setupWebsiteLibrary,
  websiteLibraryStatus,
} from '../../../../lib/server/storage/website-library';

/** The Studio Drive connection (OAuth), or null when the owner has not connected Drive yet. */
async function connectedDrive() {
  const connection = await driveConnection((await store()).rpc);
  return connection?.refresh_token ? driveClient(unseal(connection.refresh_token)) : null;
}

export const GET = endpoint(async (ctx) => {
  await requireAdmin(ctx);
  return json(await websiteLibraryStatus(await connectedDrive()));
});

export const POST = endpoint(async (ctx) => {
  sameOrigin(ctx);
  await requireAdmin(ctx);
  await limit(ctx, 'drive-website-setup', 5, 300);
  const drive = await connectedDrive();
  if (!drive)
    throw new AppError(
      409,
      'DRIVE_NOT_CONNECTED',
      'Hãy kết nối Google Drive ở phía trên trước, rồi tạo thư mục website.',
    );
  const result = await setupWebsiteLibrary(drive);
  return json({ result, status: await websiteLibraryStatus(drive) });
});
