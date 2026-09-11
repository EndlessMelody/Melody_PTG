import type { APIRoute, GetStaticPaths } from 'astro';
import { publicOrigin, publicPaths } from '../lib/site-url';
export const getStaticPaths: GetStaticPaths = () =>
  publicOrigin() ? [{ params: { sitemap: 'sitemap' } }] : [];
export const GET: APIRoute = () => {
  const origin = publicOrigin()!;
  const urls = publicPaths
    .map((path) => `<url><loc>${new URL(path, origin).href.replace(/&/g, '&amp;')}</loc></url>`)
    .join('');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
