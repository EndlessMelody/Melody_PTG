import { motionPreference } from './motion-preference';
const changeAnimations = new WeakMap<Element, Animation>();

export function revealChange(element: Element | null, distance = 4) {
  if (!element || motionPreference.matches) return;
  changeAnimations.get(element)?.cancel();
  const animation = element.animate(
    [
      { opacity: 0.4, transform: `translateY(${distance}px)` },
      { opacity: 1, transform: 'translateY(0)' },
    ],
    { duration: 240, easing: 'cubic-bezier(.22,1,.36,1)' },
  );
  changeAnimations.set(element, animation);
  animation.finished
    .catch(() => undefined)
    .finally(() => {
      if (changeAnimations.get(element) === animation) changeAnimations.delete(element);
    });
}

document.querySelectorAll<HTMLElement>('.chooser-options').forEach((group) => {
  const indicator = document.createElement('i');
  indicator.className = 'chooser-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  group.prepend(indicator);
  const update = () => {
    const selected = group.querySelector<HTMLInputElement>('input:checked')?.closest('label');
    if (!selected) return;
    group.style.setProperty('--segment-x', `${selected.offsetLeft}px`);
    group.style.setProperty('--segment-width', `${selected.offsetWidth}px`);
    group.dataset.segmentReady = '';
  };
  group.addEventListener('change', update);
  new ResizeObserver(update).observe(group);
  document.fonts.ready.then(update);
  update();
});

document.addEventListener('change', (event) => {
  if ((event.target as Element).closest('[data-package-chooser]'))
    revealChange(document.querySelector('.chooser-result'));
});
document.addEventListener('click', (event) => {
  const target = (event.target as Element).closest(
    '[data-sample-mode], [data-sample-view], [data-work-view], [data-moodboard-pick]',
  );
  if (!target) return;
  requestAnimationFrame(() => {
    if (target.matches('[data-moodboard-pick]')) revealChange(target, 0);
    else
      revealChange(
        document.querySelector(
          '[data-sample-panel]:not([hidden]), [data-work-panel]:not([hidden])',
        ),
      );
  });
});
document.querySelectorAll<HTMLDialogElement>('dialog').forEach((dialog) => {
  new MutationObserver(() => {
    if (dialog.open) revealChange(dialog, 8);
  }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
});
document.querySelectorAll('details').forEach((details) =>
  details.addEventListener('toggle', () => {
    if (details.open && !details.closest('.rules-accordion, .faq-accordion'))
      revealChange(details.querySelector('summary + *'));
  }),
);
