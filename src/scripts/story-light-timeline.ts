// Light through the day (STORY-PLAN.md step 2): each chapter of the home story is lit by one
// light of the shoot day. While a chapter passes the middle of the view its light holds; over
// the chapter's last stretch it eases into the next chapter's light, so the colour never jumps.
// Pure and layout-free, so it can be tested and run every frame.

export type Rgb = readonly [number, number, number];

/** sRGB 0–255. Must match the --mel-light-* primitives in src/styles/system/tokens.css. */
export const LIGHTS = {
  night: [0xc4, 0xb5, 0xfd],
  dawn: [0x8f, 0xa9, 0xd8],
  tungsten: [0xe3, 0xa8, 0x57],
  safelight: [0xc8, 0x46, 0x3a],
  daylight: [0xf2, 0xee, 0xe6],
} as const satisfies Record<string, Rgb>;
export type LightName = keyof typeof LIGHTS;
export const isLight = (v: string | undefined): v is LightName => !!v && v in LIGHTS;

/** Share of a chapter (its last part) spent easing into the next chapter's light. */
export const BLEND = 0.35;
/** The ease moves in this many steps: invisible, and each step restyles only on a change. */
export const STEPS = 32;

export interface LightBox {
  top: number;
  height: number;
  light: LightName;
}

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

// Mixed in linear light, so a warm-to-cool ease does not dip through a muddy middle.
const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const toSrgb = (v: number) =>
  Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));

export function mixLight(a: Rgb, b: Rgb, t: number): Rgb {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return [0, 1, 2].map((i) =>
    toSrgb(toLinear(a[i]!) + (toLinear(b[i]!) - toLinear(a[i]!)) * t),
  ) as unknown as Rgb;
}

/**
 * The light at the middle of the view. `boxes` are the story's chapters in page order, with
 * `top` relative to the viewport. Before the first chapter the first light holds; between
 * chapters (a gap) the light of the chapter above holds; after the last, the last light holds.
 */
export function storyLightAt(boxes: LightBox[], viewportHeight: number): Rgb {
  const first = boxes[0];
  if (!first) return LIGHTS.night;
  const middle = viewportHeight / 2;
  let current = -1;
  for (const [i, box] of boxes.entries()) if (box.top <= middle) current = i;
  if (current < 0) return LIGHTS[first.light];
  const box = boxes[current]!;
  const here = LIGHTS[box.light];
  const next = boxes[current + 1];
  if (!next || next.light === box.light) return here;
  const p = (middle - box.top) / Math.max(1, box.height);
  const t = Math.round(smooth((p - (1 - BLEND)) / BLEND) * STEPS) / STEPS;
  return mixLight(here, LIGHTS[next.light], t);
}
