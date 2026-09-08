// Progressive enhancement: content remains visible when motion or JavaScript is unavailable.
const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
const sections = document.querySelectorAll<HTMLElement>('main > section');
const header = document.querySelector<HTMLElement>('.site-header');
const navLinks = document.querySelectorAll<HTMLAnchorElement>('.desktop-nav a');
const progressBar = document.querySelector<HTMLElement>('.scroll-progress span');
const workflow = document.querySelector<HTMLElement>('.workflow-list');
const workflowSection = document.querySelector<HTMLElement>('#process');
const steps = workflow?.querySelectorAll<HTMLElement>('.workflow-item');
const scene = document.querySelector<HTMLElement>('.hero-scene');
const hero = document.querySelector<HTMLElement>('.hero');
const revealAnimations = new Set<Animation>();
let frame = 0;
let pointerX = 0;
let pointerY = 0;
let headerScrolled = false;
const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

function updateFrame() {
  frame = 0;
  if (document.hidden) return;
  const distance = root.scrollHeight - window.innerHeight;
  if (progressBar)
    progressBar.style.transform = `scaleX(${distance > 0 ? clamp(window.scrollY / distance) : 0})`;
  const nextHeaderScrolled = window.scrollY > 24;
  if (header && nextHeaderScrolled !== headerScrolled) {
    headerScrolled = nextHeaderScrolled;
    header.dataset.scrolled = String(headerScrolled);
  }
  if (workflow && workflowSection && steps) {
    const rect = workflowSection.getBoundingClientRect();
    const progress = reduced.matches
      ? 1
      : clamp((window.innerHeight * 0.85 - rect.top) / (rect.height * 0.85));
    workflow.style.setProperty('--workflow-progress', String(progress));
    steps.forEach((step, index) =>
      step.classList.toggle('is-reached', progress > index / steps.length),
    );
  }
  if (scene) {
    const canMove = !reduced.matches && finePointer.matches && hero?.dataset.active === 'true';
    scene.style.setProperty('--parallax-x', `${canMove ? pointerX : 0}px`);
    scene.style.setProperty('--parallax-y', `${canMove ? pointerY : 0}px`);
  }
}
function requestFrame() {
  if (!frame && !document.hidden) frame = requestAnimationFrame(updateFrame);
}

function syncPreferences() {
  root.dataset.motion = reduced.matches ? 'reduced' : 'full';
  root.dataset.pageVisible = String(!document.hidden);
  for (const animation of revealAnimations) {
    if (reduced.matches) animation.cancel();
    else if (document.hidden) animation.pause();
    else animation.play();
  }
  if (document.hidden && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  if (document.hidden || reduced.matches || !finePointer.matches) {
    pointerX = 0;
    pointerY = 0;
  }
  requestFrame();
}

const activeObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      (entry.target as HTMLElement).dataset.active = String(entry.isIntersecting);
    });
    requestFrame();
  },
  { threshold: 0.01 },
);
sections.forEach((section) => activeObserver.observe(section));

const navObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      navLinks.forEach((link) => {
        if (link.hash === `#${entry.target.id}`) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    });
  },
  { rootMargin: '-15% 0px -60% 0px', threshold: 0 },
);
sections.forEach((section) => navObserver.observe(section));

const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry, index) => {
      if (!entry.isIntersecting) return;
      revealObserver.unobserve(entry.target);
      if (reduced.matches || document.hidden || !entry.target.animate) return;
      const animation = entry.target.animate(
        [
          { opacity: 0, transform: 'translateY(14px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        {
          duration: 560,
          delay: Number((entry.target as HTMLElement).dataset.revealDelay ?? (index % 3) * 40),
          easing: 'cubic-bezier(.22,1,.36,1)',
        },
      );
      revealAnimations.add(animation);
      animation.finished.catch(() => undefined).finally(() => revealAnimations.delete(animation));
    });
  },
  { threshold: 0.12 },
);
document.querySelectorAll('[data-reveal]').forEach((element) => revealObserver.observe(element));

hero?.addEventListener(
  'pointermove',
  (event) => {
    if (reduced.matches || !finePointer.matches || document.hidden) return;
    const bounds = hero.getBoundingClientRect();
    pointerX = clamp(((event.clientX - bounds.left) / bounds.width - 0.5) * 16, -8, 8);
    pointerY = clamp(((event.clientY - bounds.top) / bounds.height - 0.5) * 16, -8, 8);
    requestFrame();
  },
  { passive: true },
);
hero?.addEventListener('pointerleave', () => {
  pointerX = 0;
  pointerY = 0;
  requestFrame();
});
window.addEventListener('scroll', requestFrame, { passive: true });
window.addEventListener('resize', requestFrame);
document.addEventListener('visibilitychange', syncPreferences);
reduced.addEventListener('change', syncPreferences);
finePointer.addEventListener('change', syncPreferences);
syncPreferences();

const stickyPanels = document.querySelectorAll<HTMLElement>('[data-sticky-panel]');
function updateStickyPanels() {
  const headerHeight =
    document.querySelector<HTMLElement>('.site-header')?.getBoundingClientRect().height ?? 0;
  const edgeGap = 24;
  const availableHeight = window.innerHeight - headerHeight - edgeGap * 2;
  stickyPanels.forEach((panel) => {
    const panelHeight = panel.getBoundingClientRect().height;
    const canStick = window.innerWidth >= 1024 && panelHeight <= availableHeight;
    panel.classList.toggle('can-stick', canStick);
    panel.style.setProperty(
      '--sticky-top',
      `${Math.round(headerHeight + Math.max(edgeGap, (window.innerHeight - headerHeight - panelHeight) / 2))}px`,
    );
  });
}

const stickyResizeObserver = new ResizeObserver(updateStickyPanels);
stickyPanels.forEach((panel) => stickyResizeObserver.observe(panel));
window.addEventListener('resize', updateStickyPanels);
document.fonts.ready.then(updateStickyPanels);
updateStickyPanels();

const accordionAnimations = new WeakMap<HTMLElement, Animation>();
const accordionTargets = new WeakMap<HTMLDetailsElement, boolean>();
function setAccordionOpen(details: HTMLDetailsElement, open: boolean, animate = true) {
  const body = details.querySelector<HTMLElement>('.accordion-body');
  if (!body) {
    details.open = open;
    return;
  }

  accordionAnimations.get(body)?.cancel();
  const startHeight = details.open ? body.getBoundingClientRect().height : 0;
  const startOpacity = details.open ? Number.parseFloat(getComputedStyle(body).opacity) : 0;
  accordionTargets.set(details, open);
  if (open) details.open = true;

  if (!animate || reduced.matches) {
    details.open = open;
    body.removeAttribute('style');
    updateStickyPanels();
    return;
  }

  const endHeight = open ? body.scrollHeight : 0;
  body.style.overflow = 'clip';
  const animation = body.animate(
    [
      { height: `${startHeight}px`, opacity: startOpacity },
      { height: `${endHeight}px`, opacity: open ? 1 : 0 },
    ],
    { duration: 220, easing: 'cubic-bezier(.22,1,.36,1)' },
  );
  accordionAnimations.set(body, animation);
  animation.finished
    .then(() => {
      if (accordionAnimations.get(body) !== animation) return;
      details.open = open;
      body.removeAttribute('style');
      accordionAnimations.delete(body);
      updateStickyPanels();
    })
    .catch(() => undefined);
  updateStickyPanels();
}

document.querySelectorAll<HTMLElement>('.rules-accordion, .faq-accordion').forEach((accordion) => {
  const items = [...accordion.querySelectorAll<HTMLDetailsElement>('details')];
  items.forEach((details) => {
    const summary = details.querySelector<HTMLElement>('summary');
    if (!summary) return;
    details.removeAttribute('name');
    summary.addEventListener('click', (event) => {
      event.preventDefault();
      const shouldOpen = !(accordionTargets.get(details) ?? details.open);
      if (shouldOpen) {
        items.forEach((item) => {
          if (item !== details && (accordionTargets.get(item) ?? item.open)) {
            setAccordionOpen(item, false);
          }
        });
      }
      setAccordionOpen(details, shouldOpen);
    });
  });
});
