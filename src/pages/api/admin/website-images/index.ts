import { endpoint, json } from '../../../../lib/server/http';
import { requireAdmin } from '../../../../lib/server/auth';
import { websiteImages } from '../../../../lib/server/storage/website-slots';
import { websiteLibraryStatus } from '../../../../lib/server/storage/website-library';
import { connectedStudioDrive } from './_drive';

/** Every website spot with the photo it shows now, plus the Sample folders and setup state. */
export const GET = endpoint(async (ctx) => {
  await requireAdmin(ctx);
  const drive = await connectedStudioDrive();
  const [images, library] = await Promise.all([websiteImages(), websiteLibraryStatus(drive)]);
  return json({ ...images, connected: !!drive, library });
});
