import { useState } from 'react';
import { ContactSheet } from '../photo/ContactSheet';
import { Filmstrip } from '../photo/Filmstrip';
import { Loupe, type LoupeMarkAction, type LoupePhoto } from '../photo/Loupe';
import { ChinagraphMark, Photo, TechLine, toggleMark } from '../photo/Photo';

/** Plain tonal frames standing in for photographs: never shown outside /dev/ui/. */
const frame = (width: number, height: number, from: string, to: string, n: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="50%" fill="#fff" fill-opacity=".55" font-family="monospace" font-size="${Math.round(Math.min(width, height) / 10)}" text-anchor="middle" dominant-baseline="middle">placeholder ${n}</text></svg>`,
  )}`;

const samples: [number, number, string, string][] = [
  [4000, 6000, '#6d5a4b', '#2b2420'],
  [6000, 4000, '#40556b', '#1d2631'],
  [4000, 5000, '#7d6a5a', '#3a302a'],
  [5000, 5000, '#5c6b4f', '#262c21'],
  [6000, 3375, '#7a4f4a', '#2e1e1c'],
  [4000, 6000, '#4b4f6d', '#1f2130'],
  [6000, 4000, '#6b6340', '#2c291b'],
  [4000, 6000, '#5a6e6b', '#222b2a'],
];

const initial: LoupePhoto[] = samples.map(([width, height, from, to], i) => ({
  id: `sample-${i + 1}`,
  src: frame(width / 20, height / 20, from, to, i + 1),
  full: frame(width / 5, height / 5, from, to, i + 1),
  alt: `Khung mẫu ${i + 1}`,
  width,
  height,
  color: from,
  filename: `IMG_04${String(12 + i).padStart(2, '0')}.jpg`,
  exif: {
    model: 'ILCE-7M4',
    lens: 'FE 85mm F1.8',
    focal_length: 85,
    aperture: 2.8,
    exposure_time: 1 / 200,
    iso: 400,
  },
  takenAt: `2026-11-14T15:${String(30 + i).padStart(2, '0')}:05+07:00`,
  marks: i === 1 ? ['favorite'] : i === 3 ? ['reject'] : i === 5 ? ['pick', 'favorite'] : [],
}));

const actions: LoupeMarkAction[] = [
  { kind: 'favorite', key: 'f', label: 'Thích' },
  { kind: 'pick', key: 'p', label: 'Chọn' },
  { kind: 'reject', key: 'x', label: 'Loại' },
  { kind: 'uncertain', key: 'u', label: 'Phân vân' },
];

export default function PhotoDemo() {
  const [photos, setPhotos] = useState(initial);
  const [open, setOpen] = useState<number>();
  const [strip, setStrip] = useState(initial[0]!.id);
  return (
    <div className="photo-demo" data-photo-theme="dark">
      <h2>Contact sheet</h2>
      <p>
        Each frame keeps its own ratio. Open one for the loupe: ← → to move, F P X U to mark, Esc to
        close.
      </p>
      <ContactSheet label="Khung mẫu" items={photos} onOpen={setOpen} />
      <h2>Filmstrip</h2>
      <Filmstrip label="Khung mẫu" items={photos} activeId={strip} onSelect={setStrip} />
      <h2>Photo, cropped to a square with a focal point</h2>
      <div className="photo-demo__row">
        <Photo
          src={photos[0]!.src}
          alt="Khung mẫu 1, cắt vuông"
          width={4000}
          height={6000}
          color={photos[0]!.color}
          crop={1}
          focalX={50}
          focalY={25}
        />
        <Photo
          src={photos[1]!.src}
          alt="Khung mẫu 2"
          width={6000}
          height={4000}
          color={photos[1]!.color}
        >
          <ChinagraphMark kind="favorite" />
        </Photo>
      </div>
      <h2>Technical line</h2>
      <TechLine filename="IMG_0412.jpg" exif={photos[0]!.exif} takenAt={photos[0]!.takenAt} />
      {open !== undefined ? (
        <Loupe
          title="Buổi chụp mẫu, Thảo Điền"
          photos={photos}
          index={open}
          onIndexChange={setOpen}
          onClose={() => setOpen(undefined)}
          actions={actions}
          onToggleMark={(photo, kind) =>
            setPhotos((all) =>
              all.map((p) =>
                p.id === photo.id ? { ...p, marks: toggleMark(p.marks || [], kind) } : p,
              ),
            )
          }
        />
      ) : null}
    </div>
  );
}
