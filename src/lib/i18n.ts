export type Language = 'vi' | 'en';
export const normalizeText = (text: string) => text.replace(/\s+/g, ' ').trim();
export function languageFromPath(path: string): Language {
  return /^\/en(?:\/|$)/.test(path) ? 'en' : 'vi';
}
export function publicPath(path: string) {
  return path.replace(/^\/en(?=\/|$)/, '') || '/';
}
export function localizedHref(href: string, language: Language) {
  if (
    language !== 'en' ||
    !/^\/(?:$|(?:about|sample|guide|demo|work)(?:\/|[?#]|$)|[?#])/.test(href)
  )
    return href;
  return '/en' + href;
}
// Pure lookup with no dictionary of its own, so browser code that only calls t() does not bundle
// english.json (that lives in i18n-english.ts); English pages embed the merged dictionary instead.
export function lookup(
  text: string,
  language: Language,
  dictionaries: Record<string, string>[],
): string {
  if (language !== 'en') return text;
  const key = normalizeText(text);
  let value = '';
  for (const d of dictionaries) if (!value && Object.hasOwn(d, key)) value = d[key] || '';
  if (value) return text.replace(/\S[\s\S]*\S|\S/, () => value);
  // Dynamic labels use fixed templates; user-entered text is never translated.
  const patterns: [RegExp, (...matches: string[]) => string][] = [
    [/^(\d+) (khung hình|ảnh)$/, (n) => `${n} photos`],
    [/^(\d+) bộ ảnh$/, (n) => `${n} collections`],
    [/^Ý tưởng của bạn, (\d+)\/8 ảnh$/, (n) => `Your ideas, ${n}/8 photos`],
    [/^Mở (.+)$/, (label) => `Open ${lookup(label, 'en', dictionaries)}`],
    [/^So sánh (.+)$/, (label) => `Compare ${lookup(label, 'en', dictionaries)}`],
    [
      /^(Trước|Sau): (.+)$/,
      (side, label) =>
        `${side === 'Trước' ? 'Before' : 'After'}: ${lookup(label, 'en', dictionaries)}`,
    ],
    [
      /^(\d+) ảnh solo(?: \+ (\d+) ảnh couple)? retouch · Toàn bộ JPG$/,
      (solo, couple) =>
        `${solo} retouched solo photos${couple ? ` + ${couple} couple photos` : ''} · All JPGs`,
    ],
    [/^(\d+) ảnh retouch · Toàn bộ JPG$/, (n) => `${n} retouched photos · All JPGs`],
    [
      /^(\d+) ảnh solo \+ (\d+) ảnh couple · Toàn bộ JPG$/,
      (solo, couple) => `${solo} solo photos + ${couple} couple photos · All JPGs`,
    ],
    [
      /^Bạn nhận (\d+) ảnh retouch cơ bản cùng toàn bộ JPG của buổi chụp\.$/,
      (n) => `You receive ${n} photos with basic retouching, plus all session JPGs.`,
    ],
    [
      /^Gồm (\d+) ảnh solo, (\d+) ảnh couple được retouch và toàn bộ JPG của cả hai\.$/,
      (solo, couple) =>
        `Includes ${solo} retouched solo photos, ${couple} retouched couple photos, and all JPGs of both people.`,
    ],
    [/^(\d{1,3}(?:\.\d{3})+)K$/, (amount) => `${amount.replace(/\./g, ',')}K`],
    [
      /^(\d[\d.]*)\s*[₫đ]$/,
      (amount) => `${Number(amount.replace(/\./g, '')).toLocaleString('en-US')} VND`,
    ],
    [/^từ (.+)$/, (price) => `from ${lookup(price, 'en', dictionaries)}`],
    [/^Khung minh họa (\d+)$/, (n) => `Illustration frame ${n}`],
    [/^Xem demo (\d+)$/, (n) => `View demo ${n}`],
    [/^Khung hình (\d+): (.+)$/, (n, label) => `Frame ${n}: ${lookup(label, 'en', dictionaries)}`],
    [/^Điểm thích ở ảnh (\d+)$/, (n) => `What you like about photo ${n}`],
    [/^Đưa ảnh (\d+) lên trước$/, (n) => `Move photo ${n} earlier`],
    [/^Đưa ảnh (\d+) xuống sau$/, (n) => `Move photo ${n} later`],
    [/^(\d+) \/ (\d+) đã chuẩn bị$/, (done, total) => `${done} / ${total} ready`],
    [/^(\d+) điều khoản phù hợp với “(.+)”$/, (n, search) => `${n} terms match “${search}”`],
  ];
  for (const [pattern, format] of patterns) {
    const match = key.match(pattern);
    if (match) return format(...match.slice(1));
  }
  for (const separator of [' · ', ' / ']) {
    if (key.includes(separator))
      return key
        .split(separator)
        .map((part) => lookup(part, 'en', dictionaries))
        .join(separator);
  }
  return text;
}
/** Client helpers also work during static React rendering; middleware localizes SSR HTML. */
export function t(text: string) {
  if (typeof document === 'undefined') return text;
  return lookup(text, document.documentElement.lang === 'en' ? 'en' : 'vi', [clientOverrides()]);
}
let overridesCache: Record<string, string> | undefined;
export function publicHref(href: string) {
  return localizedHref(
    href,
    typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'vi',
  );
}
function clientOverrides() {
  if (overridesCache) return overridesCache;
  try {
    overridesCache = JSON.parse(
      document.querySelector('[data-english-dictionary]')?.textContent || '{}',
    );
  } catch {
    overridesCache = {};
  }
  return overridesCache!;
}
