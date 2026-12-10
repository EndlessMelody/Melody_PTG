import { describe, expect, it } from 'vitest';
import { focusPosition, matchDriveSlots, parseFocus, slotNameOf } from './drive-slots';
import { applyAboutDriveSlots, applyDriveSlots, type DriveSnapshot } from '../server/drive';
import { defaultContent } from './defaults';

const file = (id: string, name: string, modifiedTime = '2026-12-01T00:00:00Z') => ({
  id,
  name,
  mimeType: 'image/jpeg',
  modifiedTime,
});
const snapshot = (promotion: DriveSnapshot['promotion']): DriveSnapshot => ({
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

describe('Every website spot from Drive', () => {
  const withFocus = (id: string, name: string, focus: string) => ({
    ...file(id, name),
    properties: { melodyFocus: focus },
  });

  it('reads focus points and rejects malformed ones', () => {
    expect(parseFocus('30,70')).toEqual({ x: 30, y: 70 });
    expect(parseFocus('30.5,0')).toEqual({ x: 30.5, y: 0 });
    expect(parseFocus('130,20')).toBeUndefined();
    expect(parseFocus('left')).toBeUndefined();
    expect(focusPosition({ x: 30, y: 70 })).toBe('object-position:30% 70%');
    expect(focusPosition(undefined)).toBe('');
  });

  it('fills hero, cards, gear, setups and demo by position and keeps saved text', () => {
    const content = defaultContent();
    content.gear = [
      { id: 'g1', category: 'camera', name: 'A7C II', image: '', description: 'Body' },
      { id: 'g2', category: 'lens', name: '50mm', image: '/manual.webp', description: 'Lens' },
    ];
    content.about.setups = [
      {
        id: 's1',
        title: 'Key',
        image: '/old.webp',
        alt: 'Setup',
        caption: '',
        projectIds: [],
        points: [],
      },
    ];
    content.demoPhotos = [{ url: '/demo-a.webp', alt: 'Một' }];
    const next = applyDriveSlots(
      content,
      snapshot([
        withFocus('hero_id', 'Hero.JPG', '40,25'),
        file('card_id', 'card-outdoor.png'),
        file('gear_two', 'gear-2.jpg'),
        file('gear_nine', 'gear-9.jpg'),
        file('setup_one', 'setup-1.webp'),
        file('setup_two', 'setup-2.webp'),
        file('demo_three', 'demo-3.jpg'),
      ]),
    );
    expect(next.heroImage).toBe('/api/public/drive/media/hero_id.webp');
    expect(next.heroFocal).toEqual({ x: 40, y: 25 });
    expect(next.driveFocus).toEqual({ hero: { x: 40, y: 25 } });
    expect(next.driveCards).toEqual({ outdoor: '/api/public/drive/media/card_id.webp' });
    expect(next.gear.map((g) => g.image)).toEqual(['', '/api/public/drive/media/gear_two.webp']);
    expect(next.about.setups).toHaveLength(1);
    expect(next.about.setups[0]!.image).toBe('/api/public/drive/media/setup_one.webp');
    expect(next.about.setups[0]!.alt).toBe('Setup');
    // demo-3 keeps its place; demo-2 stays an empty gap the demo page fills with a frame.
    expect(next.demoPhotos).toEqual([
      { url: '/demo-a.webp', alt: 'Một' },
      { url: '', alt: 'Ảnh demo 2' },
      { url: '/api/public/drive/media/demo_three.webp', alt: 'Ảnh demo 3' },
    ]);
    expect(content.heroImage).toBe('');
    expect(content.gear[1]!.image).toBe('/manual.webp');
  });

  it('leaves content alone when no file matches a spot', () => {
    const content = defaultContent();
    expect(applyDriveSlots(content, snapshot([file('x', 'holiday.jpg')]))).toBe(content);
  });
});
