// The journey's master timeline (ANATOMY-OF-A-FRAME.md §5). Native scroll is the clock: each
// chapter's progress is a pure function of where its section is, so forward and reverse
// scrolling, jumps, resizes and rapid flicks all land on the same state. Everything here is
// pure, so the choreography can be unit-tested without a browser.

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * A sticky chapter's progress: 0 when its top reaches the viewport top, 1 when its sticky frame
 * lets go (its bottom reaches the viewport bottom).
 */
export function chapterProgress(rect: { top: number; height: number }, viewportHeight: number) {
  return clamp(-rect.top / Math.max(1, rect.height - viewportHeight));
}

/** Each chapter's three phases, as fractions of its progress. */
export interface Phases {
  /** The transition into the chapter ends here. */
  arrive: number;
  /** The departure starts here. */
  depart: number;
}
export type Phase = 'before' | 'arrival' | 'hold' | 'departure' | 'after';
export function phaseOf(t: number, { arrive, depart }: Phases): Phase {
  if (t <= 0) return 'before';
  if (t >= 1) return 'after';
  return t < arrive ? 'arrival' : t <= depart ? 'hold' : 'departure';
}

/** Chapter 02, "Beyond the glass": where the camera enters the lens and where each line holds. */
export const GLASS = {
  /** The camera comes to rest with the front element filling the frame. */
  approach: 0.22,
  /** Dolly zoom through the front element ends here. */
  pass: 0.3,
  /** One hold per line, between two lens elements. */
  holds: [
    [0.36, 0.46],
    [0.56, 0.66],
    [0.76, 0.86],
  ] as const,
  /** How long a line takes to come into focus or leave (chapter progress). */
  ramp: 0.07,
  /** At rest before the iris. */
  end: 1,
};

/**
 * One line of spatial typography: `focus` 1 while its hold lasts (readable), falling to 0 over
 * `ramp` either side; `depth` < 1 while it is still ahead of the camera, > 1 as it passes.
 */
export function lineState(s: number, [from, to]: readonly [number, number], ramp = GLASS.ramp) {
  const coming = smooth(from - ramp, from, s);
  const going = smooth(to, to + ramp, s);
  const focus = coming * (1 - going);
  const depth = 0.86 + 0.14 * coming + 0.3 * going;
  return { focus, depth, passed: going >= 1 };
}

/**
 * Chapter 03, "The optical universe": the lens groups slide apart along the axis, the camera
 * swings round each one in turn (one offer per hold), and the groups close up again.
 */
export const OPTICS = {
  explode: [0.04, 0.16] as const,
  holds: [
    [0.2, 0.28],
    [0.38, 0.46],
    [0.56, 0.64],
    [0.74, 0.82],
  ] as const,
  assemble: [0.86, 0.96] as const,
  ramp: 0.06,
};
/** How far apart the groups are: 0 assembled, 1 fully exploded. */
export const explodeAt = (o: number) =>
  smooth(OPTICS.explode[0], OPTICS.explode[1], o) *
  (1 - smooth(OPTICS.assemble[0], OPTICS.assemble[1], o));

/**
 * Chapter 05, "Where light becomes memory": photons land on the sensor, each photosite records
 * one colour of a Bayer mosaic, the mosaic is pieced together into the photograph, which then
 * grows past its frame. `resolve` runs 0 → 1 across `SENSOR.resolve`; at 1 the photo is exact.
 */
export const SENSOR = {
  resolve: [0.04, 0.6] as const,
  /** Where the explanatory steps hand over (as `resolve`): photons → mosaic → photograph. */
  steps: [0.36, 0.72] as const,
  expand: [0.8, 1] as const,
  /** Photosite size when the chapter opens (CSS px); it shrinks to one device pixel. */
  cell: 18,
};
export function sensorAt(p: number) {
  const [from, to] = SENSOR.resolve;
  const resolve = clamp((p - from) / (to - from));
  const step = resolve < SENSOR.steps[0] ? 0 : resolve < SENSOR.steps[1] ? 1 : 2;
  const expand = smooth(SENSOR.expand[0], SENSOR.expand[1], p);
  return { resolve, step, expand };
}
/** Photosite size (CSS px) at `resolve`: magnified sensor → one device pixel. */
export const cellAt = (resolve: number, pixelRatio: number, start = SENSOR.cell) =>
  Math.max(1 / pixelRatio, start * 0.02 ** smooth(0.3, 0.82, resolve));

/**
 * Chapters 06–07, "A thousand worlds" → "The last frame": the roll arrives by pulling back from
 * the photo that filled the screen, holds for browsing, lets its words go, and is handed to the
 * camera's rear screen (which exactly covers the viewport at that moment). The camera then pulls
 * back out of its own screen and turns to the hero's pose, mirrored.
 */
export const ROLL = {
  arrive: [0, 0.15] as const,
  hold: [0.15, 0.5] as const,
  fade: [0.5, 0.55] as const,
  /** From here the roll is drawn into the rear screen's texture, ready before the handoff. */
  capture: 0.42,
  pull: [0.55, 1] as const,
  orbit: [0.72, 1] as const,
  /** Where the frame centre moves from the viewport to the closing chapter's camera box. */
  settle: [0.65, 1] as const,
};
export function rollAt(r: number) {
  return {
    /** 1: the arriving photo covers the frame; 0: the roll at rest. */
    arrive: 1 - smooth(ROLL.arrive[0], ROLL.arrive[1], r),
    fade: smooth(ROLL.fade[0], ROLL.fade[1], r),
    capture: r >= ROLL.capture,
    handoff: r >= ROLL.pull[0],
    /** 0 at the handoff (screen fills the view) → 1 at rest beside the closing words. */
    pull: clamp((r - ROLL.pull[0]) / (ROLL.pull[1] - ROLL.pull[0])),
    orbit: smooth(ROLL.orbit[0], ROLL.orbit[1], r),
    settle: smooth(ROLL.settle[0], ROLL.settle[1], r),
  };
}
/**
 * The part of the roll's frame the rear screen shows: the screen's aspect, centred, covering the
 * frame, so at the handoff the screen fills the view exactly where the roll was.
 */
export function screenRegion(width: number, height: number, aspect: number) {
  const w = Math.max(width, height * aspect);
  const h = w / aspect;
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

/**
 * Ch 07, "The darkroom" (STORY-PLAN.md phase 4): the after photo develops in the tray under the
 * safelight (darkest tones first), is stopped and fixed, then lifted into daylight. At p = 1 it is
 * exactly the photograph (develop 1, safelight 0).
 */
export const DARKROOM = {
  develop: [0.08, 0.62] as const,
  /** The three baths: developer, stop, fixer. */
  steps: [0.42, 0.7] as const,
  lift: [0.72, 0.92] as const,
};
export function darkroomAt(p: number) {
  const step = p < DARKROOM.steps[0] ? 0 : p < DARKROOM.steps[1] ? 1 : 2;
  return {
    develop: smooth(DARKROOM.develop[0], DARKROOM.develop[1], p),
    safelight: 1 - smooth(DARKROOM.lift[0], DARKROOM.lift[1], p),
    step,
  };
}
