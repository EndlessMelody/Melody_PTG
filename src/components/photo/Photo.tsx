import type { CSSProperties, ReactNode } from 'react';
import { formatExposure, type PhotoExif } from '../../lib/exif';

/** Fallback frame for photos uploaded before their size was recorded. */
export const FALLBACK_RATIO = 4 / 5;

export const ratioOf = (width?: number | null, height?: number | null) =>
  width && height ? width / height : FALLBACK_RATIO;

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

/**
 * A photograph at its own proportions. The frame reserves space from the stored size, so the
 * layout never jumps, and shows the photo's dominant colour while the file loads.
 * Pass `crop` only where a layout must use a fixed frame: the crop then keeps the focal point.
 */
export function Photo({
  src,
  alt,
  width,
  height,
  color,
  focalX = 50,
  focalY = 50,
  crop,
  sizes,
  loading = 'lazy',
  className,
  children,
}: {
  src: string;
  alt: string;
  width?: number | null;
  height?: number | null;
  /** `#rrggbb` from melody_photos.dominant_color. */
  color?: string | null;
  focalX?: number;
  focalY?: number;
  /** Width / height of a fixed frame, e.g. 1 for a square. */
  crop?: number;
  sizes?: string;
  loading?: 'lazy' | 'eager';
  className?: string;
  /** Overlays such as <ChinagraphMark>, positioned over the frame. */
  children?: ReactNode;
}) {
  const style = {
    aspectRatio: String(crop ?? ratioOf(width, height)),
    '--photo-matte-color': color || undefined,
  } as CSSProperties;
  return (
    <span className={cx('photo', crop !== undefined && 'photo--crop', className)} style={style}>
      <img
        src={src}
        alt={alt}
        width={width || undefined}
        height={height || undefined}
        sizes={sizes}
        loading={loading}
        decoding="async"
        draggable={false}
        style={crop !== undefined ? { objectPosition: `${focalX}% ${focalY}%` } : undefined}
      />
      {children}
    </span>
  );
}

export type MarkKind = 'favorite' | 'pick' | 'reject' | 'uncertain';

export const markLabels: Record<MarkKind, string> = {
  favorite: 'Đã thích',
  pick: 'Đã chọn',
  reject: 'Đã loại',
  uncertain: 'Đang phân vân',
};

/** Pick and reject cancel each other; the other marks toggle on their own. */
export function toggleMark(marks: MarkKind[], kind: MarkKind): MarkKind[] {
  if (marks.includes(kind)) return marks.filter((m) => m !== kind);
  const opposite = kind === 'pick' ? 'reject' : kind === 'reject' ? 'pick' : undefined;
  return [...marks.filter((m) => m !== opposite), kind];
}

/**
 * A grease-pencil mark, as photographers draw on contact sheets: a loop for a favourite, a
 * tick for the photographer's pick, a strike for a reject, a question mark for "not sure".
 * Decorative: the control that sets the mark carries the accessible state.
 * `draw` animates the stroke once; use it only right after a person made the mark.
 */
export function ChinagraphMark({ kind, draw = false }: { kind: MarkKind; draw?: boolean }) {
  const className = cx('chinagraph', `chinagraph--${kind}`, draw && 'chinagraph--draw');
  if (kind === 'favorite' || kind === 'reject')
    return (
      <svg className={className} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <path
          pathLength={1}
          vectorEffect="non-scaling-stroke"
          d={
            kind === 'favorite'
              ? 'M54 3C21 1 3 25 4 52c1 28 22 45 48 44 28-1 45-22 44-48C95 22 74 4 44 7'
              : 'M7 93C30 68 61 36 94 6'
          }
        />
      </svg>
    );
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path
        pathLength={1}
        d={
          kind === 'pick'
            ? 'M3 13.5l5.5 5.5L21.5 4'
            : 'M7.5 8.5C7.5 4.5 16.5 3.5 16.5 8.5c0 3.5-4.5 3.8-4.5 7.5M12 20.5v.5'
        }
      />
    </svg>
  );
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** The technical register: filename, camera settings and capture time, nothing else. */
export function TechLine({
  filename,
  exif,
  takenAt,
  className,
}: {
  filename?: string;
  exif?: PhotoExif | null;
  takenAt?: string | null;
  className?: string;
}) {
  const parts = [
    filename,
    exif?.focal_length ? `${exif.focal_length} mm` : undefined,
    exif?.aperture ? `ƒ/${exif.aperture}` : undefined,
    exif?.exposure_time ? formatExposure(exif.exposure_time) : undefined,
    exif?.iso ? `ISO ${exif.iso}` : undefined,
  ].filter(Boolean);
  const camera = [exif?.model || exif?.make, exif?.lens].filter(Boolean).join(', ');
  const taken = takenAt && !Number.isNaN(Date.parse(takenAt)) ? new Date(takenAt) : undefined;
  if (!parts.length && !camera && !taken) return null;
  return (
    <p className={cx('tech-line', className)}>
      {parts.map((part) => (
        <span key={part}>{part}</span>
      ))}
      {camera ? <span>{camera}</span> : null}
      {taken ? <time dateTime={taken.toISOString()}>{dateFormat.format(taken)}</time> : null}
    </p>
  );
}
