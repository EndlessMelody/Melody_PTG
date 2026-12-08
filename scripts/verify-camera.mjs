// Phase 2 (IMMERSIVE-DIRECTION.md): hero camera, shots 0–1, with the stand-in model.
// Local dev only. Puts a test photo in the draft hero, opens /admin/preview/?stage=camera and
// checks the pre-roll, the scroll turn, frame times, CTAs, phone tier, fallbacks and cleanup.
// Screenshots go to artifacts/camera/. The draft is restored afterwards.
import { chromium, devices } from '@playwright/test';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
const origin = new URL(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4380').origin;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname));
assert.equal((await fetch(origin)).headers.get('x-melody-development'), 'local');
assert.ok(process.env.MELODY_ADMIN_EMAIL && process.env.MELODY_DEV_PASSWORD);
const folder = 'artifacts/camera';
await mkdir(folder, { recursive: true });

async function testPhoto() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="2000">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2a4a"/><stop offset="0.55" stop-color="#d98a5f"/><stop offset="1" stop-color="#f3d9b1"/></linearGradient></defs>
    <rect width="1600" height="2000" fill="url(#g)"/><circle cx="520" cy="1250" r="330" fill="#c2185b"/><circle cx="1120" cy="1500" r="260" fill="#00897b"/>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
}

// Headless Chromium falls back to SwiftShader (CPU) unless told to use the GPU; frame times are
// only meaningful on the GPU. Override with STAGE_GPU_ARGS on non-Windows machines.
const gpuArgs =
  process.env.STAGE_GPU_ARGS?.split(' ') ??
  (process.platform === 'win32'
    ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--enable-gpu', '--ignore-gpu-blocklist']);
// Soft snap (STORY-PLAN.md, phase 5) settles programmatic scrolls on chapter holds; these checks
// place the page exactly, so every context starts with it off (the snap check turns it back on
// by removing #verify-no-snap).
const noSnap = (b) => {
  const open = b.newContext.bind(b);
  b.newContext = async (options) => {
    const context = await open(options);
    await context.addInitScript(() =>
      addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.id = 'verify-no-snap';
        style.textContent = 'html { scroll-snap-type: none !important; }';
        document.head.append(style);
      }),
    );
    return context;
  };
  return b;
};
const browser = noSnap(await chromium.launch({ args: gpuArgs }));
const admin = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const checks = [];
const ok = (label) => checks.push(label);
async function request(path, data, status = 200) {
  const response =
    data === undefined
      ? await admin.request.get(origin + path)
      : await admin.request.post(origin + path, { headers: { Origin: origin }, data });
  assert.equal(response.status(), status, `${path}: ${await response.text()}`);
  return response.json();
}
const frameStats = (frames) => {
  const sorted = [...frames].sort((a, b) => a - b);
  const p90 = sorted[Math.floor(sorted.length * 0.9)] ?? 0;
  return { count: frames.length, p90, fps90: p90 ? 1000 / p90 : 0 };
};
const testModel = 'public/stage/__verify-camera.glb';
// CAMERA_ONLY=viewports|model|ladder|fallbacks runs one part (debugging).
const only = process.env.CAMERA_ONLY;
const part = (name) => !only || only === name;
let original;
let failure;
try {
  // Reuse a saved local session when it is still valid: logins are rate limited.
  const saved = '.melody-local/verify-admin-state.json';
  try {
    await admin.addCookies(JSON.parse(await readFile(saved, 'utf8')).cookies);
  } catch {}
  if ((await admin.request.get(origin + '/api/admin/data')).status() !== 200) {
    await request('/api/admin/login', {
      email: process.env.MELODY_ADMIN_EMAIL,
      password: process.env.MELODY_DEV_PASSWORD,
    });
    await admin.storageState({ path: saved });
  }
  const upload = await admin.request.post(origin + '/api/admin/upload', {
    headers: { Origin: origin },
    multipart: { file: { name: 'camera.jpg', mimeType: 'image/jpeg', buffer: await testPhoto() } },
  });
  assert.equal(upload.status(), 200, await upload.text());
  const { url } = await upload.json();
  const data = await request('/api/admin/data');
  original = data.draft;
  await request('/api/admin/command', {
    action: 'content_save',
    data: {
      content: { ...structuredClone(data.draft), heroImage: url, heroProjectIds: [] },
      expected_version: data.draft_revision,
    },
  });
  const cookies = await admin.cookies();

  for (const [label, options] of [
    ['desktop', { viewport: { width: 1440, height: 900 } }],
    ['laptop', { viewport: { width: 1366, height: 768 } }],
    ['phone', { ...devices['Pixel 7'] }],
  ]) {
    if (!part('viewports')) break;
    const context = await browser.newContext(options);
    await context.addCookies(cookies);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(origin + '/admin/preview/?stage=camera', { waitUntil: 'load' });

    // CTAs work before (and while) the 3D loads: the canvas never takes input.
    const cta = page.locator('.ex-hero__actions a').first();
    await cta.waitFor();
    const box = await cta.boundingBox();
    const hit = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest('a')?.textContent?.trim(),
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    );
    assert.equal(hit, (await cta.textContent()).trim());

    await page.waitForFunction(() => window.__melodyStage?.hero, null, { timeout: 20000 });
    const tier = await page.evaluate(() => document.documentElement.dataset.stage);
    const gpu = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
    });
    if (label === 'desktop') ok(`GPU: ${gpu}`);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${folder}/${label}-0-preroll.png` });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${folder}/${label}-1-lit.png` });

    // Scroll through the hero in steps; the camera turns toward the visitor.
    const height = await page.evaluate(
      () => document.querySelector('[data-stage-hero]').closest('section').offsetHeight,
    );
    const progress = [];
    for (const [i, f] of [0.25, 0.5, 0.75].entries()) {
      await page.evaluate((y) => scrollTo(0, y), Math.round(height * 0.8 * f));
      await page.waitForTimeout(500);
      progress.push(await page.evaluate(() => window.__melodyStage.hero.progress.toFixed(2)));
      await page.screenshot({ path: `${folder}/${label}-${i + 2}-turn.png` });
    }
    assert.ok(Number(progress.at(-1)) > Number(progress[0]), 'turn follows scroll');

    // Frame times while scrolling smoothly and moving the pointer.
    await page.evaluate(() => {
      scrollTo(0, 0);
      window.__melodyStage.hero.frames.length = 0;
    });
    // Scroll one step per animation frame for a second (as a smooth wheel or flick would),
    // with pointer moves on desktop.
    const scrolling = page.evaluate(
      () =>
        new Promise((done) => {
          let n = 0;
          const step = () => (scrollBy(0, 6), ++n < 60 ? requestAnimationFrame(step) : done());
          requestAnimationFrame(step);
        }),
    );
    if (label !== 'phone')
      for (let i = 0; i < 20; i++) await page.mouse.move(400 + i * 20, 300 + i * 8);
    await scrolling;
    await page.waitForTimeout(300);
    const stats = frameStats(await page.evaluate(() => window.__melodyStage.hero.frames));
    // On a capable GPU the quality ladder never steps down.
    const quality = await page.evaluate(() => window.__melodyStage.quality);
    assert.equal(quality.level, 0, `ladder stepped down on the GPU: ${JSON.stringify(quality)}`);
    assert.deepEqual(errors, []);
    ok(
      `${label} (${tier} tier): turn progress ${progress.join(' → ')}, ${stats.count} frames, p90 ${stats.p90.toFixed(1)} ms (${stats.fps90.toFixed(0)} fps), full quality, CTA clickable, no errors`,
    );

    if (label === 'desktop') {
      const before = await page.evaluate(() => window.__melodyStage.memory());
      if (process.env.STAGE_DIAG) console.log('before dispose', before);
      await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
      if (process.env.STAGE_DIAG)
        console.log(
          await page.evaluate(() => {
            dispatchEvent(new PageTransitionEvent('pagehide'));
            return window.__melodyStage.disposeSteps;
          }),
        );
      const after = await page.evaluate(() => ({
        disposed: window.__melodyStage.disposed,
        canvases: document.querySelectorAll('canvas').length,
        photoVisible: getComputedStyle(document.querySelector('[data-stage-hero] img')).opacity,
      }));
      assert.deepEqual(after, {
        disposed: { geometries: 0, textures: 0 },
        canvases: 0,
        photoVisible: '1',
      });
      ok(
        `pagehide: ${before.geometries} geometries, ${before.textures} textures → 0 / 0; hero photo back`,
      );
    }
    await context.close();
  }

  // The delivered-model path: the stand-in exported as the artist would deliver it (GLB, metres,
  // the brief's node names), loaded through camera-model.ts with the dev-only ?stageModel=.
  if (part('model')) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addCookies(cookies);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
    await page.goto(origin + '/admin/preview/', { waitUntil: 'load' });
    // The CSP lets stage pages compile WebAssembly and start blob: workers (model decoders).
    const policy = await page.evaluate(async () => {
      const wasm = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);
      const compiled = await WebAssembly.compile(wasm).then(
        () => true,
        () => false,
      );
      const url = URL.createObjectURL(new Blob(['postMessage(1)'], { type: 'text/javascript' }));
      const worker = await new Promise((done) => {
        try {
          const w = new Worker(url);
          w.onmessage = () => (w.terminate(), done(true));
          w.onerror = () => done(false);
        } catch {
          done(false);
        }
      });
      return { compiled, worker };
    });
    assert.deepEqual(policy, { compiled: true, worker: true });
    const glb = await page.evaluate(async () => {
      const { buildStandIn } = await import('/src/scripts/stage/camera-standin.ts');
      const { GLTFExporter } = await import('/@id/three/examples/jsm/exporters/GLTFExporter.js');
      const model = buildStandIn('high');
      model.nodes.camera_root.scale.setScalar(0.124);
      const bytes = new Uint8Array(
        await new GLTFExporter().parseAsync(model.nodes.camera_root, { binary: true }),
      );
      model.dispose();
      let text = '';
      for (const b of bytes) text += String.fromCharCode(b);
      return btoa(text);
    });
    await mkdir('public/stage', { recursive: true });
    await writeFile(testModel, Buffer.from(glb, 'base64'));
    await page.goto(origin + '/admin/preview/?stage=camera&stageModel=/stage/__verify-camera.glb', {
      waitUntil: 'load',
    });
    await page.waitForFunction(() => window.__melodyStage?.hero, null, { timeout: 20000 });
    assert.equal(await page.evaluate(() => window.__melodyStage.hero.source), 'glb');
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${folder}/glb-1-lit.png` });
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
    assert.deepEqual(await page.evaluate(() => window.__melodyStage.disposed), {
      geometries: 0,
      textures: 0,
    });
    assert.deepEqual(errors, []);
    ok('delivered-model path: GLB loaded (source glb), CSP allows the decoders, dispose 0 / 0');
    await context.close();
  }

  // Quality ladder: on a slow renderer (SwiftShader, the CPU) the pixel ratio steps down.
  if (part('ladder')) {
    const slow = noSnap(await chromium.launch());
    try {
      const context = await slow.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 2,
      });
      await context.addCookies(cookies);
      const page = await context.newPage();
      if (process.env.STAGE_DIAG) console.log('ladder: opening the preview on SwiftShader');
      await page.goto(origin + '/admin/preview/?stage=camera', { waitUntil: 'load' });
      await page.waitForFunction(() => window.__melodyStage?.hero, null, { timeout: 30000 });
      if (process.env.STAGE_DIAG) console.log('ladder: hero mounted, scrolling');
      // Keep the scene moving with real wheel input until the ladder has stepped down twice
      // (or 30 s pass). Scrolling from page script does not move this page under SwiftShader.
      await page.mouse.move(700, 450);
      for (let i = 0, end = Date.now() + 30000; Date.now() < end; i++) {
        await page.mouse.wheel(0, i % 20 < 10 ? 30 : -30);
        await page.waitForTimeout(50);
        if ((await page.evaluate(() => window.__melodyStage.quality.level)) >= 2) break;
      }
      const quality = await page.evaluate(() => window.__melodyStage.quality);
      if (process.env.STAGE_DIAG)
        console.log(
          await page.evaluate(() => ({
            renders: window.__melodyStage.renders,
            frames: window.__melodyStage.hero.frames.slice(-8).map(Math.round),
            quality: window.__melodyStage.quality,
          })),
        );
      assert.ok(quality.level >= 1 && quality.ratio < 2, JSON.stringify(quality));
      ok(
        `quality ladder on SwiftShader: p90 ${quality.p90.toFixed(0)} ms → step ${quality.level}, pixel ratio 2 → ${quality.ratio}`,
      );
    } finally {
      await slow.close();
    }
  }

  // Fallbacks: reduced motion and Save-Data keep the plain hero photo.
  for (const [label, setup] of [
    ['reduced motion', { reducedMotion: 'reduce' }],
    ['Save-Data', {}],
  ]) {
    if (!part('fallbacks')) break;
    const context = await browser.newContext(setup);
    await context.addCookies(cookies);
    if (label === 'Save-Data')
      await context.addInitScript(() =>
        Object.defineProperty(navigator, 'connection', { value: { saveData: true } }),
      );
    const page = await context.newPage();
    const requested = [];
    page.on('request', (r) => requested.push(r.url()));
    await page.goto(origin + '/admin/preview/?stage=camera', { waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.dataset.stage, null, {
      timeout: 10000,
    });
    assert.equal(await page.locator('canvas').count(), 0);
    assert.equal(requested.filter((u) => /stage\/(runtime|hero|camera)|three/.test(u)).length, 0);
    assert.equal(
      await page.evaluate(
        () => getComputedStyle(document.querySelector('[data-stage-hero] img')).opacity,
      ),
      '1',
    );
    ok(`${label}: no canvas, no 3D code requested, hero photo shown`);
    await context.close();
  }
} catch (error) {
  failure = error;
} finally {
  if (original) {
    try {
      const now = await request('/api/admin/data');
      await request('/api/admin/command', {
        action: 'content_save',
        data: { content: original, expected_version: now.draft_revision },
      });
      checks.push('draft restored');
    } catch (error) {
      console.error('Could not restore the draft:', error.message);
    }
  }
  await rm(testModel, { force: true });
  await browser.close();
  console.log(checks.map((c) => `✓ ${c}`).join('\n'));
  if (failure) {
    console.error(failure);
    process.exitCode = 1;
  }
}
