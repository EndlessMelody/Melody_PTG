import { pricing as originalPricing, type ShootMode } from '../content/pricing';
import type { PromotionContent } from '../lib/portal/types';
import { getMoodboard, moodboardRequest, setMoodboard } from '../lib/portal/moodboard';
import { t } from '../lib/i18n';

const brief = document.querySelector<HTMLFormElement>('[data-booking-brief]');
const pricing: typeof originalPricing = brief?.dataset.pricing
  ? JSON.parse(brief.dataset.pricing)
  : originalPricing;
const mode = brief?.querySelector<HTMLSelectElement>('#booking-mode');
const people = brief?.querySelector<HTMLSelectElement>('#booking-people');
const concept = brief?.querySelector<HTMLInputElement>('#booking-concept');
const date = brief?.querySelector<HTMLInputElement>('#booking-date');
const locationField = brief?.querySelector<HTMLInputElement>('#booking-location');
const message = brief?.querySelector<HTMLTextAreaElement>('#booking-message');
const estimate = brief?.querySelector<HTMLElement>('[data-brief-estimate]');
const status = brief?.querySelector<HTMLElement>('[data-brief-status]');
const copy = brief?.querySelector<HTMLButtonElement>('[data-copy-brief]');
const catalog: PromotionContent['catalog'] | undefined = brief?.dataset.catalog
  ? JSON.parse(brief.dataset.catalog)
  : undefined;
const draftKey = 'melody:booking-draft:v1';
const english = document.documentElement.lang === 'en';
let step = 0;
let requestKey = crypto.randomUUID();
let languageSwitch = false;
try {
  languageSwitch = sessionStorage.getItem('melody:language-destination') === location.pathname;
  sessionStorage.removeItem('melody:language-destination');
  const draft = JSON.parse(sessionStorage.getItem(draftKey) || '{}');
  if (draft.updatedAt > Date.now() - 86400000) {
    brief
      ?.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input[name],select[name]')
      .forEach((field) => {
        const value = draft.fields?.[field.name];
        if (typeof value === 'string' && field.name !== 'website' && value.length <= 2000)
          field.value = value;
      });
    if ([0, 1, 2].includes(draft.step)) step = draft.step;
    if (typeof draft.requestKey === 'string' && /^[a-f0-9-]{36}$/.test(draft.requestKey))
      requestKey = draft.requestKey;
  }
} catch {
  /* Browser storage is optional. */
}
function saveDraft() {
  if (!brief) return;
  const fields = Object.fromEntries(
    [...brief.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input[name],select[name]')]
      .filter((field) => field.name !== 'website')
      .map((field) => [field.name, field.value]),
  );
  try {
    sessionStorage.setItem(
      draftKey,
      JSON.stringify({ fields, step, requestKey, updatedAt: Date.now() }),
    );
  } catch {
    /* Optional storage. */
  }
}
brief?.addEventListener('input', saveDraft);
brief?.addEventListener('change', saveDraft);
document
  .querySelectorAll('[data-language-switch]')
  .forEach((link) => link.addEventListener('click', saveDraft));
function showStep(next: number, focus = true) {
  if (!brief) return;
  step = next;
  saveDraft();
  brief.querySelectorAll<HTMLElement>('[data-brief-step]').forEach((el) => {
    el.hidden = Number(el.dataset.briefStep) !== step;
  });
  brief.querySelectorAll<HTMLElement>('[data-step-link]').forEach((el) => {
    if (Number(el.dataset.stepLink) === step) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
  });
  brief.querySelector<HTMLButtonElement>('[data-brief-back]')!.hidden = step === 0;
  brief.querySelector<HTMLButtonElement>('[data-brief-next]')!.hidden = step === 2;
  brief.querySelector<HTMLButtonElement>('[data-brief-next]')!.textContent =
    step === 0 ? t('Tiếp tục với ý tưởng') : t('Tiếp tục với liên hệ');
  brief.querySelector<HTMLButtonElement>('[data-send-request]')!.hidden = step !== 2;
  if (focus)
    brief
      .querySelector<HTMLElement>(`[data-brief-step="${step}"] h3`)
      ?.focus({ preventScroll: true });
}
function validateStep(index: number) {
  const controls = brief?.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
    `[data-brief-step="${index}"] input, [data-brief-step="${index}"] select`,
  );
  let first: HTMLInputElement | HTMLSelectElement | undefined;
  controls?.forEach((input) => {
    const invalid =
      !input.checkValidity() ||
      (input.required && !input.value.trim()) ||
      (input.name === 'reference' && !!input.value && !/^https:\/\//i.test(input.value));
    let error = document.getElementById(`${input.id}-error`);
    if (invalid) {
      first ||= input;
      input.setAttribute('aria-invalid', 'true');
      if (!error) {
        error = document.createElement('span');
        error.id = `${input.id}-error`;
        error.className = 'brief-field-error';
        input.after(error);
      }
      error.textContent =
        input.type === 'url'
          ? t('Hãy nhập liên kết bắt đầu bằng https://.')
          : t('Vui lòng điền thông tin này.');
      input.setAttribute('aria-describedby', error.id);
    } else {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      error?.remove();
    }
  });
  first?.focus();
  return !first;
}

function updateBrief() {
  if (!mode || !people || !message || !estimate) return;
  const group = pricing[mode.value as ShootMode];
  const selected = group?.packages[Number(people.value)];
  const packageText =
    group && selected
      ? `${group.label} · ${t(selected.name)} — ${t(selected.price)}`
      : `${t('Mình cần tư vấn')} · ${people.selectedOptions[0]?.text ?? t('Solo / Đơn')}`;
  estimate.textContent = selected
    ? `${packageText}. ${english ? 'Additional costs are excluded.' : t('Chưa gồm chi phí ngoài gói.')}`
    : t('Chọn không gian để xem giá gói dự kiến.');
  message.value = (
    english
      ? [
          "Hi Melody, I'd like to discuss a photo session.",
          `Package: ${packageText}.`,
          `Character / concept: ${concept?.value.trim() || "I'll send more details"}.`,
          `Preferred date: ${date?.value.trim() || 'to be discussed'}.`,
          `Location: ${locationField?.value.trim() || "Ho Chi Minh City — I'd like some advice"}.`,
          "I'll send reference photos too. Could you help me with availability and the total cost?",
          ...(getMoodboard().note ? [`Overall inspiration: ${getMoodboard().note}`] : []),
          ...getMoodboard().items.map(
            (p, i) =>
              `Reference ${i + 1}: ${new URL(p.url, location.origin).href}${p.note ? ` — ${p.note}` : ''}`,
          ),
        ]
      : [
          t('Chào Melody, mình muốn trao đổi về một buổi chụp.'),
          `Gói chụp: ${packageText}.`,
          `Nhân vật / concept: ${concept?.value.trim() || t('mình sẽ gửi thêm')}.`,
          `Ngày dự kiến: ${date?.value.trim() || t('mình sẽ trao đổi thêm')}.`,
          `Địa điểm: ${locationField?.value.trim() || t('TP. Hồ Chí Minh, mình cần tư vấn thêm')}.`,
          t('Mình sẽ gửi kèm ảnh tham khảo. Melody tư vấn giúp mình lịch và tổng chi phí nhé!'),
          ...(getMoodboard().note ? [`Cảm hứng chung: ${getMoodboard().note}`] : []),
          ...getMoodboard().items.map(
            (p, i) =>
              `Ảnh tham khảo ${i + 1}: ${new URL(p.url, location.origin).href}${p.note ? ` — ${p.note}` : ''}`,
          ),
        ]
  ).join('\n');
  const summary = brief?.querySelector<HTMLElement>('[data-brief-review]');
  const allowance = catalog?.[mode.value as ShootMode]?.[Number(people.value)];
  if (summary)
    summary.textContent = english
      ? `${packageText}\n${concept?.value.trim() || "I'd like concept advice"} · ${date?.value.trim() || 'Date to be confirmed'}\n${allowance ? `Includes ${allowance.solo} solo photos + ${allowance.couple} couple photos. ` : ''}Studio, location, makeup, travel, and agreed extras are charged separately. Your date is reserved only after Melody confirms the deposit and time.`
      : `${packageText}\n${concept?.value.trim() || t('Concept cần tư vấn')} · ${date?.value.trim() || t('Chưa chốt ngày')}\n${allowance ? `Trong gói: ${allowance.solo} ảnh solo + ${allowance.couple} ảnh couple. ` : ''}Chưa gồm studio, địa điểm, makeup, di chuyển và khoản ngoài gói đã thỏa thuận. Lịch chỉ được giữ khi Melody xác nhận đủ cọc và thời gian.`;
  if (status) status.textContent = '';
  if (summary && getMoodboard().items.length)
    summary.textContent += english
      ? `\nMoodboard: ${getMoodboard().items.length} photos with notes.`
      : `\nMoodboard: ${getMoodboard().items.length} ảnh kèm ghi chú.`;
}

if (brief && mode && message && copy && status) {
  brief.querySelector<HTMLElement>('[data-brief-fields]')!.hidden = false;
  brief.querySelector<HTMLElement>('[data-brief-steps]')!.hidden = false;
  brief.querySelector<HTMLElement>('[data-wizard-actions]')!.hidden = false;
  brief.querySelector('[data-brief-next]')?.addEventListener('click', () => {
    if (validateStep(step)) showStep(Math.min(2, step + 1));
  });
  brief
    .querySelector('[data-brief-back]')
    ?.addEventListener('click', () => showStep(Math.max(0, step - 1)));
  brief.querySelectorAll<HTMLElement>('[data-step-link]').forEach((button) =>
    button.addEventListener('click', () => {
      const target = Number(button.dataset.stepLink);
      if (target <= step || validateStep(step)) showStep(target);
    }),
  );
  brief.querySelectorAll<HTMLElement>('[data-recommend]').forEach((button) =>
    button.addEventListener('click', () => {
      mode.value = button.dataset.recommend || '';
      updateBrief();
    }),
  );
  copy.hidden = false;
  brief.addEventListener('input', updateBrief);
  window.addEventListener('melody:moodboard-update', updateBrief);
  brief.addEventListener('change', updateBrief);
  document.addEventListener('melody:booking-context', (event) => {
    const detail = (event as CustomEvent<{ mode?: string; people?: string; concept?: string }>)
      .detail;
    if (detail.mode !== undefined && ['', 'fes', 'studio', 'outdoor'].includes(detail.mode))
      mode.value = detail.mode;
    if (detail.people !== undefined && people && ['0', '1'].includes(detail.people))
      people.value = detail.people;
    if (detail.concept !== undefined && concept) concept.value = detail.concept.slice(0, 180);
    if (Object.keys(detail).length) showStep(0, false);
    updateBrief();
  });
  document
    .querySelectorAll<HTMLAnchorElement>('[data-booking-mode], [data-package-link]')
    .forEach((link) => {
      link.addEventListener('click', () => {
        mode.value = link.dataset.bookingMode ?? link.dataset.packageLink ?? '';
        if (people) people.value = link.dataset.packagePeople ?? '0';
        showStep(0, false);
        updateBrief();
        requestAnimationFrame(() => mode.focus({ preventScroll: true }));
      });
    });
  copy.addEventListener('click', async () => {
    const value = message.value;
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = t('Đã sao chép. Mở Facebook hoặc Instagram bên dưới để gửi cho Melody.');
    } catch {
      const preview = message.closest('details');
      if (preview) preview.open = true;
      message.focus();
      message.select();
      status.textContent = t('Hãy sao chép phần tin nhắn đã chọn, rồi gửi cho Melody.');
    }
  });
  const prefill = new URLSearchParams(location.search);
  if (!languageSwitch && concept && prefill.get('concept'))
    concept.value = prefill.get('concept')!.slice(0, 180);
  if (!languageSwitch && ['fes', 'studio', 'outdoor'].includes(prefill.get('mode') || ''))
    mode.value = prefill.get('mode')!;
  updateBrief();
  showStep(step, false);
  const send = brief.querySelector<HTMLButtonElement>('[data-send-request]');
  const requestStatus = brief.querySelector<HTMLElement>('[data-request-status]');
  let submitted = false;
  brief.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (document.querySelector('.promotion-preview')) {
      if (requestStatus)
        requestStatus.textContent = t('Preview chỉ để xem. Yêu cầu chưa được gửi.');
      return;
    }
    if (step !== 2) {
      if (validateStep(step)) showStep(step + 1);
      return;
    }
    if (!validateStep(1)) {
      showStep(1, false);
      return;
    }
    if (!validateStep(2)) return;
    if (!send || !requestStatus || submitted) return;
    const fields = new FormData(brief);
    send.disabled = true;
    send.textContent = t('Đang gửi…');
    requestStatus.textContent = '';
    try {
      const response = await fetch('/api/public/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept-Language': english ? 'en' : 'vi' },
        body: JSON.stringify({
          name: String(fields.get('client-name') || '').trim(),
          contact: String(fields.get('client-contact') || '').trim(),
          channel: String(fields.get('channel') || 'facebook'),
          mode: mode.value,
          people: Number(people?.value || 0) + 1,
          concept: concept?.value.trim() || '',
          preferred_date: date?.value.trim() || '',
          location: locationField?.value.trim() || '',
          reference: String(fields.get('reference') || '').trim(),
          website: String(fields.get('website') || ''),
          request_key: requestKey,
          moodboard: moodboardRequest(),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error || t('Chưa gửi được yêu cầu. Bạn có thể nhắn trực tiếp qua kênh bên dưới.'),
        );
      submitted = true;
      try {
        sessionStorage.removeItem(draftKey);
      } catch {
        /* Optional storage. */
      }
      setMoodboard({ items: [], note: '' });
      send.textContent = t('Đã gửi yêu cầu');
      requestStatus.textContent = t(
        'Melody đã nhận được yêu cầu và sẽ liên hệ qua thông tin bạn để lại. Lịch chưa được giữ ở bước này.',
      );
    } catch (error) {
      requestStatus.textContent =
        error instanceof Error ? error.message : t('Chưa gửi được yêu cầu. Vui lòng thử lại.');
      send.disabled = false;
      send.textContent = t('Gửi yêu cầu đặt chụp');
    }
  });
}
