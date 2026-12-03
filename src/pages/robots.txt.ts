import type { APIRoute } from 'astro';
import { publicOrigin } from '../lib/site-url';
export const GET: APIRoute = () => {
  const origin = publicOrigin();
  return new Response(
    `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /client/\nDisallow: /api/\n${origin ? `\nSitemap: ${origin}/sitemap.xml\n` : ''}`,
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
};
