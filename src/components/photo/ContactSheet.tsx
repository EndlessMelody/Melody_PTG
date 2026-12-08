import type { CSSProperties } from 'react';
import type { FilmstripItem } from './Filmstrip';
import { ChinagraphMark, Photo, markLabels, ratioOf } from './Photo';

/**
 * A grid that keeps every photo's proportions: rows fill the width, and each frame grows by
 * its ratio, so portraits and landscapes sit side by side uncropped. Opening a frame is the
 * caller's job, usually a <Loupe>.
 */
export function ContactSheet({
  items,
  onOpen,
  label,
  rowHeight = 180,
}: {
  items: FilmstripItem[];
  onOpen: (index: number) => void;
  label: string;
  /** Target row height in pixels on wide screens (60% on phones); rows stretch to fill. */
  rowHeight?: number;
}) {
  return (
    <ul
      className="contact-sheet"
      aria-label={label}
      style={{ '--sheet-row-base': `${rowHeight}px` } as CSSProperties}
    >
      {items.map((item, index) => {
        const marks = item.marks || [];
        return (
          <li
            key={item.id}
            className="contact-sheet__item"
            style={{ '--ratio': ratioOf(item.width, item.height) } as CSSProperties}
          >
            <button
              type="button"
              className="contact-sheet__open"
              aria-label={[`Mở ${item.alt}`, ...marks.map((m) => markLabels[m])].join(', ')}
              onClick={() => onOpen(index)}
            >
              <Photo
                src={item.src}
                alt=""
                width={item.width}
                height={item.height}
                color={item.color}
              >
                {marks.map((mark) => (
                  <ChinagraphMark key={mark} kind={mark} draw={mark === item.freshMark} />
                ))}
              </Photo>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
