import { describe, expect, it } from 'vitest';
import { matchDriveSlots, slotNameOf } from './drive-slots';
import { applyAboutDriveSlots, type DriveSnapshot } from '../server/drive';
import { defaultContent } from './defaults';

const file = (id: string, name: string, modifiedTime = '2026-12-01T00:00:00Z') => ({
  id,
  name,
  mimeType: 'image/jpeg',
  modifiedTime,
});
const snapshot = (promotion: ReturnType<typeof file>[]): DriveSnapshot => ({
  folders: {},
  sample: [],
  promotion,
  checkedAt: 0,
});

describe('Drive spots by exact file name', () => {
  it('matches only exact spot names with an image extension, ignoring case', () => {
    expect(slotNameOf('About-Portrait.JPG')).toBe('about-portrait');
    expect(slotNameOf('behind-3.webp')).toBe('behind-3');
    expect(slotNameOf('about-portrait.pdf')).toBe('');
    const match = matchDriveSlots([
      file('a', 'About-Portrait.JPG'),
      file('b', 'about-portrait (1).jpg'),
      file('c', 'behind-13.jpg'),
      file('d', 'behind-2.png'),
    ]);
    expect(Object.keys(match.chosen).sort()).toEqual(['about-portrait', 'behind-2']);
    expect(match.unmatched.map((f) => f.id)).toEqual(['b', 'c']);
  });

  it('uses the newest file when two files share a spot name and reports the clash', () => {
    const match = matchDriveSlots([
      file('old', 'behind-1.jpg', '2026-11-01T00:00:00Z'),
      file('new', 'behind-1.png', '2026-12-05T00:00:00Z'),
    ]);
    expect(match.chosen['behind-1']!.id).toBe('new');
    expect(match.duplicates['behind-1']!.map((f) => f.id)).toEqual(['new', 'old']);
  });

  it('fills the About portrait and behind-the-scenes photos without touching saved content', () => {
    const content = defaultContent();
    content.about.portrait = '/api/public/media/manual.webp';
    content.about.behindScenes = [
      { id: 'one', url: '/api/public/media/one.webp', alt: 'Setup', caption: 'Story' },
    ];
    const next = applyAboutDriveSlots(
      content,
      snapshot([
        file('portrait_id', 'about-portrait.jpg'),
        file('bts_one', 'behind-1.jpg'),
        file('bts_two', 'behind-2.jpg'),
        file('other', 'holiday.jpg'),
      ]),
    );
    expect(next.about.portrait).toBe('/api/public/drive/media/portrait_id.webp');
    expect(next.about.behindScenes).toEqual([
      { id: 'one', url: '/api/public/drive/media/bts_one.webp', alt: 'Setup', caption: 'Story' },
      { id: 'drive-behind-2', url: '/api/public/drive/media/bts_two.webp', alt: '', caption: '' },
    ]);
    expect(content.about.portrait).toBe('/api/public/media/manual.webp');
    expect(content.about.behindScenes).toHaveLength(1);
  });
});
