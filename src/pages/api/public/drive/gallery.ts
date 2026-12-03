import { endpoint } from '../../../../lib/server/http';
import { driveSnapshot, drivePhotos } from '../../../../lib/server/drive';
import { publishedContent } from '../../../../lib/server/content';
export const GET = endpoint(async () => {
  const [snapshot, content] = await Promise.all([driveSnapshot(), publishedContent()]);
  return Response.json(
    { photos: drivePhotos(snapshot, content), checkedAt: snapshot.checkedAt },
    { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=300' } },
  );
});
