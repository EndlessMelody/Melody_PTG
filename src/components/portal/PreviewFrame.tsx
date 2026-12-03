import { useEffect, useRef, useState } from 'react';
export default function PreviewFrame({
  viewport,
  revision,
  snapshotId,
  projectSlug,
  page,
}: {
  viewport: string;
  revision: number;
  snapshotId?: string;
  projectSlug?: string;
  page?: 'about' | 'sample';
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
  return (
    <div
      ref={ref}
      className="p-preview-frame"
      tabIndex={0}
      role="region"
      aria-label={`Preview ${viewport}. Dùng Tab để vào nội dung.`}
    >
      <iframe
        key={revision}
        title="Bản nháp website chỉ để xem"
        src={`/admin/preview/${projectSlug ? `work/${encodeURIComponent(projectSlug)}/` : page ? `${page}/` : ''}?v=${revision}${snapshotId ? `&revision=${snapshotId}` : ''}`}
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
