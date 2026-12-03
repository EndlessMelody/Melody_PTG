import { describe, expect, it } from 'vitest';
import { localizedHref, publicPath, languageFromPath } from './i18n';
import { translate } from './i18n-english';
import { localizeHtml } from './server/localize-html';
import { contentSchema } from './portal/validation';
import { defaultContent } from './portal/defaults';
describe('public language routing and content', () => {
  it('preserves route identities, hashes, API paths, and private portals', () => {
    expect(localizedHref('/sample/#gallery', 'en')).toBe('/en/sample/#gallery');
    expect(localizedHref('/?mode=studio#contact', 'en')).toBe('/en/?mode=studio#contact');
    expect(localizedHref('/api/public/inquiries', 'en')).toBe('/api/public/inquiries');
    expect(localizedHref('/client/', 'en')).toBe('/client/');
    expect(publicPath('/en/work/a-story/')).toBe('/work/a-story/');
    expect(languageFromPath('/english/')).toBe('vi');
  });
  it('translates complete text and attributes, escapes CMS text, and preserves serialized data', () => {
    const html =
      '<html><body><a href="/sample/" aria-label="Ảnh mẫu">Ảnh mẫu</a><a data-language-switch href="/">VI</a><script type="application/json">{"text":"Ảnh mẫu"}</script><textarea>Ý tưởng của bạn</textarea><p>Gửi yêu cầu</p></body></html>';
    const output = localizeHtml(html, { 'Gửi yêu cầu': '<img src=x onerror=alert(1)>' });
    expect(output).toContain('href="/en/sample/" aria-label="Sample photos">Sample photos');
    expect(output).toContain('data-language-switch="" href="/"');
    expect(output).toContain('{"text":"Ảnh mẫu"}');
    expect(output).toContain('<textarea>Ý tưởng của bạn</textarea>');
    expect(output).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(output).not.toContain('<img src=x');
  });
  it('keeps existing Vietnamese snapshots compatible and validates Drive references', () => {
    const content = defaultContent();
    content.heroImage = '/api/public/drive/media/hero_photo_123.webp';
    content.english = { 'Một câu mới': 'A new sentence' };
    expect(contentSchema.parse(content).heroImage).toBe(content.heroImage);
    expect(
      contentSchema.safeParse({ ...content, heroImage: 'https://arbitrary.example/file' }).success,
    ).toBe(false);
    expect(translate('Một câu mới', 'en', content.english)).toBe('A new sentence');
    expect(translate('Một câu mới', 'vi', content.english)).toBe('Một câu mới');
    expect(translate('toString', 'en')).toBe('toString');
  });
});
