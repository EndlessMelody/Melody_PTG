import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Photo, ratioOf } from './Photo';

/**
 * The opening screen of a private gallery: one photograph and the session's name, before the
 * contact sheet. Asymmetric on wide screens (photo left, title right), stacked on phones; it
 * fits the panel without scrolling.
 */
export function GalleryCover({
  photo,
  title,
  details,
  count,
  onEnter,
  enterLabel = 'Xem ảnh của bạn',
  note,
}: {
  photo?: {
    src: string;
    alt: string;
    width?: number | null;
    height?: number | null;
    color?: string | null;
  };
  title: string;
  /** Short facts about the session, e.g. date and place, in reading order. */
  details: string[];
  count: number;
  onEnter: () => void;
  enterLabel?: string;
  note?: ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  // Fill what is left of the screen below the cover's own top edge (the portal header and tabs
  // sit above it), so the title and the button are visible without scrolling.
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const fit = () =>
      element.style.setProperty(
        '--cover-top',
        `${Math.max(0, Math.round(element.getBoundingClientRect().top))}px`,
      );
    fit();
    // The cover can mount inside a hidden tab (top reads 0 there): measure again when it
    // appears or changes size. Its height never moves its own top edge, so this settles.
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(fit);
    observer?.observe(element);
    window.addEventListener('resize', fit);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, []);
  return (
    <section
      ref={root}
      className="gallery-cover"
      data-photo-theme="dark"
      aria-labelledby="gallery-cover-title"
    >
      {photo ? (
        <div
          className="gallery-cover__photo"
          style={{ '--cover-ratio': ratioOf(photo.width, photo.height) } as CSSProperties}
        >
          <Photo
            src={photo.src}
            alt={photo.alt}
            width={photo.width}
            height={photo.height}
            color={photo.color}
            loading="eager"
          />
        </div>
      ) : null}
      <div className="gallery-cover__text">
        <h2 className="gallery-cover__title" id="gallery-cover-title">
          {title}
        </h2>
        {details.length ? (
          <ul className="gallery-cover__details">
            {details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
        ) : null}
        <p className="gallery-cover__count">{count} ảnh đang chờ bạn chọn.</p>
        {note}
        <button type="button" className="ui-button gallery-cover__enter" onClick={onEnter}>
          {enterLabel}
        </button>
      </div>
    </section>
  );
}
