import { describe, expect, it } from 'vitest';
import { publicOrigin } from './site-url';

describe('public domain configuration', () => {
  it('omits public URLs until the owner supplies a domain', () => {
    expect(publicOrigin('')).toBeUndefined();
    expect(publicOrigin('   ')).toBeUndefined();
  });
  it('normalizes an HTTPS origin', () => {
    expect(publicOrigin('https://EXAMPLE.com/')).toBe('https://example.com');
  });
  it.each([
    'http://example.com',
    'https://user:secret@example.com',
    'https://example.com/preview',
    'https://example.com/?draft=true',
    'https://example.com/#top',
    'example.com',
  ])('rejects a URL that would produce misleading public metadata: %s', (url) => {
    expect(() => publicOrigin(url)).toThrow();
  });
});
