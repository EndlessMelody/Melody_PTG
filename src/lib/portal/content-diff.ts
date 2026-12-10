const labels: Record<string, string> = {
  heroTitle: 'Tiêu đề hero',
  heroDescription: 'Giới thiệu hero',
  introduction: 'Giới thiệu',
  about: 'Về Melody',
  gear: 'Thiết bị',
  gearIds: 'Thiết bị của bộ ảnh',
  portrait: 'Ảnh chân dung',
  portraitAlt: 'Mô tả chân dung',
  story: 'Câu chuyện',
  approach: 'Cách mình chụp',
  behindScenes: 'Hậu trường',
  heroImage: 'Ảnh hero',
  heroFocal: 'Trọng tâm hero',
  background: 'Màu nền',
  base: 'Màu nền gốc',
  line: 'Màu sợi',
  glow: 'Màu ánh sáng',
  projects: 'Bộ ảnh',
  portfolio: 'Ảnh portfolio',
  quotes: 'Feedback',
  pricing: 'Nội dung gói chụp',
  catalog: 'Giá và số ảnh',
  extraRate: 'Giá ảnh thêm',
  rules: 'Quy định',
  essentials: 'Điều cần nhớ',
  preparation: 'Checklist',
  faqs: 'FAQ',
  banner: 'Banner',
  settings: 'Liên hệ và thanh toán',
  featuredProjectIds: 'Bộ ảnh chủ lực',
  heroProjectIds: 'Bộ ảnh trên hero',
  setups: 'Setup thiết bị',
  points: 'Điểm thiết bị',
  demoPhotos: 'Ảnh demo',
};
export function contentChanges(current: unknown, previous: unknown) {
  const changes: { label: string; current: string; previous: string }[] = [];
  function visit(a: unknown, b: unknown, path: string[]) {
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      const aa = a as Record<string, unknown>,
        bb = b as Record<string, unknown>;
      for (const key of new Set([...Object.keys(aa), ...Object.keys(bb)]))
        visit(aa[key], bb[key], [...path, key]);
    } else
      changes.push({
        label: path.map((p) => labels[p] || p).join(' / '),
        current: a === undefined ? 'Không có' : typeof a === 'string' ? a : JSON.stringify(a),
        previous: b === undefined ? 'Không có' : typeof b === 'string' ? b : JSON.stringify(b),
      });
  }
  visit(current, previous, []);
  return changes;
}
