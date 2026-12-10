/**
 * Named Drive spots: a file in the Drive `promotion/` folder whose name (without extension)
 * equals a spot's name fills that spot on the website automatically. Shared by the server
 * (which applies them) and Studio Desk (which shows the checklist).
 */
export const BEHIND_SCENES_SLOTS = 12;
export const GEAR_SLOTS = 12;
export const SETUP_SLOTS = 6;
export const DEMO_SLOTS = 12;

export type SlotGroup = 'home' | 'about' | 'gear' | 'setup' | 'demo';
export const slotGroups: { id: SlotGroup; label: string }[] = [
  { id: 'home', label: 'Trang chủ' },
  { id: 'about', label: 'Behind the lens' },
  { id: 'gear', label: 'Thiết bị' },
  { id: 'setup', label: 'Setup' },
  { id: 'demo', label: 'Demo chọn ảnh' },
];

export interface DriveSlot {
  name: string;
  label: string;
  group: SlotGroup;
  /** Width / height of the frame the photo usually fills (for Studio previews). */
  ratio: number;
}

const series = (prefix: string, count: number, label: string, group: SlotGroup, ratio: number) =>
  Array.from({ length: count }, (_, i) => ({
    name: `${prefix}-${i + 1}`,
    label: `${label} ${i + 1}`,
    group,
    ratio,
  }));

/** Every website spot a Drive `promotion/` file can fill by name, in Studio order. */
export const websiteSlots: DriveSlot[] = [
  { name: 'hero', label: 'Ảnh hero (màn hình đầu trang chủ)', group: 'home', ratio: 4 / 5 },
  {
    name: 'card-cosplay',
    label: 'Thẻ Cosplay (Những câu chuyện bằng hình)',
    group: 'home',
    ratio: 5 / 4,
  },
  {
    name: 'card-portrait',
    label: 'Thẻ Portrait (Những câu chuyện bằng hình)',
    group: 'home',
    ratio: 5 / 4,
  },
  {
    name: 'card-outdoor',
    label: 'Thẻ Outdoor (Những câu chuyện bằng hình)',
    group: 'home',
    ratio: 5 / 4,
  },
  {
    name: 'about-portrait',
    label: 'Ảnh chân dung (trang chủ & Behind the lens)',
    group: 'about',
    ratio: 4 / 5,
  },
  ...series('behind', BEHIND_SCENES_SLOTS, 'Hậu trường', 'about', 4 / 3),
  ...series('gear', GEAR_SLOTS, 'Thiết bị', 'gear', 4 / 3),
  ...series('setup', SETUP_SLOTS, 'Setup', 'setup', 4 / 3),
  ...series('demo', DEMO_SLOTS, 'Ảnh demo', 'demo', 4 / 5),
];
/** @deprecated kept for older imports; the full list is `websiteSlots`. */
export const aboutDriveSlots = websiteSlots.filter((slot) => slot.group === 'about');
export const slotByName = (name: string) => websiteSlots.find((slot) => slot.name === name);

/** Focus point saved on the Drive file (`properties.melodyFocus`, "x,y" in percent). */
export interface Focus {
  x: number;
  y: number;
}
export function parseFocus(value: string | undefined): Focus | undefined {
  const match = /^(\d{1,3}(?:\.\d+)?),(\d{1,3}(?:\.\d+)?)$/.exec(value?.trim() || '');
  if (!match) return undefined;
  const x = Number(match[1]);
  const y = Number(match[2]);
  return x <= 100 && y <= 100 ? { x, y } : undefined;
}
export const formatFocus = (focus: Focus) =>
  `${Math.round(Math.min(100, Math.max(0, focus.x)))},${Math.round(Math.min(100, Math.max(0, focus.y)))}`;
/** CSS `object-position` for a spot, or '' when no focus is saved (browser default: centre). */
export const focusPosition = (focus: Focus | undefined) =>
  focus ? `object-position:${focus.x}% ${focus.y}%` : '';

const imageExtension = /\.(jpe?g|png|webp|avif)$/i;

/** `About-Portrait.JPG` → `about-portrait`; files without an image extension never match. */
export function slotNameOf(filename: string) {
  if (!imageExtension.test(filename)) return '';
  return filename.replace(imageExtension, '').trim().toLowerCase();
}

export interface SlotFile {
  id: string;
  name: string;
  modifiedTime?: string;
}

export interface SlotMatch<F extends SlotFile> {
  /** The file shown on the website for each filled spot (the newest when names collide). */
  chosen: Record<string, F>;
  /** Spots with more than one file of the same name, newest first. */
  duplicates: Record<string, F[]>;
  /** Files in promotion/ that fill no spot (still available for manual picks in Studio). */
  unmatched: F[];
}

export function matchDriveSlots<F extends SlotFile>(
  files: F[],
  slots: DriveSlot[] = websiteSlots,
): SlotMatch<F> {
  const names = new Set(slots.map((slot) => slot.name));
  const grouped = new Map<string, F[]>();
  const unmatched: F[] = [];
  for (const file of files) {
    const name = slotNameOf(file.name);
    if (!names.has(name)) {
      unmatched.push(file);
      continue;
    }
    grouped.set(name, [...(grouped.get(name) || []), file]);
  }
  const chosen: Record<string, F> = {};
  const duplicates: Record<string, F[]> = {};
  for (const [name, group] of grouped) {
    const newestFirst = [...group].sort(
      (a, b) =>
        Date.parse(b.modifiedTime || '0') - Date.parse(a.modifiedTime || '0') ||
        a.id.localeCompare(b.id),
    );
    chosen[name] = newestFirst[0]!;
    if (newestFirst.length > 1) duplicates[name] = newestFirst;
  }
  return { chosen, duplicates, unmatched };
}
