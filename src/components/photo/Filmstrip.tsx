import { useEffect, useRef, type KeyboardEvent } from 'react';
import { ChinagraphMark, Photo, markLabels, type MarkKind } from './Photo';

export interface FilmstripItem {
  id: string;
  src: string;
  alt: string;
  width?: number | null;
  height?: number | null;
  color?: string | null;
  marks?: MarkKind[];
  /** A mark the person just made: drawn once instead of appearing. */
  freshMark?: MarkKind;
}

/**
 * One row of thumbnails at their true ratios, like a strip of negatives. A single-select
 * listbox: arrow keys, Home and End move the selection; the active frame scrolls into view.
 */
export function Filmstrip({
  items,
  activeId,
  onSelect,
  label,
}: {
  items: FilmstripItem[];
  activeId?: string;
  onSelect: (id: string, index: number) => void;
  label: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  const active = Math.max(
    0,
    items.findIndex((item) => item.id === activeId),
  );

  useEffect(() => {
    const option = list.current?.children[active] as HTMLElement | undefined;
    option?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [active]);

  const move = (event: KeyboardEvent) => {
    const next =
      event.key === 'ArrowRight'
        ? active + 1
        : event.key === 'ArrowLeft'
          ? active - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : undefined;
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    const index = Math.min(items.length - 1, Math.max(0, next));
    onSelect(items[index]!.id, index);
    (list.current?.children[index] as HTMLElement | undefined)?.focus();
  };

  return (
    <div
      ref={list}
      className="filmstrip"
      role="listbox"
      aria-label={label}
      aria-orientation="horizontal"
    >
      {items.map((item, index) => {
        const selected = index === active;
        const marks = item.marks || [];
        return (
          <div
            key={item.id}
            role="option"
            aria-selected={selected}
            aria-label={[item.alt, ...marks.map((m) => markLabels[m])].join(', ')}
            tabIndex={selected ? 0 : -1}
            className="filmstrip__frame"
            onClick={() => onSelect(item.id, index)}
            onKeyDown={move}
          >
            <Photo src={item.src} alt="" width={item.width} height={item.height} color={item.color}>
              {marks.map((mark) => (
                <ChinagraphMark key={mark} kind={mark} draw={mark === item.freshMark} />
              ))}
            </Photo>
          </div>
        );
      })}
    </div>
  );
}
