// The iris loading screen as pure functions (time → pose, pose → geometry), testable without a
// browser. Geometry is in viewBox units around the centre (viewBox -1000 -1000 2000 2000).
export const INTRO = {
  /** The counter never reaches 36 faster than this, so the screen does not just flicker. */
  MIN_MS: 1100,
  /** Past this the screen opens whether or not the photos have arrived. */
  MAX_MS: 2600,
  BLADES: 9,
  /** Radius of the ring the blades pivot on. */
  RING: 300,
  /** Blade swing (degrees) while waiting: a pinhole, so the blades read as a pinwheel. */
  REST_DEG: 3,
  /** Blade swing (degrees) when the aperture is fully open. */
  OPEN_DEG: 40,
  /** How far the view rushes into the opening. */
  RUSH_SCALE: 12,
  BLADES_MS: 650,
  RUSH_DELAY_MS: 380,
  RUSH_MS: 720,
  FADE_DELAY_MS: 860,
  FADE_MS: 240,
} as const;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const easeIn = (x: number) => x * x * x;

/** Pose of the iris `t` ms after it starts opening. */
export function introFrame(t: number) {
  const open = easeInOut(clamp(t / INTRO.BLADES_MS));
  const blade = INTRO.REST_DEG + (INTRO.OPEN_DEG - INTRO.REST_DEG) * open;
  const scale =
    1 + (INTRO.RUSH_SCALE - 1) * easeIn(clamp((t - INTRO.RUSH_DELAY_MS) / INTRO.RUSH_MS));
  const opacity = 1 - clamp((t - INTRO.FADE_DELAY_MS) / INTRO.FADE_MS);
  return { blade, scale, opacity, done: t >= INTRO.FADE_DELAY_MS + INTRO.FADE_MS };
}

type Point = readonly [number, number];
const round = (v: number) => Math.round(v * 10) / 10;

/** The lens body around the ring: a square far past any screen with the ring cut out. */
export function irisBody(ring: number = INTRO.RING) {
  return `M-4000 -4000H4000V4000H-4000Z M${ring} 0A${ring} ${ring} 0 1 0 ${-ring} 0A${ring} ${ring} 0 1 0 ${ring} 0Z`;
}

/**
 * The aperture for a blade swing of `deg` degrees. Each blade's leading edge is a line through
 * its pivot on the ring, swung `deg` away from the centre; the hole is the polygon those lines
 * enclose, and each visible blade edge (a "spoke") runs from its hole corner out to the ring.
 */
export function irisGeometry(deg: number, blades: number = INTRO.BLADES, ring: number = INTRO.RING) {
  const swing = (-deg * Math.PI) / 180;
  const lines = Array.from({ length: blades }, (_, k) => {
    const phi = (k * 2 * Math.PI) / blades;
    // Pivot = rot(phi)·(0, -ring); direction = rot(phi + swing)·(0, 1).
    const pivot: Point = [ring * Math.sin(phi), -ring * Math.cos(phi)];
    const dir: Point = [-Math.sin(phi + swing), Math.cos(phi + swing)];
    return { pivot, dir };
  });
  // Distance along line a where it meets line b.
  const meet = (a: (typeof lines)[number], b: (typeof lines)[number]) => {
    const denom = a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0];
    const dx = b.pivot[0] - a.pivot[0];
    const dy = b.pivot[1] - a.pivot[1];
    return Math.abs(denom) < 1e-9 ? ring : (dx * b.dir[1] - dy * b.dir[0]) / denom;
  };
  const at = (line: (typeof lines)[number], t: number): Point => [
    line.pivot[0] + line.dir[0] * t,
    line.pivot[1] + line.dir[1] * t,
  ];
  const corners: Point[] = [];
  const spokes: [number, number, number, number][] = [];
  lines.forEach((line, k) => {
    const next = lines[(k + 1) % blades]!;
    const prev = lines[(k + blades - 1) % blades]!;
    corners.push(at(line, meet(line, next)));
    const start = Math.max(meet(line, next), meet(line, prev));
    // Far crossing of the ring: |pivot + t·dir| = ring, other than t = 0.
    const end = -2 * (line.pivot[0] * line.dir[0] + line.pivot[1] * line.dir[1]);
    const a = at(line, start);
    const b = at(line, Math.max(start, end));
    spokes.push([round(a[0]), round(a[1]), round(b[0]), round(b[1])]);
  });
  const hole = corners.map(([x, y], i) => `${i ? 'L' : 'M'}${round(x)} ${round(y)}`).join(' ');
  // The blades are the disc inside the ring with the hole cut out (evenodd).
  const disc = `M${ring} 0A${ring} ${ring} 0 1 0 ${-ring} 0A${ring} ${ring} 0 1 0 ${ring} 0Z`;
  return { blades: `${disc} ${hole}Z`, spokes };
}
