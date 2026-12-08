// Delivery check for the commissioned camera model (CAMERA-MODEL-BRIEF.md, IMMERSIVE-DIRECTION.md
// §8 "Acceptance check on delivery"). Reads the GLB directly; no dependencies.
//
//   node scripts/check-camera-model.mjs public/stage/camera-desktop.glb public/stage/camera-mobile.glb
//
// A file whose name contains "mobile" is held to the mobile budgets. Exit code 1 on any failure.
// Some checks need eyes, not code (Sony marks gone with brand_marks hidden, including in normal
// maps); the script lists them at the end.
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

// Keep in step with REQUIRED_NODES in src/scripts/stage/camera-model.ts (a unit test compares).
export const REQUIRED_NODES = [
  'camera_root',
  'body',
  'mount',
  'lens_barrel',
  'focus_ring',
  'front_element',
  'iris_anchor',
  'screen_hinge',
  'screen_swivel',
  'rear_screen',
  'brand_marks',
];
export const BUDGETS = {
  desktop: { bytes: 1.2 * 1024 * 1024, triangles: 40_000, texture: 2048 },
  mobile: { bytes: 450 * 1024, triangles: 15_000, texture: 1024 },
};
/** α7C II body, mm (width × height × depth without lens). */
const BODY_MM = [124.0, 71.1, 63.4];
const ALLOWED_EXTENSIONS = new Set([
  'EXT_meshopt_compression',
  'KHR_mesh_quantization',
  'KHR_texture_basisu',
  'KHR_materials_clearcoat',
  'KHR_texture_transform',
]);
const REQUIRED_EXTENSIONS = ['EXT_meshopt_compression', 'KHR_texture_basisu'];

function parseGlb(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('not a binary glTF (.glb)');
  if (view.getUint32(4, true) !== 2) throw new Error('glTF version is not 2');
  let offset = 12;
  let json;
  let bin;
  while (offset < bytes.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const chunk = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk));
    else if (type === 0x004e4942) bin = chunk;
    offset += 8 + length;
  }
  if (!json) throw new Error('GLB has no JSON chunk');
  return { json, bin };
}

// Column-major 4×4 matrices, as glTF stores them.
const identity = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return out;
}
function localMatrix(node) {
  if (node.matrix) return node.matrix;
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx,
    2 * (x * y + z * w) * sx,
    2 * (x * z - y * w) * sx,
    0,
    2 * (x * y - z * w) * sy,
    (1 - 2 * (x * x + z * z)) * sy,
    2 * (y * z + x * w) * sy,
    0,
    2 * (x * z + y * w) * sz,
    2 * (y * z - x * w) * sz,
    (1 - 2 * (x * x + y * y)) * sz,
    0,
    tx,
    ty,
    tz,
    1,
  ];
}
const transform = (m, [x, y, z]) => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
];

function ktx2Size(bytes) {
  // KTX2 header: 12-byte identifier, vkFormat, typeSize, pixelWidth, pixelHeight (uint32 LE).
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return [view.getUint32(20, true), view.getUint32(24, true)];
}

/** Checks one GLB. Returns { errors, notes, stats }; never throws for a model problem. */
export function checkModel(bytes, kind = 'desktop') {
  const errors = [];
  const notes = [];
  const budget = BUDGETS[kind];
  let gltf;
  try {
    gltf = parseGlb(bytes);
  } catch (error) {
    return { errors: [error.message], notes, stats: {} };
  }
  const { json, bin } = gltf;
  const nodes = json.nodes ?? [];
  const byName = new Map();
  nodes.forEach((node, i) => node.name && !byName.has(node.name) && byName.set(node.name, i));

  if (bytes.byteLength > budget.bytes)
    errors.push(
      `file is ${(bytes.byteLength / 1024).toFixed(0)} KB; ${kind} budget is ${(budget.bytes / 1024).toFixed(0)} KB`,
    );

  const missing = REQUIRED_NODES.filter((name) => !byName.has(name));
  if (missing.length) errors.push(`missing nodes: ${missing.join(', ')}`);

  const used = json.extensionsUsed ?? [];
  const unexpected = used.filter((e) => !ALLOWED_EXTENSIONS.has(e));
  if (unexpected.length) errors.push(`extensions outside the brief: ${unexpected.join(', ')}`);
  const absent = REQUIRED_EXTENSIONS.filter((e) => !used.includes(e));
  if (absent.length) errors.push(`not compressed as the brief asks: ${absent.join(', ')} missing`);

  // World matrices and parents.
  const parent = new Map();
  nodes.forEach((node, i) => (node.children ?? []).forEach((c) => parent.set(c, i)));
  const world = new Map();
  const worldOf = (i) => {
    if (!world.has(i))
      world.set(
        i,
        parent.has(i)
          ? multiply(worldOf(parent.get(i)), localMatrix(nodes[i]))
          : localMatrix(nodes[i]),
      );
    return world.get(i);
  };
  const inside = (i, ancestor) => {
    for (let n = i; n !== undefined; n = parent.get(n)) if (n === ancestor) return true;
    return false;
  };

  // Triangles (per instance) and the body's bounds.
  let triangles = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const bodyIndex = byName.get('body');
  nodes.forEach((node, i) => {
    if (node.mesh === undefined) return;
    for (const primitive of json.meshes[node.mesh].primitives) {
      const mode = primitive.mode ?? 4;
      const position = json.accessors[primitive.attributes.POSITION];
      const count =
        primitive.indices !== undefined ? json.accessors[primitive.indices].count : position.count;
      if (mode === 4) triangles += Math.floor(count / 3);
      else if (mode === 5 || mode === 6) triangles += Math.max(0, count - 2);
      if (bodyIndex !== undefined && inside(i, bodyIndex) && position.min && position.max) {
        const m = worldOf(i);
        for (const cx of [position.min[0], position.max[0]])
          for (const cy of [position.min[1], position.max[1]])
            for (const cz of [position.min[2], position.max[2]]) {
              const p = transform(m, [cx, cy, cz]);
              for (let a = 0; a < 3; a++) {
                min[a] = Math.min(min[a], p[a]);
                max[a] = Math.max(max[a], p[a]);
              }
            }
      }
    }
  });
  if (triangles > budget.triangles)
    errors.push(`${triangles} triangles; ${kind} budget is ${budget.triangles}`);

  let bodyMm;
  if (Number.isFinite(min[0])) {
    bodyMm = [0, 1, 2].map((a) => (max[a] - min[a]) * 1000);
    // Sony's figures leave out protrusions (eyecup, dials, strap lugs), so the bounds may run a
    // little over; anything under, or far over, means wrong units or proportions.
    bodyMm.forEach((value, a) => {
      const ratio = value / BODY_MM[a];
      if (ratio < 0.99 || ratio > 1.06)
        errors.push(
          `body ${'WHD'[a]} is ${value.toFixed(1)} mm; the α7C II is ${BODY_MM[a]} mm (−1 % to +6 % for protrusions). Units must be metres.`,
        );
      else if (ratio > 1.01)
        notes.push(
          `body ${'WHD'[a]} is ${value.toFixed(1)} mm vs ${BODY_MM[a]} mm: check it is only protrusions`,
        );
    });
  } else if (bodyIndex !== undefined) errors.push('body has no measurable geometry');

  // iris_anchor is an empty at the aperture plane; the lens points along +Z.
  const iris = byName.get('iris_anchor');
  if (iris !== undefined) {
    if (nodes[iris].mesh !== undefined || nodes[iris].children?.length)
      errors.push('iris_anchor must be an empty (no mesh, no children)');
    const [x, y, z] = transform(worldOf(iris), [0, 0, 0]);
    if (Math.hypot(x, y) > 0.0015) errors.push('iris_anchor is off the optical axis (x, y ≠ 0)');
    if (z <= 0) errors.push('iris_anchor is behind the mount: the lens must point along +Z');
  }

  // The photo goes on `screen_display`, under rear_screen.
  const screen = byName.get('rear_screen');
  const materials = json.materials ?? [];
  const displayIndex = materials.findIndex((m) => m.name === 'screen_display');
  if (displayIndex < 0) errors.push('no material named screen_display');
  else if (screen !== undefined) {
    const onScreen = nodes.some(
      (node, i) =>
        node.mesh !== undefined &&
        inside(i, screen) &&
        json.meshes[node.mesh].primitives.some((p) => p.material === displayIndex),
    );
    if (!onScreen) errors.push('screen_display is not used under rear_screen');
  }

  // Texture sizes (KTX2 header) against the tier's limit.
  let largest = 0;
  for (const image of json.images ?? []) {
    if (image.bufferView === undefined || !bin) continue;
    const view = json.bufferViews[image.bufferView];
    const data = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    if (image.mimeType === 'image/ktx2') {
      const [w, h] = ktx2Size(data);
      largest = Math.max(largest, w, h);
      if (Math.max(w, h) > budget.texture)
        errors.push(
          `texture "${image.name ?? '?'}" is ${w}×${h}; ${kind} limit is ${budget.texture}`,
        );
    } else notes.push(`image "${image.name ?? '?'}" is ${image.mimeType}, not KTX2`);
  }

  return {
    errors,
    notes,
    stats: {
      bytes: bytes.byteLength,
      triangles,
      bodyMm,
      largestTexture: largest,
      extensions: used,
    },
  };
}

const MANUAL = [
  'With brand_marks hidden, no Sony marking remains anywhere (base colour, normal and roughness maps).',
  'The marks that are shown match the owner’s camera.',
  'screen_hinge and screen_swivel turn on the real axes (open the turntable render).',
  'The lens interior is hollow and matte black down to iris_anchor.',
];

async function main(files) {
  if (!files.length) {
    console.error(
      'usage: node scripts/check-camera-model.mjs <camera-desktop.glb> [camera-mobile.glb]',
    );
    process.exitCode = 2;
    return;
  }
  let failed = false;
  for (const file of files) {
    const kind = /mobile/i.test(basename(file)) ? 'mobile' : 'desktop';
    const { errors, notes, stats } = checkModel(await readFile(file), kind);
    console.log(`\n${file} (${kind})`);
    if (stats.bytes)
      console.log(
        `  ${(stats.bytes / 1024).toFixed(0)} KB, ${stats.triangles} triangles, body ${stats.bodyMm?.map((v) => v.toFixed(1)).join(' × ') ?? '?'} mm, largest texture ${stats.largestTexture || '—'} px`,
      );
    for (const note of notes) console.log(`  note: ${note}`);
    for (const error of errors) console.log(`  ✗ ${error}`);
    if (!errors.length) console.log('  ✓ passes the automated checks');
    failed ||= errors.length > 0;
  }
  console.log('\nCheck by eye before accepting:\n' + MANUAL.map((m) => `  - ${m}`).join('\n'));
  if (failed) process.exitCode = 1;
  else
    console.log(
      '\nThen set CAMERA_MODEL in src/scripts/stage/model-manifest.ts to the files under /stage/.',
    );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  await main(process.argv.slice(2));
