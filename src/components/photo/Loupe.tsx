import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { PhotoExif } from '../../lib/exif';
import { Filmstrip, type FilmstripItem } from './Filmstrip';
import { ChinagraphMark, TechLine, ratioOf, type MarkKind } from './Photo';

export interface LoupePhoto extends FilmstripItem {
  /** Larger file for the stage; the filmstrip keeps `src`. */
  full?: string;
  filename?: string;
  exif?: PhotoExif | null;
  takenAt?: string | null;
}

export interface LoupeMarkAction {
  kind: MarkKind;
  /** Single key without modifiers, e.g. 'f'. Shown on the button. */
  key: string;
  label: string;
  /** Shown but unusable, e.g. once the client's selection is locked. */
  disabled?: boolean;
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/**
 * The single-photo view: the photo as large as the screen allows, on the neutral dark canvas,
 * with the filmstrip below and the technical line beside it. Keyboard: ← → move, Home/End
 * jump, Esc closes, and each mark action has its own key. Swipe left/right on touch screens.
 */
export function Loupe({
  photos,
  index,
  onIndexChange,
  onClose,
  title,
  actions = [],
  onToggleMark,
  onKey,
  onFrameClick,
  frameOverlay,
  children,
}: {
  photos: LoupePhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  title: string;
  actions?: LoupeMarkAction[];
  onToggleMark?: (photo: LoupePhoto, kind: MarkKind) => void;
  /** Other single keys, e.g. ratings; return true when the key was used. */
  onKey?: (key: string, photo: LoupePhoto) => boolean;
  /**
   * While set, a click on the photo reports where it landed, in percent of the frame, and the
   * previous/next click zones step aside. Used to place a focal point.
   */
  onFrameClick?: (photo: LoupePhoto, at: { x: number; y: number }) => void;
  /** Drawn over the photo, e.g. a focal point marker. */
  frameOverlay?: ReactNode;
  /** Extra controls for the current photo, under the marks (notes, compare…). */
  children?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [fresh, setFresh] = useState<{ id: string; kind: MarkKind }>();
  const [infoOpen, setInfoOpen] = useState(false);
  const touch = useRef<{ x: number; y: number } | undefined>(undefined);
  const photo = photos[index];
  const go = (next: number) => onIndexChange(Math.min(photos.length - 1, Math.max(0, next)));

  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element?.showModal();
    // Focus the viewer itself, not its first button, so arrows and mark keys work at once.
    element?.focus();
    return () => {
      element?.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);

  // Fetch the neighbours ahead of time so moving through the set feels instant.
  useEffect(() => {
    for (const neighbour of [photos[index - 1], photos[index + 1]])
      if (neighbour) new Image().src = neighbour.full || neighbour.src;
  }, [index, photos]);

  if (!photo) return null;
  const marks = photo.marks || [];
  const toggle = (kind: MarkKind) => {
    if (!onToggleMark || actions.find((a) => a.kind === kind)?.disabled) return;
    if (!marks.includes(kind)) setFresh({ id: photo.id, kind });
    onToggleMark(photo, kind);
  };
  const stageStyle = { '--loupe-ratio': ratioOf(photo.width, photo.height) } as CSSProperties;

  return (
    <dialog
      ref={dialog}
      className={onFrameClick ? 'loupe loupe--target' : 'loupe'}
      tabIndex={-1}
      data-photo-theme="dark"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return;
        const key = event.key;
        if (key === 'ArrowRight' || key === 'ArrowLeft') {
          event.preventDefault();
          go(index + (key === 'ArrowRight' ? 1 : -1));
        } else if (key === 'Home' || key === 'End') {
          event.preventDefault();
          go(key === 'Home' ? 0 : photos.length - 1);
        } else if (onKey?.(key, photo)) {
          event.preventDefault();
        } else {
          const action = actions.find((a) => a.key.toLowerCase() === key.toLowerCase());
          if (action) {
            event.preventDefault();
            toggle(action.kind);
          }
        }
      }}
    >
      <header className="loupe__bar">
        <h2 className="loupe__title" id={titleId}>
          {title}
        </h2>
        <p className="loupe__count" aria-live="polite">
          {index + 1} / {photos.length}
        </p>
        <button
          type="button"
          className="loupe__button loupe__info-toggle"
          aria-expanded={infoOpen}
          onClick={() => setInfoOpen((open) => !open)}
        >
          Thông tin
        </button>
        <button type="button" className="loupe__button" onClick={onClose}>
          Đóng
        </button>
      </header>

      <div
        className="loupe__stage"
        style={stageStyle}
        onPointerDown={(event) => {
          if (event.pointerType === 'touch') touch.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={(event) => {
          const start = touch.current;
          touch.current = undefined;
          if (!start) return;
          const dx = event.clientX - start.x;
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(event.clientY - start.y))
            go(index + (dx < 0 ? 1 : -1));
        }}
      >
        <button
          type="button"
          className="loupe__step loupe__step--previous"
          aria-label="Ảnh trước"
          disabled={index === 0}
          onClick={() => go(index - 1)}
        />
        <figure
          className="loupe__frame"
          style={{ ['--photo-matte-color' as string]: photo.color || undefined }}
          onClick={
            onFrameClick
              ? (event) => {
                  const r = event.currentTarget.getBoundingClientRect();
                  const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));
                  onFrameClick(photo, {
                    x: clamp(((event.clientX - r.left) / r.width) * 100),
                    y: clamp(((event.clientY - r.top) / r.height) * 100),
                  });
                }
              : undefined
          }
        >
          <img
            key={photo.id}
            src={photo.full || photo.src}
            alt={photo.alt}
            width={photo.width || undefined}
            height={photo.height || undefined}
            draggable={false}
          />
          {marks.map((mark) => (
            <ChinagraphMark
              key={mark}
              kind={mark}
              draw={fresh?.id === photo.id && fresh.kind === mark}
            />
          ))}
          {frameOverlay}
        </figure>
        <button
          type="button"
          className="loupe__step loupe__step--next"
          aria-label="Ảnh sau"
          disabled={index === photos.length - 1}
          onClick={() => go(index + 1)}
        />
      </div>

      <aside className="loupe__info" data-open={infoOpen}>
        <TechLine filename={photo.filename} exif={photo.exif} takenAt={photo.takenAt} />
        {actions.length ? (
          <div className="loupe__marks" role="group" aria-label="Đánh dấu ảnh">
            {actions.map((action) => (
              <button
                key={action.kind}
                type="button"
                className="loupe__mark"
                aria-pressed={marks.includes(action.kind)}
                aria-keyshortcuts={action.key.toUpperCase()}
                disabled={action.disabled}
                onClick={() => toggle(action.kind)}
              >
                <span className="loupe__mark-glyph">
                  <ChinagraphMark kind={action.kind} />
                </span>
                {action.label}
                <kbd>{action.key.toUpperCase()}</kbd>
              </button>
            ))}
          </div>
        ) : null}
        {children}
      </aside>

      <Filmstrip
        label="Các ảnh trong bộ"
        items={photos.map((item) =>
          fresh?.id === item.id ? { ...item, freshMark: fresh.kind } : item,
        )}
        activeId={photo.id}
        onSelect={(_, next) => go(next)}
      />
    </dialog>
  );
}
