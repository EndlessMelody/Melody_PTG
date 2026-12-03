import { site } from '../content/site';
export const publicPaths = ['/', '/guide/', '/about/', '/sample/'] as const;
export function publicOrigin(value: string = site.url): string | undefined {
  if (!value.trim()) return undefined;
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error('site.url must be an HTTPS origin, e.g. https://your-domain.com, or empty.');
  }
  return url.origin;
}
