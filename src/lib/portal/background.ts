// Colours of the animated Ghost Fibers background, chosen in Studio → Giới thiệu.
export type BackgroundColors = { base: string; line: string; glow: string };

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/** Neutral mauve-graphite, toned to the portfolio's warm monochrome prints. */
export const BACKGROUND_DEFAULT: BackgroundColors = {
  base: '#121011',
  line: '#1A1618',
  glow: '#5C4F54',
};

export const BACKGROUND_PRESETS: { label: string; colors: BackgroundColors }[] = [
  { label: 'Hồng tro (mặc định)', colors: BACKGROUND_DEFAULT },
  { label: 'Xám trung tính', colors: { base: '#111111', line: '#161616', glow: '#4E4E4E' } },
  { label: 'Sepia', colors: { base: '#14110E', line: '#1B1612', glow: '#5E5246' } },
  { label: 'Chàm (cũ)', colors: { base: '#120F17', line: '#140E35', glow: '#3437A0' } },
];

/** Falls back per colour, so a bad stored value never breaks the page. */
export function backgroundColors(value?: Partial<BackgroundColors> | null): BackgroundColors {
  const pick = (key: keyof BackgroundColors) =>
    value?.[key] && HEX_COLOR.test(value[key]!) ? value[key]! : BACKGROUND_DEFAULT[key];
  return { base: pick('base'), line: pick('line'), glow: pick('glow') };
}
