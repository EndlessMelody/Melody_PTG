// The home page's story (STORY-PLAN.md): the visitor's shoot day in 11 chapters, each with its
// number, its name and the narration line the owner approved on 8 Dec 2026. The 3D chapters and
// the flat sections that share a chapter (optics + pricing, the moment + process, last frame +
// contact) take their eyebrow and line from here, so the numbering can never drift.
export const story = {
  '00': { name: 'Đang lên phim', line: 'Ba mươi sáu khung hình. Khung đầu tiên là của bạn.' },
  '01': { name: 'Lần gặp đầu tiên', line: 'Để mỗi khung hình kể nên câu chuyện của bạn.' },
  '02': { name: 'Sau kính ngắm', line: 'Trước khi bấm máy, mình nhìn qua kính ngắm cùng bạn.' },
  '03': { name: 'Chọn thế giới của bạn', line: 'Mỗi thế giới một ống kính. Bạn muốn bước vào đâu?' },
  '04': { name: 'Chỉnh sẵn các nút xoay', line: 'Chỉnh sẵn mọi thứ, để ngày chụp chỉ còn lại niềm vui.' },
  '05': { name: 'Khoảnh khắc', line: 'Rồi khoảnh khắc đến: ánh sáng, nhân vật, và bạn.' },
  '06': { name: 'Nơi ánh sáng thành ký ức', line: 'Ánh sáng chạm vào cảm biến, và ở lại thành ký ức.' },
  '07': { name: 'Phòng tối', line: 'Trong phòng tối, mình giữ lại đúng con người bạn.' },
  '08': { name: 'Một nghìn thế giới', line: 'Mỗi bộ ảnh là một thế giới mình từng cùng ai đó bước vào.' },
  '09': { name: 'Những dòng chữ nhỏ', line: 'Còn điều gì băn khoăn? Mình trả lời ở đây.' },
  '10': {
    name: 'Khung hình tiếp theo',
    line: 'Câu chuyện của bạn. Ống kính của mình. Khung hình tiếp theo của chúng ta.',
  },
} as const;
export type Chapter = keyof typeof story;
export const chapterLabel = (n: Chapter) => `${n} · ${story[n].name}`;
