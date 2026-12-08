// Phase 0 (IMMERSIVE-DIRECTION.md): resized public photo variants and stored photo sizes.
// Local dev only. Uploads one synthetic image, adds it to the draft, checks, then restores the draft.
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const origin = new URL(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4381').origin;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname));
assert.equal((await fetch(origin)).headers.get('x-melody-development'), 'local');
assert.ok(process.env.MELODY_ADMIN_EMAIL && process.env.MELODY_DEV_PASSWORD);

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
  await request('/api/admin/login', {
    email: process.env.MELODY_ADMIN_EMAIL,
    password: process.env.MELODY_DEV_PASSWORD,
  });

  // 1. Upload a 3000 × 2000 landscape (stored at 2200 × 1467).
  const jpeg = await sharp({
    create: { width: 3000, height: 2000, channels: 3, background: { r: 30, g: 90, b: 160 } },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
  const upload = await admin.request.post(origin + '/api/admin/upload', {
    headers: { Origin: origin },
    multipart: { file: { name: 'phase0.jpg', mimeType: 'image/jpeg', buffer: jpeg } },
  });
  assert.equal(upload.status(), 200, await upload.text());
  const { url } = await upload.json();
  assert.match(url, /^\/api\/public\/media\/[a-f0-9-]+\.webp$/);
  ok('upload');

  // 2. Variants.
  for (const [query, width, type] of [
    ['?w=640', 640, 'image/webp'],
    ['?w=1000', 1280, 'image/webp'],
    ['?w=640&fm=avif', 640, 'image/avif'],
  ]) {
    const r = await fetch(origin + url + query);
    assert.equal(r.status, 200, query);
    assert.equal(r.headers.get('content-type'), type, query);
    assert.match(r.headers.get('cache-control') || '', /immutable/, query);
    const meta = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
    assert.equal(meta.width, width, query);
    ok(`variant ${query} → ${meta.width}×${meta.height} ${type}`);
  }
  const full = await sharp(Buffer.from(await (await fetch(origin + url)).arrayBuffer())).metadata();
  assert.equal(full.width, 2200);
  ok(`full size ${full.width}×${full.height}`);

  // 3. Saving the draft stores the size and dominant colour.
  const data = await request('/api/admin/data');
  original = { content: data.draft, version: data.draft_revision };
  const draft = structuredClone(data.draft);
  draft.portfolio = [
    { url, title: 'Phase 0 check', alt: 'Ảnh kiểm tra', category: 'Studio', credit: '' },
    ...(draft.portfolio || []),
  ];
  await request('/api/admin/command', {
    action: 'content_save',
    data: { content: draft, expected_version: data.draft_revision },
  });
  const saved = await request('/api/admin/data');
  const meta = saved.draft.photoMeta?.[url];
  assert.deepEqual([meta?.w, meta?.h], [2200, 1467]);
  assert.match(meta.c, /^#[0-9a-f]{6}$/);
  ok(`photoMeta ${JSON.stringify(meta)} (${Object.keys(saved.draft.photoMeta).length} photos)`);

  // 4. The draft preview renders the true size and a srcset, without layout shift.
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1366, height: 768 },
    { width: 390, height: 844 },
  ]) {
    const page = await admin.newPage({ viewport });
    await page.addInitScript(() => {
      window.__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(origin + '/admin/preview/', { waitUntil: 'load' });
    const img = page.locator(`img[src="${url}"]`).first();
    assert.equal(await img.getAttribute('width'), '2200');
    assert.equal(await img.getAttribute('height'), '1467');
    assert.match((await img.getAttribute('srcset')) || '', /\?w=640 640w/);
    const unsized = await page.$$eval(
      'img[src^="/api/public/"]',
      (imgs) => imgs.filter((i) => !i.getAttribute('width') || !i.getAttribute('srcset')).length,
    );
    assert.equal(unsized, 0, 'every public photo has size and srcset');
    await page.mouse.wheel(0, 4000);
    await page.waitForTimeout(800);
    const cls = await page.evaluate(() => window.__cls);
    ok(`preview ${viewport.width}×${viewport.height}: sized, srcset, CLS ${cls.toFixed(4)}`);
    await page.close();
  }
} catch (error) {
  failure = error;
} finally {
  if (original) {
    try {
      const now = await request('/api/admin/data');
      await request('/api/admin/command', {
        action: 'content_save',
        data: { content: original.content, expected_version: now.draft_revision },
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
