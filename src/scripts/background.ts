// Load the decorative React island after the static page is ready.
import { motionPreference } from './motion-preference';
import { backgroundColors } from '../lib/portal/background';
const mount = document.getElementById('ghost-background');
const colors = backgroundColors({
  base: mount?.dataset.base,
  line: mount?.dataset.line,
  glow: mount?.dataset.glow,
});
const photoHero =
  !!document.querySelector('.hero-scene.has-photo') ||
  document.body.classList.contains('editorial-surface');
async function mountBackground() {
  if (!mount) return;
  try {
    // Astro's static page has no hydrated islands to install the dev refresh preamble.
    // Keep this setup external so the site's strict script policy stays intact.
    if (import.meta.env.DEV) {
      const devWindow = window as typeof window & {
        __vite_plugin_react_preamble_installed__?: boolean;
        $RefreshReg$?: () => void;
        $RefreshSig$?: () => (type: unknown) => unknown;
      };
      if (!devWindow.__vite_plugin_react_preamble_installed__) {
        const refreshPath = '/@react-refresh';
        const { default: refresh } = await import(/* @vite-ignore */ refreshPath);
        refresh.injectIntoGlobalHook(window);
        devWindow.$RefreshReg$ = () => {};
        devWindow.$RefreshSig$ = () => (type) => type;
        devWindow.__vite_plugin_react_preamble_installed__ = true;
      }
    }
    const [{ createElement }, { createRoot }, { default: GhostFibers }] = await Promise.all([
      import('react'),
      import('react-dom/client'),
      import('../components/backgrounds/GhostFibers'),
    ]);
    const root = createRoot(mount);
    const compact = matchMedia('(max-width: 700px)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection;
    const update = () => {
      const mobile = compact.matches;
      const economy = connection?.saveData;
      const dpr = economy ? 0.5 : mobile ? 0.75 : 1;
      root.render(
        createElement(GhostFibers, {
          // Chosen in Studio → Giới thiệu → Màu nền (see Atmosphere.astro).
          lineColor: colors.line,
          glowColor: colors.glow,
          backdropColor: colors.base,
          brightness: photoHero ? 1.4 : 2,
          glowIntensity: photoHero ? 1.1 : 1.6,
          blueBoost: 1,
          speed: photoHero ? 0.14 : 0.2,
          scale: 2,
          rotation: 65,
          rotationSpeed: 0.25,
          layers: economy ? 2 : mobile ? 3 : 4,
          waveAmplitude: 0.015,
          twist: 0.1,
          lineSharpness: 16,
          vignette: 0.8,
          grain: 0.05,
          dpr,
          maxPixels: 1_600_000,
          fps: economy ? 18 : mobile ? 24 : 30,
          paused: motionPreference.matches,
        }),
      );
    };
    update();
    compact.addEventListener('change', update);
    const unsubscribe = motionPreference.subscribe(update);
    window.addEventListener(
      'pagehide',
      (event) => {
        if (event.persisted) return;
        compact.removeEventListener('change', update);
        unsubscribe();
        root.unmount();
      },
      { once: true },
    );
  } catch (error) {
    mount.dataset.renderer = 'fallback';
    if (import.meta.env.DEV) console.warn('GhostFibers could not initialize:', error);
  }
}
const schedule = () => {
  if ('requestIdleCallback' in window)
    window.requestIdleCallback(() => void mountBackground(), { timeout: 1200 });
  else void mountBackground();
};
if (document.readyState === 'complete') schedule();
else window.addEventListener('load', schedule, { once: true });
