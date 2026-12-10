/**
 * Named Drive spots: a file in the Drive `promotion/` folder whose name (without extension)
 * equals a spot's name fills that spot on the website automatically. Shared by the server
 * (which applies them) and Studio Desk (which shows the checklist).
 */
export const BEHIND_SCENES_SLOTS = 12;

export interface DriveSlot {
  name: string;
  label: string;
}

export const aboutDriveSlots: DriveSlot[] = [
  { name: 'about-portrait', label: 'Ảnh chân dung (trang chủ & Behind the lens)' },
  ...Array.from({ length: BEHIND_SCENES_SLOTS }, (_, i) => ({
    name: `behind-${i + 1}`,
    label: `Hậu trường ${i + 1}`,
  })),
];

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
  slots: DriveSlot[] = aboutDriveSlots,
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
