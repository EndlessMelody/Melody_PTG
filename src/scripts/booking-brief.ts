import { pricing, type ShootMode } from '../content/pricing';

const brief = document.querySelector<HTMLElement>('[data-booking-brief]');
const mode = brief?.querySelector<HTMLSelectElement>('#booking-mode');
const people = brief?.querySelector<HTMLSelectElement>('#booking-people');
const concept = brief?.querySelector<HTMLInputElement>('#booking-concept');
const date = brief?.querySelector<HTMLInputElement>('#booking-date');
const locationField = brief?.querySelector<HTMLInputElement>('#booking-location');
const message = brief?.querySelector<HTMLTextAreaElement>('#booking-message');
const estimate = brief?.querySelector<HTMLElement>('[data-brief-estimate]');
const status = brief?.querySelector<HTMLElement>('[data-brief-status]');
const copy = brief?.querySelector<HTMLButtonElement>('[data-copy-brief]');

function updateBrief() {
  if (!mode || !people || !message || !estimate) return;
  const group = pricing[mode.value as ShootMode];
  const selected = group?.packages[Number(people.value)];
  const packageText =
    group && selected
      ? `${group.label} · ${selected.name} — ${selected.price}`
      : `Mình cần tư vấn · ${people.selectedOptions[0]?.text ?? 'Solo / Đơn'}`;
  estimate.textContent = selected
    ? `${packageText}. Chưa gồm chi phí ngoài gói.`
    : 'Chọn không gian để xem giá gói dự kiến.';
  message.value = [
    'Chào Melody, mình muốn trao đổi về một buổi chụp.',
    `Gói chụp: ${packageText}.`,
    `Nhân vật / concept: ${concept?.value.trim() || 'mình sẽ gửi thêm'}.`,
    `Ngày dự kiến: ${date?.value.trim() || 'mình sẽ trao đổi thêm'}.`,
    `Địa điểm: ${locationField?.value.trim() || 'TP. Hồ Chí Minh, mình cần tư vấn thêm'}.`,
    'Mình sẽ gửi kèm ảnh tham khảo. Melody tư vấn giúp mình lịch và tổng chi phí nhé!',
  ].join('\n');
  if (status) status.textContent = '';
}

if (brief && mode && message && copy && status) {
  brief.querySelector<HTMLElement>('[data-brief-fields]')!.hidden = false;
  copy.hidden = false;
  brief.addEventListener('input', updateBrief);
  brief.addEventListener('change', updateBrief);
  document
    .querySelectorAll<HTMLAnchorElement>('[data-booking-mode], [data-package-link]')
    .forEach((link) => {
      link.addEventListener('click', () => {
        mode.value = link.dataset.bookingMode ?? link.dataset.packageLink ?? '';
        if (people) people.value = link.dataset.packagePeople ?? '0';
        updateBrief();
        requestAnimationFrame(() => mode.focus({ preventScroll: true }));
      });
    });
  copy.addEventListener('click', async () => {
    const value = message.value;
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = 'Đã sao chép. Mở Facebook hoặc Instagram bên dưới để gửi cho Melody.';
    } catch {
      const preview = message.closest('details');
      if (preview) preview.open = true;
      message.focus();
      message.select();
      status.textContent = 'Hãy sao chép phần tin nhắn đã chọn, rồi gửi cho Melody.';
    }
  });
  updateBrief();
}
