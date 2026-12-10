import { useEffect, useRef, useState } from 'react';
export default function PreviewFrame({
  viewport,
  revision,
  snapshotId,
  projectSlug,
  page,
  slots = false,
}: {
  viewport: string;
  revision: number;
  snapshotId?: string;
  projectSlug?: string;
  page?: 'about' | 'sample';
  /** Show the Drive spot name on every photo spot (Studio → Ảnh website). */
  slots?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 500, height: 700 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      setSize({ width: el.clientWidth, height: el.clientHeight }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const width = viewport === 'mobile' ? 390 : viewport === 'tablet' ? 768 : 1440;
  const scale = Math.min(1, size.width / width);
  const frame = useRef<HTMLIFrameElement>(null);
  // Spot labels inside the scaled-down preview stay readable: tell the page how small it is.
  const sendScale = () =>
    frame.current?.contentWindow?.postMessage(
      { type: 'melody:label-scale', scale: 1 / scale },
      location.origin,
    );
  useEffect(() => {
    if (slots) sendScale();
  });
  return (
    <div
      ref={ref}
      className="p-preview-frame"
      tabIndex={0}
      role="region"
      aria-label={`Preview ${viewport}. Dùng Tab để vào nội dung.`}
    >
      <iframe
        ref={frame}
        onLoad={() => slots && sendScale()}
        key={`${revision}-${slots}`}
        title="Bản nháp website chỉ để xem"
        src={`/admin/preview/${projectSlug ? `work/${encodeURIComponent(projectSlug)}/` : page ? `${page}/` : ''}?v=${revision}${snapshotId ? `&revision=${snapshotId}` : ''}${slots ? '&slots=1' : ''}`}
        sandbox="allow-same-origin allow-scripts"
        style={{
          width,
          height: Math.round(size.height / scale),
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
        loading="lazy"
      />
    </div>
  );
}
