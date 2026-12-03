import type { APIRoute } from 'astro';
import { publicOrigin, publicPaths } from '../lib/site-url';
import { publishedContent } from '../lib/server/content';
export const GET: APIRoute = async ({ params }) => {
  const origin = publicOrigin();
  if (!origin || params.sitemap !== 'sitemap') return new Response('Not found', { status: 404 });
  const content = await publishedContent();
  const paths = [...publicPaths, ...content.projects.map((p) => `/work/${p.slug}/`)];
  const urls = [...paths, ...paths.map((path) => '/en' + path)]
    .map((path) => `<url><loc>${new URL(path, origin).href.replace(/&/g, '&amp;')}</loc></url>`)
    .join('');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
