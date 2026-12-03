import { t } from '../lib/i18n';
import { setAccordionOpen } from './motion';

const tools = document.querySelector<HTMLElement>('[data-rules-tools]');
const accordion = document.querySelector<HTMLElement>('.rules-accordion');
const search = document.querySelector<HTMLInputElement>('#rules-search');
const clear = document.querySelector<HTMLButtonElement>('[data-clear-rules]');
const expand = document.querySelector<HTMLButtonElement>('[data-expand-rules]');
const status = document.querySelector<HTMLElement>('[data-rules-status]');
const empty = document.querySelector<HTMLElement>('[data-rules-empty]');
const groups = [...document.querySelectorAll<HTMLDetailsElement>('.rules-accordion details')];
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
let previousOpen: HTMLDetailsElement[] = [];
let searching = false;

document.querySelectorAll<HTMLButtonElement>('[data-copy-rule]').forEach((button) => {
  button.hidden = false;
  button.addEventListener('click', async () => {
    const actions = button.closest('.rule-actions');
    const message = actions?.querySelector<HTMLElement>('[data-rule-copy-status]');
    const field = actions?.querySelector<HTMLInputElement>('.rule-share-url');
    const url = new URL(location.href);
    url.search = '';
    url.hash = button.dataset.copyRule ?? '';
    try {
      await navigator.clipboard.writeText(url.href);
      if (message) message.textContent = t('Đã sao chép liên kết.');
      if (field) field.hidden = true;
    } catch {
      if (field) {
        field.value = url.href;
        field.hidden = false;
        field.focus();
        field.select();
      }
      if (message) message.textContent = t('Sao chép liên kết đã chọn.');
    }
  });
});

function filterRules() {
  if (!search || !accordion || !status || !empty || !clear || !expand) return;
  const query = normalize(search.value.trim());
  const words = query.split(/\s+/).filter(Boolean);
  if (query && !searching) previousOpen = groups.filter((group) => group.open);
  accordion.dataset.multiple = String(!!query);
  let count = 0;
  groups.forEach((group) => {
    const heading = normalize(group.querySelector('summary')?.textContent ?? '');
    const matchesHeading = words.every((word) => heading.includes(word));
    const items = [...group.querySelectorAll<HTMLLIElement>('.rule-list li')];
    items.forEach((item) => {
      const content = normalize(item.textContent ?? '');
      item.hidden = !!query && !matchesHeading && !words.every((word) => content.includes(word));
    });
    const visible = items.filter((item) => !item.hidden).length;
    group.hidden = visible === 0;
    count += visible;
    if (query) setAccordionOpen(group, visible > 0, false);
    else if (searching) setAccordionOpen(group, previousOpen.includes(group), false);
  });
  if (!query && previousOpen.length > 1) accordion.dataset.multiple = 'true';
  searching = !!query;
  clear.hidden = !query;
  expand.hidden = !!query;
  empty.hidden = count > 0;
  status.textContent = query
    ? `${count} điều khoản phù hợp với “${search.value.trim()}”`
    : t('05 chủ đề · Chọn mục bạn muốn tìm hiểu');
  syncExpandLabel();
}

function syncExpandLabel() {
  if (expand) {
    const allOpen = groups.every((group) => group.open);
    expand.textContent = allOpen ? t('Thu gọn tất cả −') : t('Mở tất cả +');
    expand.setAttribute('aria-expanded', String(allOpen));
  }
}

function openLinkedRule() {
  const group = groups.find((item) => `#${item.id}` === window.location.hash);
  if (!group || !accordion || !search) return;
  search.value = '';
  filterRules();
  groups.forEach((item) => setAccordionOpen(item, item === group, false));
  accordion.dataset.multiple = 'false';
  requestAnimationFrame(() => {
    group.scrollIntoView({ block: 'start' });
    group.querySelector('summary')?.focus({ preventScroll: true });
  });
}

if (tools && accordion && search && clear && expand) {
  tools.hidden = false;
  search.addEventListener('input', filterRules);
  clear.addEventListener('click', () => {
    search.value = '';
    filterRules();
    search.focus();
  });
  expand.addEventListener('click', () => {
    const open = !groups.every((group) => group.open);
    accordion.dataset.multiple = String(open);
    groups.forEach((group) => setAccordionOpen(group, open, false));
    syncExpandLabel();
  });
  groups.forEach((group) => group.addEventListener('toggle', syncExpandLabel));
  window.addEventListener('hashchange', openLinkedRule);
  // A repeated anchor click should also reopen a topic that was manually closed.
  document.querySelectorAll<HTMLAnchorElement>('a[href^="#rule-"]').forEach((link) => {
    link.addEventListener('click', () => {
      if (link.hash === window.location.hash) openLinkedRule();
    });
  });
  openLinkedRule();
}
