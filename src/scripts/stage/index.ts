// The WebGL stage (IMMERSIVE-DIRECTION.md §7). This file is tiny and runs on every public page;
// three.js and the runtime load only when a page asks for the stage and the device can take it.
//
// The home page asks for the camera journey by rendering `main[data-stage-journey]`.
// `?stage=debug` mirrors every `img[data-stage-photo]` as a WebGL plane instead, to check colour
// and memory; `?stage=off` turns the stage off.
import { motionPreference } from '../motion-preference';

export type StageTier = 'off' | 'low' | 'high';
export interface StageProbe {
  tier: StageTier;
  reason: string;
}
interface StageHandle {
  dispose(): void;
}

const root = document.documentElement;

/** Decides whether this device gets the stage, and at which quality. Cheap; no three.js. */
export function probeStage(): StageProbe {
  if (motionPreference.matches) return { tier: 'off', reason: 'reduced-motion' };
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  if (connection?.saveData) return { tier: 'off', reason: 'save-data' };
  // On 2G the photographs come first; three.js and the model would only compete with them.
  if (/2g/.test(connection?.effectiveType ?? '')) return { tier: 'off', reason: 'slow-network' };
  const test = document.createElement('canvas');
  const gl = test.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return { tier: 'off', reason: 'no-webgl2' };
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const small = Math.min(screen.width, screen.height) < 768;
  const coarse = matchMedia('(pointer: coarse)').matches;
  if ((coarse && small) || memory <= 4 || navigator.hardwareConcurrency <= 4)
    return { tier: 'low', reason: 'constrained' };
  return { tier: 'high', reason: 'capable' };
}

/** What this page asks of the stage: the camera journey on the home page, photo planes on `?stage=debug`. */
function request() {
  const mode = new URLSearchParams(location.search).get('stage');
  return {
    debug: mode === 'debug' && !!document.querySelector('img[data-stage-photo]'),
    camera:
      mode !== 'debug' &&
      mode !== 'off' &&
      !!document.querySelector('[data-stage-journey]') &&
      !!document.querySelector(
        '[data-stage-hero] img[data-stage-photo], [data-stage-hero] [data-stage-standby]',
      ),
  };
}

let handle: StageHandle | undefined;
let mounting = false;

async function start() {
  const wanted = request();
  if (handle || mounting || (!wanted.debug && !wanted.camera)) return;
  const probe = probeStage();
  root.dataset.stage = probe.tier;
  root.dataset.stageReason = probe.reason;
  if (probe.tier === 'off') return;
  mounting = true;
  try {
    const { mountStage } = await import('./runtime');
    handle = mountStage({ tier: probe.tier, ...wanted, onLost: stop });
  } finally {
    mounting = false;
  }
}

function stop() {
  handle?.dispose();
  handle = undefined;
}

// After the page has loaded and gone quiet, so the stage never competes with first paint.
function whenIdle() {
  const run = () => void start();
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 2000 });
  else setTimeout(run, 200);
}
if (document.readyState === 'complete') whenIdle();
else addEventListener('load', whenIdle, { once: true });

addEventListener('pagehide', stop);
addEventListener('pageshow', (event) => {
  if (event.persisted) whenIdle();
});
motionPreference.subscribe(() => {
  if (motionPreference.matches) {
    stop();
    root.dataset.stage = 'off';
    root.dataset.stageReason = 'reduced-motion';
  } else whenIdle();
});

// Soft snap stays out of a keyboard user's way: while focus is visibly inside the journey, the
// page scrolls exactly where focus moves (exhibition.css reads data-snap-off). Focus events, not
// a `:has(:focus-visible)` rule, so the page's style is never re-matched on each frame.
addEventListener('focusin', (event) => {
  const target = event.target;
  const keyboard =
    target instanceof Element &&
    !!target.closest('main[data-stage-journey]') &&
    target.matches(':focus-visible');
  if (keyboard) root.dataset.snapOff = '';
  else delete root.dataset.snapOff;
});
addEventListener('focusout', (event) => {
  if (!event.relatedTarget) delete root.dataset.snapOff;
});
