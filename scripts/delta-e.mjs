// CIEDE2000 between two screenshots of the same size (sRGB 8-bit), for the stage checks.
import sharp from 'sharp';
import assert from 'node:assert/strict';

const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function lab(r, g, b) {
  [r, g, b] = [lin(r), lin(g), lin(b)];
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export function deltaE2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1),
    C2 = Math.hypot(a2, b2),
    Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1,
    a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1),
    C2p = Math.hypot(a2p, b2);
  const h = (a, b) => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / rad + 360) % 360);
  const h1 = h(a1p, b1),
    h2 = h(a2p, b2);
  const dL = L2 - L1,
    dC = C2p - C1p;
  let dh = C1p * C2p === 0 ? 0 : h2 - h1;
  if (dh > 180) dh -= 360;
  else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin((dh / 2) * rad);
  const Lm = (L1 + L2) / 2,
    Cmp = (C1p + C2p) / 2;
  let hm = h1 + h2;
  if (C1p * C2p !== 0)
    hm = Math.abs(h1 - h2) > 180 ? (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2 : (h1 + h2) / 2;
  const T =
    1 -
    0.17 * Math.cos((hm - 30) * rad) +
    0.24 * Math.cos(2 * hm * rad) +
    0.32 * Math.cos((3 * hm + 6) * rad) -
    0.2 * Math.cos((4 * hm - 63) * rad);
  const SL = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2);
  const SC = 1 + 0.045 * Cmp,
    SH = 1 + 0.015 * Cmp * T;
  const RT =
    -2 *
    Math.sqrt(Cmp ** 7 / (Cmp ** 7 + 25 ** 7)) *
    Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}
export async function compare(pngA, pngB) {
  const read = async (png) => sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [a, b] = [await read(pngA), await read(pngB)];
  assert.equal(a.info.width, b.info.width);
  const { width, height } = a.info;
  const values = [];
  const inset = 3; // edge pixels differ by anti-aliasing alone
  for (let y = inset; y < height - inset; y++)
    for (let x = inset; x < width - inset; x++) {
      const i = (y * width + x) * 3;
      values.push(
        deltaE2000(
          lab(a.data[i], a.data[i + 1], a.data[i + 2]),
          lab(b.data[i], b.data[i + 1], b.data[i + 2]),
        ),
      );
    }
  values.sort((p, q) => p - q);
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  return {
    mean,
    p95: values[Math.floor(values.length * 0.95)],
    max: values.at(-1),
    pixels: values.length,
  };
}
