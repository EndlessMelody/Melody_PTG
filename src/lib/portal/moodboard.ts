import type { Moodboard } from './types';
const key = 'melody-inspiration-v1',
  ttl = 7 * 86400000;
let memory: Moodboard | null = null;
export function getMoodboard(): Moodboard {
  if (memory) return memory;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (
      saved &&
      Date.now() - saved.updated < ttl &&
      Array.isArray(saved.items) &&
      saved.items.length <= 8
    ) {
      memory = {
        note: typeof saved.note === 'string' ? saved.note.slice(0, 1400) : '',
        items: saved.items
          .filter(
            (p: Record<string, unknown>) =>
              ['key', 'url', 'title', 'alt', 'note'].every((k) => typeof p[k] === 'string') &&
              String(p.url).startsWith('/') &&
              !String(p.url).startsWith('//'),
          )
          .map((p: Moodboard['items'][number]) => ({ ...p, note: p.note.slice(0, 500) })),
      };
      return memory!;
    }
    localStorage.removeItem(key);
  } catch {}
  return (memory = { items: [], note: '' });
}
export function setMoodboard(board: Moodboard) {
  memory = board;
  let persistent = true;
  try {
    localStorage.setItem(key, JSON.stringify({ ...board, updated: Date.now() }));
  } catch {
    persistent = false;
  }
  window.dispatchEvent(new CustomEvent('melody:moodboard-update'));
  return persistent;
}
export function addMoodboard(photo: Omit<Moodboard['items'][number], 'note'>) {
  const board = getMoodboard();
  if (board.items.some((p) => p.key === photo.key)) return 'Ảnh này đã có trong ý tưởng của bạn.';
  if (board.items.length >= 8)
    return 'Moodboard tối đa 8 ảnh. Mở Ý tưởng của bạn để bỏ hoặc thay ảnh.';
  const saved = setMoodboard({ ...board, items: [...board.items, { ...photo, note: '' }] });
  return saved
    ? 'Đã lưu vào ý tưởng của bạn.'
    : 'Đã chọn ảnh. Trình duyệt không lưu được trên thiết bị; giữ trang mở đến khi gửi yêu cầu.';
}
export const moodboardRequest = () => {
  const board = getMoodboard();
  return { note: board.note, items: board.items.map(({ key, note }) => ({ key, note })) };
};
