// Pointer depth on the home hero: the viewfinder, the photograph and the words sit at different
// depths and drift by different amounts as the pointer moves, like layered key art. The script
// only writes --depth-x/--depth-y (−1…1, eased) on the hero; exhibition.css turns them into
// offsets per layer. Fine pointers only, never with reduced motion, idle while off screen.
import { motionPreference } from './motion-preference';
import { depthStep } from './hero-depth-ease';

const hero = document.querySelector<HTMLElement>('[data-hero-depth]');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

if (hero) {
  const target = { x: 0, y: 0 };
  const current = { x: 0, y: 0 };
  let frame = 0;
  let last = 0;
  let visible = true;

  const write = () => {
    hero.style.setProperty('--depth-x', current.x.toFixed(4));
    hero.style.setProperty('--depth-y', current.y.toFixed(4));
  };
  const tick = (now: number) => {
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    const moving = depthStep(current, target, dt);
    write();
    frame = moving ? requestAnimationFrame(tick) : 0;
    if (!frame) last = 0;
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const enabled = () => finePointer.matches && !motionPreference.matches && visible;

  addEventListener(
    'pointermove',
    (event) => {
      if (!enabled() || event.pointerType !== 'mouse') return;
      // Relative to the viewport centre, so the layers answer anywhere on the first screen.
      target.x = Math.max(-1, Math.min(1, (event.clientX / innerWidth) * 2 - 1));
      target.y = Math.max(-1, Math.min(1, (event.clientY / innerHeight) * 2 - 1));
      wake();
    },
    { passive: true },
  );
  const settle = () => {
    target.x = target.y = 0;
    wake();
  };
  document.documentElement.addEventListener('pointerleave', settle);
  motionPreference.subscribe(settle);
  new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting;
    if (!visible) settle();
  }).observe(hero);
}
