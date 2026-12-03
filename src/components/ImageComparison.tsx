import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
export interface ComparisonProps {
  before: string;
  after: string;
  alt: string;
  note?: string;
  beforeLabel?: string;
  afterLabel?: string;
}
export default function ImageComparison({
  before,
  after,
  alt,
  note = '',
  beforeLabel: rawBeforeLabel = t('Trước'),
  afterLabel: rawAfterLabel = 'Sau',
}: ComparisonProps) {
  const beforeLabel = t(rawBeforeLabel);
  const afterLabel = t(rawAfterLabel);
  const [position, setPosition] = useState(50),
    [ratios, setRatios] = useState<{ a?: number; b?: number }>({});
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const images = root.current?.querySelectorAll('img');
    setRatios({
      a:
        images?.[0]?.complete && images[0].naturalWidth
          ? images[0].naturalWidth / images[0].naturalHeight
          : undefined,
      b:
        images?.[1]?.complete && images[1].naturalWidth
          ? images[1].naturalWidth / images[1].naturalHeight
          : undefined,
    });
    setPosition(50);
  }, [before, after]);
  const loaded = (side: 'a' | 'b', img: HTMLImageElement) => {
    const ratio = img.naturalWidth / img.naturalHeight;
    setRatios((r) => ({ ...r, [side]: ratio }));
  };
  const aligned = ratios.a && ratios.b && Math.abs(ratios.a / ratios.b - 1) < 0.01;
  return (
    <section ref={root} className="image-comparison" aria-label={t(`So sánh ${alt}`)}>
      <div className="comparison-labels">
        <span>{beforeLabel}</span>
        <span>{afterLabel}</span>
      </div>
      {aligned ? (
        <div className="comparison-canvas">
          <img
            draggable={false}
            decoding="async"
            src={before}
            alt={`${beforeLabel}: ${t(alt)}`}
            onLoad={(e) => loaded('a', e.currentTarget)}
          />
          <img
            draggable={false}
            decoding="async"
            className="comparison-overlay"
            onLoad={(e) => loaded('b', e.currentTarget)}
            src={after}
            alt={`${afterLabel}: ${t(alt)}`}
            style={{ clipPath: `inset(0 0 0 ${position}%)` }}
          />
          <span
            className="comparison-divider"
            aria-hidden="true"
            style={{ left: `${position}%` }}
          />
        </div>
      ) : (
        <div className="comparison-pair">
          <figure>
            <img
              draggable={false}
              decoding="async"
              src={before}
              alt={`${beforeLabel}: ${t(alt)}`}
              onLoad={(e) => loaded('a', e.currentTarget)}
            />
            <figcaption>{beforeLabel}</figcaption>
          </figure>
          <figure>
            <img
              draggable={false}
              decoding="async"
              src={after}
              alt={`${afterLabel}: ${t(alt)}`}
              onLoad={(e) => loaded('b', e.currentTarget)}
            />
            <figcaption>{afterLabel}</figcaption>
          </figure>
        </div>
      )}
      {aligned ? (
        <>
          <label className="comparison-range">
            <span>
              {t('Thanh so sánh')} {beforeLabel.toLowerCase()} / {afterLabel.toLowerCase()}
            </span>
            <input
              aria-label={t('Vị trí thanh so sánh')}
              type="range"
              min="0"
              max="100"
              value={position}
              onChange={(e) => setPosition(Number(e.target.value))}
            />
          </label>
          <div className="comparison-actions">
            <button type="button" onClick={() => setPosition(100)}>
              {t('Chỉ')} {beforeLabel.toLowerCase()}
            </button>
            <button type="button" onClick={() => setPosition(50)}>
              {t('Cả hai')}
            </button>
            <button type="button" onClick={() => setPosition(0)}>
              {t('Chỉ')} {afterLabel.toLowerCase()}
            </button>
          </div>
        </>
      ) : (
        <p className="comparison-hint">
          {ratios.a && ratios.b
            ? t('Hai ảnh khác tỷ lệ nên được đặt cạnh nhau để giữ nguyên khung hình.')
            : t('Hai bản ảnh được giữ nguyên khung hình để đối chiếu.')}
        </p>
      )}
      {note ? <p className="comparison-note">{t(note)}</p> : null}
    </section>
  );
}
