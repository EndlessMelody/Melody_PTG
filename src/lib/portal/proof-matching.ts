export const frameStem = (name: string) =>
  name
    .trim()
    .normalize('NFC')
    .replace(/\.[^.]+$/, '')
    .toLocaleLowerCase('vi');
export function matchProof(name: string, photos: { id: string; filename: string }[]) {
  const matches = photos.filter((p) => frameStem(p.filename) === frameStem(name));
  return matches.length === 1 ? matches[0]!.id : '';
}
