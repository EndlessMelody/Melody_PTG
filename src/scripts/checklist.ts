document.querySelectorAll<HTMLElement>('[data-checklist]').forEach((checklist) => {
  const items = [...checklist.querySelectorAll<HTMLInputElement>('[data-checklist-item]')];
  const status = checklist.querySelector<HTMLElement>('[data-checklist-status]');
  const update = () => {
    const completed = items.filter((item) => item.checked).length;
    if (status) status.textContent = `${completed} / ${items.length} đã chuẩn bị`;
    checklist.style.setProperty('--checklist-progress', String(completed / items.length));
  };
  checklist.querySelector<HTMLElement>('[data-checklist-tools]')!.hidden = false;
  checklist.addEventListener('change', update);
  checklist.querySelector('[data-checklist-reset]')?.addEventListener('click', () => {
    items.forEach((item) => (item.checked = false));
    update();
  });
  update();
});
