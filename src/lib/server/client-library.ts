import { endpoint, json } from './http';
import { requireAdmin, requireClient } from './auth';
import { publishedContent } from './content';
import { publicPhotos, currentDrivePhotos } from './public-photos';
export const clientLibrary = (admin: boolean) =>
  endpoint(async (ctx) => {
    if (admin) await requireAdmin(ctx);
    else await requireClient(ctx);
    const content = await publishedContent();
    return json({ photos: [...publicPhotos(content), ...(await currentDrivePhotos(content))] });
  });
