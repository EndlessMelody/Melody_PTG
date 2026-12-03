import { t } from '../lib/i18n';
const media = matchMedia('(prefers-reduced-motion: reduce)');
const key = 'melody-motion';
const events = new EventTarget();
let preference = 'system';
try {
  preference = localStorage.getItem(key) === 'reduced' ? 'reduced' : 'system';
} catch {
  /* Preferences remain usable when storage is unavailable. */
}
export const motionPreference = {
  get matches() {
    return preference === 'reduced' || media.matches;
  },
  subscribe(listener: () => void) {
    events.addEventListener('change', listener);
    return () => events.removeEventListener('change', listener);
  },
};
function publish() {
  document.querySelectorAll<HTMLButtonElement>('[data-motion-toggle]').forEach((button) => {
    button.hidden = false;
    button.disabled = media.matches;
    button.setAttribute('aria-pressed', String(motionPreference.matches));
    const state = button.querySelector('[data-motion-state]');
    if (state)
      state.textContent = media.matches
        ? t('Theo thiết bị')
        : preference === 'reduced'
          ? t('Bật')
          : t('Tắt');
  });
  events.dispatchEvent(new Event('change'));
}
document.querySelectorAll<HTMLButtonElement>('[data-motion-toggle]').forEach((button) => {
  button.addEventListener('click', () => {
    preference = preference === 'reduced' ? 'system' : 'reduced';
    try {
      localStorage.setItem(key, preference);
    } catch {
      /* This page still follows the choice. */
    }
    publish();
  });
});
media.addEventListener('change', publish);
window.addEventListener('storage', (event) => {
  if (event.key !== key && event.key !== null) return;
  preference = event.newValue === 'reduced' ? 'reduced' : 'system';
  publish();
});
publish();
