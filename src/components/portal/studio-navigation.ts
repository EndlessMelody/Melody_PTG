import { flushDrafts } from './useAutosave';
export async function prepareStudioNavigation() {
  await flushDrafts();
  if (document.querySelector('.studio-shell form[data-studio-pending="true"]'))
    throw new Error('Đang lưu thông tin. Anh đợi thao tác hoàn tất trước khi chuyển mục nhé.');
  const forms = [
    ...document.querySelectorAll<HTMLFormElement>('.studio-shell form[data-studio-dirty="true"]'),
  ];
  if (!forms.length) return;
  if (!window.confirm('Có thông tin chưa bấm Lưu. Anh muốn rời mục này và bỏ những thay đổi đó?'))
    throw new Error('Thông tin đang soạn vẫn được giữ. Anh bấm Lưu trước khi chuyển mục nhé.');
  forms.forEach((form) => delete form.dataset.studioDirty);
}
