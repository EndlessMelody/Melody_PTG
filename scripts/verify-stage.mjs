// Phase 1 (IMMERSIVE-DIRECTION.md): WebGL stage runtime. Local dev only.
// Puts a synthetic, photo-like image in the draft hero, then checks:
//  - no canvas and no three.js request unless the stage is asked for;
//  - with ?stage=debug, the WebGL plane matches the DOM <img> (CIEDE2000);
//  - GPU resources are released on pagehide;
//  - reduced motion and missing WebGL leave the page without a canvas.
// The draft is restored afterwards.
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const origin = new URL(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4380').origin;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname));
assert.equal((await fetch(origin)).headers.get('x-melody-development'), 'local');
assert.ok(process.env.MELODY_ADMIN_EMAIL && process.env.MELODY_DEV_PASSWORD);

import { compare } from './delta-e.mjs';

// ---- a photo-like test image: smooth gradients, saturated colour, fine grain, hard edges ----
async function testPhoto() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="2000">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2a4a"/><stop offset="0.55" stop-color="#d98a5f"/><stop offset="1" stop-color="#f3d9b1"/></linearGradient>
      <radialGradient id="sun" cx="0.65" cy="0.42" r="0.3"><stop offset="0" stop-color="#fff4d6"/><stop offset="1" stop-color="#fff4d6" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="1600" height="2000" fill="url(#sky)"/><rect width="1600" height="2000" fill="url(#sun)"/>
    <circle cx="520" cy="1250" r="330" fill="#c2185b"/><circle cx="1120" cy="1500" r="260" fill="#00897b"/>
    <rect x="200" y="300" width="380" height="220" fill="#ffd600"/><rect x="980" y="380" width="420" height="160" fill="#3949ab"/>
    <path d="M0 1800 Q800 1600 1600 1820 V2000 H0Z" fill="#2e1d14"/>
  </svg>`;
  const noise = Buffer.alloc(1600 * 2000);
  for (let i = 0; i < noise.length; i++) noise[i] = 118 + Math.floor(Math.random() * 20);
  const grain = await sharp(noise, { raw: { width: 1600, height: 2000, channels: 1 } })
    .png()
    .toBuffer();
  return sharp(Buffer.from(svg))
    .composite([{ input: grain, blend: 'overlay' }])
    .jpeg({ quality: 90 })
    .toBuffer();
}

const browser = await chromium.launch();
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
    multipart: { file: { name: 'stage.jpg', mimeType: 'image/jpeg', buffer: await testPhoto() } },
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
  ok('draft hero set to a test photo');
  const cookies = await admin.cookies();

  // 1. Dormant by default.
  {
    const page = await admin.newPage();
    const requested = [];
    page.on('request', (r) => requested.push(r.url()));
    await page.goto(origin + '/admin/preview/', { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    assert.equal(await page.locator('canvas').count(), 0);
    assert.equal(requested.filter((u) => /stage\/runtime|\/three|three\.module/.test(u)).length, 0);
    ok('without ?stage=debug: no canvas, three.js never requested');
    await page.close();
  }

  // 2. Colour match at three sizes.
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1366, height: 768 },
    { width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    await context.addCookies(cookies);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    if (process.env.STAGE_DIAG)
      page.on('console', (m) => console.log('console', m.type(), m.text().slice(0, 300)));
    await page.goto(origin + '/admin/preview/?stage=debug', { waitUntil: 'load' });
    await page.waitForFunction(
      () => window.__melodyStage?.ready && window.__melodyStage.planes > 0,
      null,
      {
        timeout: 20000,
      },
    );
    const img = page.locator(`img[src="${url}"]`).first();
    await img.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    const box = await img.boundingBox();
    const clip = {
      x: Math.ceil(box.x),
      y: Math.ceil(box.y),
      width: Math.floor(Math.min(box.width, viewport.width - box.x)) - 1,
      height: Math.floor(Math.min(box.height, viewport.height - box.y)) - 1,
    };
    if (process.env.STAGE_DIAG)
      console.log(
        await page.evaluate(() => {
          const c = document.querySelector('canvas.stage-canvas');
          const img = document.querySelector('img[data-stage-photo]').getBoundingClientRect();
          return {
            pixel: window.__melodyStage.pixel(img.left + img.width / 2, img.top + img.height / 2),
            stage: { ...window.__melodyStage, mem: window.__melodyStage.memory() },
            canvas: c && {
              w: c.width,
              h: c.height,
              cw: c.clientWidth,
              ch: c.clientHeight,
              z: getComputedStyle(c).zIndex,
            },
            imgs: [...document.querySelectorAll('img[data-stage-photo]')].map((i) => ({
              src: i.currentSrc.slice(-50),
              nw: i.naturalWidth,
              rect: i.getBoundingClientRect().toJSON(),
              fit: getComputedStyle(i).objectFit,
            })),
          };
        }),
        clip,
      );
    const webgl = await page.screenshot({ clip });
    await page.evaluate(() => {
      delete document.documentElement.dataset.stageDebug;
      document.querySelector('canvas.stage-canvas').style.visibility = 'hidden';
    });
    await page.waitForTimeout(200);
    const dom = await page.screenshot({ clip });
    await mkdir('artifacts/stage', { recursive: true });
    await writeFile(`artifacts/stage/${viewport.width}-webgl.png`, webgl);
    await writeFile(`artifacts/stage/${viewport.width}-dom.png`, dom);
    const result = await compare(webgl, dom);
    assert.ok(result.mean < 1, `mean ΔE00 ${result.mean}`);
    assert.deepEqual(errors, []);
    ok(
      `${viewport.width}×${viewport.height}: plane vs <img> over ${result.pixels} px, ΔE00 mean ${result.mean.toFixed(2)}, p95 ${result.p95.toFixed(2)}, max ${result.max.toFixed(1)}`,
    );

    if (viewport.width === 1440) {
      const before = await page.evaluate(() => window.__melodyStage.memory());
      assert.ok(before.textures >= 1);
      await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
      const after = await page.evaluate(() => ({
        disposed: window.__melodyStage.disposed,
        canvases: document.querySelectorAll('canvas').length,
      }));
      assert.deepEqual(after, { disposed: { geometries: 0, textures: 0 }, canvases: 0 });
      ok(
        `pagehide: ${before.textures} texture(s), ${before.geometries} geometry → 0 / 0, canvas removed`,
      );
    }
    await context.close();
  }

  // 3. Fallbacks.
  {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    await context.addCookies(cookies);
    const page = await context.newPage();
    await page.goto(origin + '/admin/preview/?stage=debug', { waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.dataset.stage, null, {
      timeout: 10000,
    });
    assert.equal(
      await page.evaluate(() => document.documentElement.dataset.stageReason),
      'reduced-motion',
    );
    assert.equal(await page.locator('canvas').count(), 0);
    ok('reduced motion: stage off, no canvas');
    await context.close();
  }
  {
    const noGl = await chromium.launch({ args: ['--disable-webgl', '--disable-3d-apis'] });
    const context = await noGl.newContext();
    await context.addCookies(cookies);
    const page = await context.newPage();
    await page.goto(origin + '/admin/preview/?stage=debug', { waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.dataset.stage, null, {
      timeout: 10000,
    });
    assert.equal(
      await page.evaluate(() => document.documentElement.dataset.stageReason),
      'no-webgl2',
    );
    assert.equal(await page.locator('canvas').count(), 0);
    assert.ok(await page.locator(`img[src="${url}"]`).first().isVisible());
    ok('no WebGL: stage off, no canvas, photo still shown');
    await noGl.close();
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
  await browser.close();
  console.log(checks.map((c) => `✓ ${c}`).join('\n'));
  if (failure) {
    console.error(failure);
    process.exitCode = 1;
  }
}
