// Phase 3 (IMMERSIVE-DIRECTION.md): shots 2–4, "beyond the viewfinder" and the exhibition roll,
// and Ch 02 "beyond the glass" (ANATOMY-OF-A-FRAME.md, phase A).
// Local dev only. Seeds the draft with synthetic test projects (gradients, clearly labelled as
// tests, never portfolio-like), opens /admin/preview/?stage=camera and checks the DOM layer
// (fallback, keyboard, axe, viewport fit) and the stage (iris, handoff, focus rack, reverse
// scroll, frame time, cleanup). Screenshots go to artifacts/chapters/. The draft is restored.
//
//   CHAPTERS_KEEP=1     seed and stop, leaving the test projects in the draft (development)
//   CHAPTERS_RESTORE=1  put back the draft saved by CHAPTERS_KEEP
//   CHAPTERS_ONLY=stage:desktop,hardening  run only these parts (fallback, stage, hardening,
//                       optionally :label)
import AxeBuilder from '@axe-core/playwright';
import { chromium, devices } from '@playwright/test';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { compare } from './delta-e.mjs';

const origin = new URL(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4380').origin;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname));
assert.equal((await fetch(origin)).headers.get('x-melody-development'), 'local');
assert.ok(process.env.MELODY_ADMIN_EMAIL && process.env.MELODY_DEV_PASSWORD);
const folder = 'artifacts/chapters';
const savedDraft = '.melody-local/chapters-original-draft.json';
await mkdir(folder, { recursive: true });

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
const admin = await browser.newContext();
const checks = [];
const only = process.env.CHAPTERS_ONLY?.split(',');
const part = (name, label) =>
  !only || only.includes(name) || (label !== undefined && only.includes(`${name}:${label}`));
const ok = (label) => checks.push(label);
async function request(path, data, status = 200) {
  const response =
    data === undefined
      ? await admin.request.get(origin + path)
      : await admin.request.post(origin + path, { headers: { Origin: origin }, data });
  assert.equal(response.status(), status, `${path}: ${await response.text()}`);
  return response.json();
}

/** A synthetic test photo: two-colour gradient, shapes, and "TEST n" so nobody mistakes it. */
async function testPhoto(i, width, height) {
  const hues = [
    ['#1b2a4a', '#d98a5f'],
    ['#2d1b3d', '#8fb8a8'],
    ['#3b2a14', '#e0c27a'],
    ['#10303a', '#c96b7a'],
    ['#262626', '#a7a7d8'],
  ][i % 5];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hues[0]}"/><stop offset="1" stop-color="${hues[1]}"/></linearGradient></defs>
    <rect width="${width}" height="${height}" fill="url(#g)"/>
    <circle cx="${width * 0.35}" cy="${height * 0.6}" r="${Math.min(width, height) * 0.2}" fill="#f3d9b1" opacity="0.8"/>
    <text x="50%" y="16%" font-family="sans-serif" font-size="${Math.round(width / 9)}" fill="#ffffff" text-anchor="middle" opacity="0.85">TEST ${i + 1}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 86 }).toBuffer();
}
const SHAPES = [
  [1600, 2000],
  [1400, 2100],
  [2100, 1400],
  [1600, 1600],
  [1500, 1875],
];

async function login() {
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
}

async function saveContent(content) {
  const now = await request('/api/admin/data');
  await request('/api/admin/command', {
    action: 'content_save',
    data: { content, expected_version: now.draft_revision },
  });
}

async function seed(draft) {
  const projects = [];
  for (const [i, [w, h]] of SHAPES.entries()) {
    const upload = await admin.request.post(origin + '/api/admin/upload', {
      headers: { Origin: origin },
      multipart: {
        file: {
          name: `test-${i + 1}.jpg`,
          mimeType: 'image/jpeg',
          buffer: await testPhoto(i, w, h),
        },
      },
    });
    assert.equal(upload.status(), 200, await upload.text());
    const { url } = await upload.json();
    projects.push({
      comparisons: [],
      gearIds: [],
      id: randomUUID(),
      slug: `test-story-${i + 1}`,
      title: `Test story ${i + 1}`,
      // Ch 03 maps offers by category: Fes, Studio, Outdoor; the rest are plain tests.
      category: ['Fes', 'Studio', 'Outdoor', 'Test', 'Test'][i],
      mood: ['Calm', 'Bold', 'Warm', 'Night', 'Soft'][i],
      cover: url,
      focal: { x: 50, y: 50 },
      story: 'Synthetic test project for scripts/verify-chapters.mjs.',
      preparation: [],
      photos: [{ url, alt: `Test photo ${i + 1}` }],
      feedback: [],
      recommended: '',
    });
  }
  // A before/after pair, so Ch 03 has a retouching photo.
  projects[4].comparisons = [
    {
      id: randomUUID(),
      before: projects[3].cover,
      after: projects[4].cover,
      alt: 'Test retouch',
      note: '',
    },
  ];
  await saveContent({
    ...structuredClone(draft),
    // Ch 04: the featured photo's settings, as EXIF read on upload would store them.
    photoExposure: {
      [projects[0].cover]: { aperture: 1.8, exposure_time: 0.004, iso: 200, focal_length: 85 },
    },
    projects,
    featuredProjectIds: projects.map((p) => p.id),
    heroProjectIds: [],
    heroImage: projects[0].cover,
  });
  return projects;
}

let original;
let failure;
let keep = false;
try {
  await login();
  if (process.env.CHAPTERS_RESTORE) {
    await saveContent(JSON.parse(await readFile(savedDraft, 'utf8')));
    await rm(savedDraft);
    ok('draft restored from ' + savedDraft);
  } else {
    original = (await request('/api/admin/data')).draft;
    await writeFile(savedDraft, JSON.stringify(original));
    const projects = await seed(original);
    ok(`seeded ${projects.length} test projects`);
    if (process.env.CHAPTERS_KEEP) {
      keep = true;
      ok(`kept; run with CHAPTERS_RESTORE=1 to put the draft back`);
    } else {
      await runChecks(projects, await admin.cookies());
    }
  }
} catch (error) {
  failure = error;
} finally {
  if (original && !keep) {
    try {
      await saveContent(original);
      await rm(savedDraft, { force: true });
      checks.push('draft restored');
    } catch (error) {
      console.error('Could not restore the draft (saved in ' + savedDraft + '):', error.message);
    }
  }
  await browser.close();
  console.log(checks.map((c) => `✓ ${c}`).join('\n'));
  if (failure) {
    console.error(failure);
    process.exitCode = 1;
  }
}

async function runChecks(projects, cookies) {
  const page$ = async (options, path = '/admin/preview/?stage=camera') => {
    const context = await browser.newContext(options);
    await context.addCookies(cookies);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(origin + path, { waitUntil: 'load' });
    return { context, page, errors };
  };

  // Phase E: the focus ring. Every chapter by link and keyboard, never over a photo at rest.
  // Story order (STORY-PLAN.md): the flat chapters (rules, darkroom) sit between the 3D ones;
  // FAQ (09) is the rear-screen menu between the roll and the last frame.
  const CHAPTER_IDS = [
    '#top',
    '#glass',
    '#optics',
    '#dials',
    '#beyond',
    '#sensor',
    '#darkroom',
    '#roll',
    '#faq',
    '#last',
  ];
  const HOLDS = [
    ['#top', 0],
    ['#glass', 0.41],
    ['#glass', 0.61],
    ['#optics', 0.24],
    ['#optics', 0.6],
    ['#beyond', 0.9],
    ['#sensor', 0.7],
    ['#roll', 0.3],
    ['#last', 0],
  ];
  const scrollToHold = (page, id, f) =>
    page.evaluate(
      ([id, f]) => {
        const r = document.querySelector(id).getBoundingClientRect();
        scrollTo({
          top: Math.round(r.top + scrollY + f * Math.max(0, r.height - innerHeight)),
          behavior: 'instant',
        });
      },
      [id, f],
    );
  const checkRing = async (page, label, mode) => {
    const ring = page.locator('[data-ring]');
    assert.equal(
      await ring.evaluate((n) => `${n.tagName}:${n.getAttribute('aria-label')}`),
      'NAV:Các chương',
    );
    const hrefs = await ring.locator('a').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
    assert.deepEqual(hrefs, CHAPTER_IDS);
    // Keyboard: Tab walks the ring in order, the ring shows while focused, Enter lands on the
    // chapter's top (below the sticky header) and marks it current.
    const landed = [];
    for (const [i, href] of hrefs.entries()) {
      if (i === 0) await page.focus('[data-ring] a');
      else {
        await page.focus(`[data-ring] li:nth-child(${i}) a`);
        await page.keyboard.press('Tab');
      }
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute('href')), href);
      await page.keyboard.press('Enter');
      await page.waitForFunction(
        (id) => {
          const top = document.querySelector(id).getBoundingClientRect().top;
          return top >= -2 && top <= 140;
        },
        href,
        { timeout: 4000 },
      );
      await page.waitForTimeout(450);
      const at = await page.evaluate((id) => {
        const ring = document.querySelector('[data-ring]');
        return {
          top: Math.round(document.querySelector(id).getBoundingClientRect().top),
          current: ring.querySelector('[aria-current="location"]')?.getAttribute('href'),
          opacity: +getComputedStyle(ring).opacity,
          outline: getComputedStyle(document.activeElement).outlineStyle,
        };
      }, href);
      assert.equal(at.current, href, `${href}: aria-current on ${at.current}`);
      assert.ok(at.opacity > 0.9, `${href}: ring hidden while focused (${at.opacity})`);
      assert.notEqual(at.outline, 'none', `${href}: no focus ring on the link`);
      landed.push(at.top);
    }
    await page.evaluate(() => document.activeElement.blur());
    // Outside the journey (past its last section, the contact) the ring is away.
    const past = await page.evaluate(() => {
      const end = document.querySelector('#contact');
      scrollTo({ top: end.getBoundingClientRect().bottom + scrollY - innerHeight / 2 + 40, behavior: 'instant' });
      return end.getBoundingClientRect().bottom < innerHeight / 2;
    });
    await page.waitForTimeout(300);
    if (past) assert.equal(await ring.getAttribute('data-ring'), 'away');
    // At every hold: wherever the ring is visible it touches no photograph on screen.
    const holds = [];
    for (const [id, f] of HOLDS) {
      await scrollToHold(page, id, f);
      await page.waitForTimeout(250);
      // Measure the ring at rest, not mid-fade.
      await page.waitForFunction(
        () => document.querySelector('[data-ring]').getAnimations().length === 0,
      );
      const hold = await page.evaluate(() => {
        const ring = document.querySelector('[data-ring]');
        const b = ring.getBoundingClientRect();
        const hits = [...document.images]
          .filter((img) => !img.closest('header, [data-ring]'))
          .filter((img) => {
            const r = img.getBoundingClientRect();
            if (r.width < 2 || r.bottom <= 0 || r.top >= innerHeight) return false;
            if (getComputedStyle(img).visibility === 'hidden') return false;
            return b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top;
          })
          .map((img) => {
            const r = img.getBoundingClientRect();
            const host = img.closest('[id]')?.id;
            return `${img.alt || img.currentSrc.slice(-24)} in #${host} at ${Math.round(r.top)}–${Math.round(r.bottom)} (ring ${ring.dataset.ring} ${Math.round(b.top)}–${Math.round(b.bottom)})`;
          });
        return { shown: +getComputedStyle(ring).opacity > 0.05, hits };
      });
      if (hold.shown)
        assert.deepEqual(hold.hits, [], `${label} ${mode} ring over a photo at ${id} ${f}`);
      holds.push(`${id}${f ? ` ${f}` : ''} ${hold.shown ? 'shown' : 'aside'}`);
    }
    const shown = holds.filter((h) => h.endsWith('shown')).length;
    assert.ok(shown >= 1, `${label} ${mode}: ring never shown at a hold (${holds.join(', ')})`);
    await page.screenshot({ path: `${folder}/${label}-${mode}-ring.png` });
    ok(
      `${label} ${mode} ring: ${CHAPTER_IDS.length} chapter links in order, Tab + Enter → each chapter top (${landed.join('/')} px) with aria-current, shown while focused, away past the journey; ${shown}/${holds.length} holds shown, none over a photo`,
    );
  };

  // The journey is on by default; ?stage=off shows the page without it.
  {
    const { context, page } = await page$({}, '/admin/preview/?stage=off');
    assert.equal(await page.locator('#glass, #optics, #beyond, #sensor, #roll, #last').count(), 0);
    ok('with ?stage=off: no chapters');
    await context.close();
  }

  // DOM layer (reduced motion = the fallback): content, keyboard order, skip link, axe, fit.
  for (const [label, options] of [
    ['desktop', { viewport: { width: 1440, height: 900 } }],
    ['laptop', { viewport: { width: 1366, height: 768 } }],
    ['phone', { ...devices['Pixel 7'] }],
  ].filter(([label]) => part('fallback', label))) {
    const { context, page, errors } = await page$({ ...options, reducedMotion: 'reduce' });
    const vh = page.viewportSize().height;
    const vw = page.viewportSize().width;
    const fit = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect().height;
      return {
        glass: box('#glass'),
        optics: box('#optics'),
        dials: box('#dials'),
        darkroom: box('#darkroom'),
        through: box('#beyond'),
        sensor: box('#sensor'),
        last: box('#last'),
        roll: box('#roll'),
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    assert.ok(fit.glass <= vh + 1, `glass chapter ${fit.glass}px > ${vh}px`);
    assert.ok(fit.optics <= vh + 1, `optics chapter ${fit.optics}px > ${vh}px`);
    // Ch 04 (story): the four rule marks stand together, one frame, without the stage.
    assert.ok(fit.dials <= vh + 1, `dials chapter ${fit.dials}px > ${vh}px`);
    assert.equal(await page.locator('#dials [data-dial-mark]').count(), 4);
    // Ch 07 (story): the print rests in its tray, the three baths named, one frame.
    assert.ok(fit.darkroom <= vh + 1, `darkroom chapter ${fit.darkroom}px > ${vh}px`);
    assert.equal(await page.locator('#darkroom [data-darkroom-step]').count(), 3);
    // Ch 03: the four real offers, each with its price link; Ch 04: the photo's real settings.
    const offerNames = await page.$$eval('#optics h3', (h) => h.map((x) => x.textContent.trim()));
    assert.deepEqual(offerNames, ['Fes', 'Studio', 'Outdoor', 'Retouch']);
    assert.equal(await page.locator('#optics a[href="#fees"]').count(), 4);
    const exif = (await page.locator('.ex-through__exif').innerText()).replace(/\s+/g, ' ');
    assert.match(exif, /ƒ\/1\.8\s*1\/250 s\s*ISO 200\s*85 mm/);
    assert.ok(fit.through <= vh + 1, `through chapter ${fit.through}px > ${vh}px`);
    // Ch 05: the photograph and the three steps, in one frame.
    assert.ok(fit.sensor <= vh + 1, `sensor chapter ${fit.sensor}px > ${vh}px`);
    assert.equal(await page.locator('#sensor [data-sensor-step]').count(), 3);
    assert.ok(fit.roll <= vh + 1, `roll ${fit.roll}px > ${vh}px`);
    // Ch 07: the closing words and both ways to book, one frame, plain links (no WebGL needed).
    assert.ok(fit.last <= vh + 1, `last chapter ${fit.last}px > ${vh}px`);
    const closing = await page.$$eval('#last a', (links) =>
      links.map((a) => ({ href: a.getAttribute('href'), text: a.textContent.trim() })),
    );
    assert.equal(closing[0].href, '#contact');
    assert.match(closing[1].href, /^https?:\/\//);
    assert.ok(fit.overflow <= 0, `page overflows horizontally by ${fit.overflow}px`);

    // Links in visual order, each named by its project.
    const names = await page.$$eval('#roll a', (links) =>
      links.map((a) => a.textContent.replace(/\s+/g, ' ').trim()),
    );
    for (const [i, p] of projects.entries()) assert.ok(names[i].startsWith(p.title), names[i]);
    assert.match(names.at(-1), /Xem toàn bộ ảnh mẫu/);

    // Keyboard: the skip link leaves the chapter for the next section in story order.
    await page.focus('.ex-through__skip');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    const afterSkip = await page.evaluate(() => ({
      hash: location.hash,
      top: Math.round(document.querySelector('#process').getBoundingClientRect().top),
    }));
    // The admin preview keeps the URL (promotion-preview.ts) and only scrolls; public pages jump.
    assert.ok(['#process', ''].includes(afterSkip.hash), afterSkip.hash);
    // Lands at the top, below the sticky header (scroll-padding).
    assert.ok(afterSkip.top >= -2 && afterSkip.top <= 120, `process top after skip: ${afterSkip.top}`);
    // Tab walks the roll's frames left to right, each scrolled into view with a focus ring.
    await page.focus('#roll a');
    await page.keyboard.press('Shift+Tab');
    const order = [];
    for (let i = 0; i < projects.length; i++) {
      await page.keyboard.press('Tab');
      order.push(
        await page.evaluate(() => {
          const a = document.activeElement;
          const r = a.getBoundingClientRect();
          return {
            title: a.querySelector('.ex-roll__title')?.textContent,
            left: Math.round(r.left),
            visible: r.left >= -1 && r.right <= innerWidth + 1,
            outline: getComputedStyle(a).outlineStyle,
          };
        }),
      );
    }
    assert.deepEqual(
      order.map((o) => o.title),
      projects.map((p) => p.title),
    );
    for (const o of order) assert.ok(o.visible && o.outline !== 'none', JSON.stringify(o));

    await checkRing(page, label, 'fallback');
    await page.evaluate(() => scrollTo(0, 0));
    const axe = await new AxeBuilder({ page })
      .include('[data-ring]')
      .include('#glass')
      .include('#optics')
      .include('#beyond')
      .include('#sensor')
      .include('#roll')
      .include('#last')
      .analyze();
    const serious = axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
    assert.deepEqual(
      serious.map((v) => `${v.id}: ${v.nodes.length}`),
      [],
    );
    await page.locator('#roll').screenshot({ path: `${folder}/${label}-roll-static.png` });
    await page.evaluate(() => document.querySelector('#last').scrollIntoView());
    await page.screenshot({ path: `${folder}/${label}-last-static.png` });
    // The booking link works without the stage: it lands on the contact section.
    await page.click('#last a[href="#contact"]');
    await page.waitForTimeout(500);
    const contactTop = await page.evaluate(() =>
      Math.round(document.querySelector('#contact').getBoundingClientRect().top),
    );
    assert.ok(contactTop >= -2 && contactTop <= 140, `contact top after CTA: ${contactTop}`);
    await page.evaluate(() => document.querySelector('#sensor').scrollIntoView());
    await page.screenshot({ path: `${folder}/${label}-sensor-static.png` });
    await page.evaluate(() => document.querySelector('#beyond').scrollIntoView());
    await page.screenshot({ path: `${folder}/${label}-through-static.png` });
    await page.evaluate(() => document.querySelector('#optics').scrollIntoView());
    await page.screenshot({ path: `${folder}/${label}-optics-static.png` });
    // Every offer photo stays inside its frame.
    const spill = await page.$$eval('#optics img', (imgs) =>
      imgs.map((img) => {
        const i = img.getBoundingClientRect();
        const f = img.closest('figure').getBoundingClientRect();
        return Math.max(0, i.bottom - f.bottom, f.top - i.top);
      }),
    );
    assert.ok(Math.max(0, ...spill) <= 1, `offer photo spills ${spill}`);
    await page.evaluate(() => document.querySelector('#glass').scrollIntoView());
    await page.screenshot({ path: `${folder}/${label}-glass-static.png` });
    assert.deepEqual(errors, []);
    ok(
      `${label} fallback: chapters fit ${vw}×${vh} (glass ${Math.round(fit.glass)}, optics ${Math.round(fit.optics)}, through ${Math.round(fit.through)}, sensor ${Math.round(fit.sensor)}, roll ${Math.round(fit.roll)}, last ${Math.round(fit.last)} px), closing CTA → #contact, no overflow, skip link → next section, Tab in visual order with focus ring, axe 0 serious/critical`,
    );
    await context.close();
  }

  // The stage: shots 2–3 through the chapter, shot 4 roll planes with focus rack.
  for (const [label, options] of [
    ['desktop', { viewport: { width: 1440, height: 900 } }],
    ['phone', { ...devices['Pixel 7'] }],
  ].filter(([label]) => part('stage', label))) {
    const { context, page, errors } = await page$(options);
    await page.waitForFunction(() => window.__melodyStage?.hero, null, { timeout: 20000 });
    await page.waitForTimeout(1800); // pre-roll
    await checkRing(page, label, 'stage');
    // AF brackets confirm focus only once the photograph is sharp and at rest.
    const af = async (id, f, sel) => {
      await scrollToHold(page, id, f);
      await page.waitForTimeout(450);
      return page.evaluate((sel) => {
        const el = document.querySelector(sel);
        return {
          on: el.hasAttribute('data-af'),
          opacity: +getComputedStyle(el, '::after').opacity,
        };
      }, sel);
    };
    const sensorOff = await af('#sensor', 0.3, '[data-sensor-still]');
    const sensorOn = await af('#sensor', 0.7, '[data-sensor-still]');
    const throughOff = await af('#beyond', 0.5, '.ex-through__still');
    const throughOn = await af('#beyond', 0.9, '.ex-through__still');
    await page.screenshot({ path: `${folder}/${label}-af-through.png` });
    assert.ok(
      !sensorOff.on && sensorOff.opacity < 0.05,
      `sensor AF early ${JSON.stringify(sensorOff)}`,
    );
    assert.ok(sensorOn.on && sensorOn.opacity > 0.9, `sensor AF ${JSON.stringify(sensorOn)}`);
    assert.ok(!throughOff.on, `through AF early ${JSON.stringify(throughOff)}`);
    assert.ok(throughOn.on && throughOn.opacity > 0.9, `through AF ${JSON.stringify(throughOn)}`);
    ok(`${label} AF brackets: sensor and through photos confirm focus only when sharp and at rest`);
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(400);

    // Ch 02: hero → front element (dolly zoom) → three holds between lens elements → iris.
    const glass = await page.evaluate(() => {
      const r = document.querySelector('#glass').getBoundingClientRect();
      return { top: r.top + scrollY, height: r.height, vh: innerHeight };
    });
    assert.ok(glass.height > glass.vh * 3, `glass chapter is ${glass.height}px with the stage`);
    const at = async (s, shot) => {
      await page.evaluate(
        (y) => scrollTo(0, y),
        Math.round(glass.top + s * (glass.height - glass.vh)),
      );
      await page.waitForTimeout(350);
      if (shot)
        await page.screenshot({
          path: `${folder}/${label}-glass-s${String(Math.round(s * 100)).padStart(3, '0')}.png`,
        });
      return page.evaluate(() => window.__melodyStage.glass);
    };
    const glassStates = [];
    for (const s of [0, 0.22, 0.26, 0.3, 0.41, 0.51, 0.61, 0.81, 0.93, 1])
      glassStates.push(await at(s, true));
    if (process.env.STAGE_DIAG) console.log(label, glassStates);
    // Forward only: the camera never moves back out of the lens (−Z is deeper).
    for (let i = 1; i < glassStates.length; i++)
      assert.ok(
        glassStates[i].camera[2] <= glassStates[i - 1].camera[2] + 1e-3,
        `camera moved back between s ${glassStates[i - 1].s} and ${glassStates[i].s}`,
      );
    const byS = (s) => glassStates.find((g) => Math.abs(g.s - s) < 0.02);
    assert.equal(byS(0.22).inside, false);
    assert.equal(byS(0.41).inside, true);
    // Dolly zoom: the field of view widens while the camera closes in on the front element.
    assert.ok(
      byS(0.26).fov > byS(0.22).fov + 5,
      `dolly zoom fov ${byS(0.22).fov} → ${byS(0.26).fov}`,
    );
    // Each line is sharp only during its own hold.
    for (const [i, s] of [0.41, 0.61, 0.81].entries()) {
      const focus = byS(s).focus;
      assert.equal(focus[i], 1, `line ${i + 1} at s ${s}: ${focus}`);
      for (const [j, f] of focus.entries()) if (j !== i) assert.ok(f < 0.05, `line ${j + 1}: ${f}`);
    }
    assert.ok(
      byS(0.51).focus.every((f) => f < 1),
      'no line held between holds',
    );
    // Reverse: scrolling back to the second hold gives the same camera and focus.
    await at(0.9);
    const backAgain = await at(0.61);
    assert.deepEqual(backAgain.focus, byS(0.61).focus);
    for (const [k, v] of backAgain.camera.entries())
      assert.ok(Math.abs(v - byS(0.61).camera[k]) < 1e-3, `reverse camera ${backAgain.camera}`);
    // Frame time through the glass chapter.
    await at(0);
    await page.evaluate(() => (window.__melodyStage.hero.frames.length = 0));
    await page.evaluate(
      (span) =>
        new Promise((done) => {
          let n = 0;
          const step = () => (
            scrollBy(0, span / 120),
            ++n < 120 ? requestAnimationFrame(step) : done()
          );
          requestAnimationFrame(step);
        }),
      glass.height - glass.vh,
    );
    const glassFrames = (await page.evaluate(() => window.__melodyStage.hero.frames)).sort(
      (a, b) => a - b,
    );
    const glassP90 = glassFrames[Math.floor(glassFrames.length * 0.9)] ?? 0;
    assert.ok(
      glassFrames.length > 60 && glassP90 < 20,
      `glass frames ${glassFrames.length}, p90 ${glassP90}`,
    );
    ok(
      `${label} glass: dolly zoom ${byS(0.22).fov}° → ${byS(0.26).fov}°, inside from s 0.3, lines sharp only in their holds, forward-only camera, reverse identical, ${glassFrames.length} frames at p90 ${glassP90.toFixed(1)} ms`,
    );

    // Ch 03: the lens explodes into one group per offer; the camera swings round each in turn.
    const opticsBox = await page.evaluate(() => {
      const r = document.querySelector('#optics').getBoundingClientRect();
      return { top: r.top + scrollY, height: r.height, vh: innerHeight };
    });
    const atO = async (o, shot) => {
      await page.evaluate(
        (y) => scrollTo(0, y),
        Math.round(opticsBox.top + o * (opticsBox.height - opticsBox.vh)),
      );
      await page.waitForTimeout(350);
      if (shot)
        await page.screenshot({
          path: `${folder}/${label}-optics-o${String(Math.round(o * 100)).padStart(3, '0')}.png`,
        });
      return page.evaluate(() => ({
        ...window.__melodyStage.glass,
        held: [...document.querySelectorAll('[data-optic][data-held]')].map(
          (x) => x.dataset.opticId,
        ),
        planes: window.__melodyStage.planes,
      }));
    };
    const opticStates = [];
    for (const o of [0, 0.1, 0.24, 0.33, 0.42, 0.6, 0.78, 0.91, 1])
      opticStates.push(await atO(o, true));
    if (process.env.STAGE_DIAG) console.log(label, opticStates);
    const byO = (o) => opticStates.find((g) => Math.abs(g.o - o) < 0.02);
    const ids = ['fes', 'studio', 'outdoor', 'retouch'];
    for (const [i, o] of [0.24, 0.42, 0.6, 0.78].entries()) {
      const state = byO(o);
      assert.equal(state.offers[i], 1, `offer ${i + 1} at o ${o}: ${state.offers}`);
      for (const [j, f] of state.offers.entries())
        if (j !== i) assert.ok(f < 0.05, `offer ${j + 1}: ${f}`);
      assert.deepEqual(state.held, [ids[i]]);
    }
    assert.ok(
      byO(0.33).offers.every((f) => f < 1),
      'no offer held between holds',
    );
    // The camera swings to alternate sides of the axis.
    assert.ok(
      Math.sign(byO(0.24).camera[0]) !== Math.sign(byO(0.42).camera[0]),
      `orbit sides ${byO(0.24).camera[0]} / ${byO(0.42).camera[0]}`,
    );
    for (let i = 1; i < opticStates.length; i++)
      assert.ok(
        opticStates[i].camera[2] <= opticStates[i - 1].camera[2] + 1e-3,
        `camera moved back between o ${opticStates[i - 1].o} and ${opticStates[i].o}`,
      );
    // Reverse: back to the second hold.
    const again = await atO(0.42);
    assert.deepEqual(again.offers, byO(0.42).offers);
    // Keyboard: focusing the third offer's link brings the page to its hold.
    await atO(0);
    await page.focus('[data-optic-id="outdoor"] a');
    await page.waitForTimeout(400);
    const keyed = await page.evaluate(() => window.__melodyStage.glass);
    assert.equal(keyed.offers[2], 1, `keyboard focus → offer 3 focus ${keyed.offers}`);
    await page.evaluate(() => document.activeElement.blur());
    // Frame time through the optics chapter.
    await atO(0);
    await page.evaluate(() => (window.__melodyStage.hero.frames.length = 0));
    await page.evaluate(
      (span) =>
        new Promise((done) => {
          let n = 0;
          const step = () => (
            scrollBy(0, span / 120),
            ++n < 120 ? requestAnimationFrame(step) : done()
          );
          requestAnimationFrame(step);
        }),
      opticsBox.height - opticsBox.vh,
    );
    const opticFrames = (await page.evaluate(() => window.__melodyStage.hero.frames)).sort(
      (a, b) => a - b,
    );
    const opticP90 = opticFrames[Math.floor(opticFrames.length * 0.9)] ?? 0;
    assert.ok(
      opticFrames.length > 60 && opticP90 < 20,
      `optics frames ${opticFrames.length}, p90 ${opticP90}`,
    );
    ok(
      `${label} optics: four offers each held alone (Fes → Studio → Outdoor → Retouch), orbit alternates sides, forward-only, reverse identical, keyboard focus jumps to its hold, ${opticFrames.length} frames at p90 ${opticP90.toFixed(1)} ms`,
    );

    const chapter = await page.evaluate(() => {
      const r = document.querySelector('#beyond').getBoundingClientRect();
      return { top: r.top + scrollY, height: r.height, vh: innerHeight };
    });
    assert.ok(chapter.height > chapter.vh * 2, `chapter is ${chapter.height}px with the stage`);
    const states = [];
    for (const q of [0, 0.25, 0.4, 0.55, 0.7, 0.85, 1]) {
      await page.evaluate(
        (y) => scrollTo(0, y),
        Math.round(chapter.top + q * (chapter.height - chapter.vh)),
      );
      await page.waitForTimeout(350);
      const s = await page.evaluate(() => window.__melodyStage.through ?? null);
      states.push(s);
      await page.screenshot({
        path: `${folder}/${label}-q${String(Math.round(q * 100)).padStart(3, '0')}.png`,
      });
    }
    if (process.env.STAGE_DIAG) console.log(label, states);

    // Reverse: scrolling back up returns through the same states.
    await page.evaluate(
      (y) => scrollTo(0, y),
      Math.round(chapter.top + 0.3 * (chapter.height - chapter.vh)),
    );
    await page.waitForTimeout(350);
    const back = await page.evaluate(() => window.__melodyStage.through);
    assert.ok(Math.abs(back.q - 0.3) < 0.03, `reverse q ${back.q}`);

    // Ch 04 (story): the mode dial clicks once per rule mark; the mark it is on comes forward.
    const dialsBox = await page.evaluate(() => {
      const r = document.querySelector('#dials').getBoundingClientRect();
      return { top: r.top + scrollY, height: r.height, vh: innerHeight };
    });
    const atD = async (d) => {
      await page.evaluate(
        (y) => scrollTo(0, y),
        Math.round(dialsBox.top + d * (dialsBox.height - dialsBox.vh)),
      );
      await page.waitForTimeout(300);
      return page.evaluate(() => ({
        ...window.__melodyStage.dials,
        active: [...document.querySelectorAll('#dials [data-dial-mark]')].findIndex((m) =>
          m.hasAttribute('data-active'),
        ),
      }));
    };
    const dialStates = [];
    for (const d of [0.1, 0.35, 0.6, 0.9]) dialStates.push(await atD(d));
    assert.deepEqual(
      dialStates.map((d) => d.step),
      [0, 1, 2, 3],
      JSON.stringify(dialStates),
    );
    assert.deepEqual(
      dialStates.map((d) => d.active),
      [0, 1, 2, 3],
    );
    assert.deepEqual(
      dialStates.map((d) => d.angle),
      [0, -30, -60, -90],
    );
    await page.screenshot({ path: `${folder}/${label}-dials.png` });
    const dialBack = await atD(0.35);
    assert.equal(dialBack.angle, dialStates[1].angle, 'dial reverse identical');
    ok(`${label} dials: four marks, one click each (0° → −90°), the mark on the dial forward, reverse identical`);

    // Ch 07 (story): the print develops under the safelight through the three baths, then is
    // exactly the photograph in daylight; scrolling back runs it backwards.
    const roomBox = await page.evaluate(() => {
      const r = document.querySelector('#darkroom').getBoundingClientRect();
      return { top: r.top + scrollY, height: r.height, vh: innerHeight };
    });
    const atRoom = async (d) => {
      await page.evaluate(
        (y) => scrollTo(0, y),
        Math.round(roomBox.top + d * (roomBox.height - roomBox.vh)),
      );
      await page.waitForTimeout(350);
      return page.evaluate(() => ({ ...window.__melodyStage.darkroom }));
    };
    await atRoom(0);
    await page.waitForFunction(() => window.__melodyStage.darkroom, null, { timeout: 8000 });
    const baths = [];
    for (const d of [0, 0.3, 0.55, 0.8, 1]) baths.push(await atRoom(d));
    await page.screenshot({ path: `${folder}/${label}-darkroom.png` });
    assert.equal(baths[0].develop, 0, JSON.stringify(baths));
    assert.equal(baths[0].safelight, 1);
    for (let i = 1; i < baths.length; i++) {
      assert.ok(baths[i].develop >= baths[i - 1].develop, JSON.stringify(baths));
      assert.ok(baths[i].step >= baths[i - 1].step, JSON.stringify(baths));
    }
    assert.deepEqual([baths[0].step, baths.at(-1).step], [0, 2]);
    assert.equal(baths.at(-1).develop, 1);
    assert.equal(baths.at(-1).safelight, 0);
    const roomBack = await atRoom(0.3);
    assert.equal(roomBack.develop, baths[1].develop, 'darkroom reverse identical');
    ok(`${label} darkroom: paper → print under the safelight (develop ${baths.map((b) => b.develop).join(' → ')}), baths 1 → 2 → 3, daylight at the end, reverse identical`);

    // Ch 05: photons → Bayer mosaic → the photograph, exact once resolved, then past its frame.
    const sensorBox = await page.evaluate(() => {
      const r = document.querySelector('#sensor').getBoundingClientRect();
      return { top: r.top + scrollY, height: r.height, vh: innerHeight };
    });
    const atP = async (p, shot) => {
      await page.evaluate(
        (y) => scrollTo(0, y),
        Math.round(sensorBox.top + p * (sensorBox.height - sensorBox.vh)),
      );
      await page.waitForTimeout(350);
      if (shot)
        await page.screenshot({
          path: `${folder}/${label}-sensor-p${String(Math.round(p * 100)).padStart(3, '0')}.png`,
        });
      return page.evaluate(() => ({
        ...window.__melodyStage.sensor,
        active: [...document.querySelectorAll('[data-sensor-step]')].findIndex((x) =>
          x.hasAttribute('data-active'),
        ),
      }));
    };
    const sensorStates = [];
    for (const p of [0.02, 0.1, 0.2, 0.3, 0.45, 0.62, 0.7, 0.85, 0.95, 1])
      sensorStates.push(await atP(p, true));
    if (process.env.STAGE_DIAG) console.log(label, sensorStates);
    const byP = (p) => sensorStates.find((g) => Math.abs(g.p - p) < 0.02);
    for (let i = 1; i < sensorStates.length; i++)
      assert.ok(sensorStates[i].resolve >= sensorStates[i - 1].resolve, 'resolve went back');
    assert.equal(byP(0.02).resolve, 0);
    assert.equal(byP(0.62).resolve, 1);
    // The whole photon → pixel transition takes at most one viewport of scrolling.
    const resolveSpan = (0.62 - 0.02) * (sensorBox.height - sensorBox.vh);
    assert.ok(resolveSpan <= sensorBox.vh, `resolve takes ${resolveSpan}px > ${sensorBox.vh}px`);
    assert.deepEqual(
      [0.1, 0.3, 0.7].map((p) => byP(p).active),
      [0, 1, 2],
    );
    assert.equal(byP(1).expand, 1);
    // The plane against the <img> it stands for: identical when resolved, a mosaic before.
    const versusImg = async (p) => {
      await atP(p);
      const clip = await page.evaluate(() => {
        const r = document.querySelector('[data-stage-sensor-photo]').getBoundingClientRect();
        const x = Math.ceil(Math.max(0, r.left));
        const y = Math.ceil(Math.max(0, r.top));
        return {
          x,
          y,
          width: Math.floor(Math.min(innerWidth, r.right) - x),
          height: Math.floor(Math.min(innerHeight, r.bottom) - y),
        };
      });
      const webgl = await page.screenshot({ clip });
      const tag = await page.addStyleTag({
        content:
          'canvas.stage-canvas{visibility:hidden!important}img[data-stage-plane]{opacity:1!important}',
      });
      await page.waitForTimeout(120);
      const dom = await page.screenshot({ clip });
      await tag.evaluate((node) => node.remove());
      await page.waitForTimeout(120);
      return compare(webgl, dom);
    };
    const resolved = await versusImg(0.7);
    assert.ok(resolved.mean < 1, `resolved sensor ΔE00 mean ${resolved.mean}`);
    const mosaic = await versusImg(0.3);
    assert.ok(mosaic.mean > 5, `mosaic ΔE00 mean ${mosaic.mean} (effect not drawn?)`);
    // Reverse: back into the mosaic from the expanded photo.
    await atP(0.95);
    const sensorBack = await atP(0.3);
    assert.equal(sensorBack.resolve, byP(0.3).resolve);
    assert.equal(sensorBack.cell, byP(0.3).cell);
    await atP(0);
    await page.evaluate(() => (window.__melodyStage.hero.frames.length = 0));
    await page.evaluate(
      (span) =>
        new Promise((done) => {
          let n = 0;
          const step = () => (
            scrollBy(0, span / 90),
            ++n < 90 ? requestAnimationFrame(step) : done()
          );
          requestAnimationFrame(step);
        }),
      sensorBox.height - sensorBox.vh,
    );
    const sensorFrames = (await page.evaluate(() => window.__melodyStage.hero.frames)).sort(
      (a, b) => a - b,
    );
    const sensorP90 = sensorFrames[Math.floor(sensorFrames.length * 0.9)] ?? 0;
    assert.ok(
      sensorFrames.length > 40 && sensorP90 < 20,
      `sensor frames ${sensorFrames.length}, p90 ${sensorP90}`,
    );
    ok(
      `${label} sensor: resolves over ${Math.round(resolveSpan)} px of scroll (≤ ${sensorBox.vh}), steps 1 → 2 → 3, resolved plane vs <img> ΔE00 mean ${resolved.mean.toFixed(2)} (p95 ${resolved.p95.toFixed(2)}), mosaic ΔE00 mean ${mosaic.mean.toFixed(1)}, expands to cover, reverse identical, ${sensorFrames.length} frames at p90 ${sensorP90.toFixed(1)} ms`,
    );

    // Ch 06 → 07: the roll arrives from the photo, holds (focus rack), is handed to the rear
    // screen, and the camera pulls back out of it to the hero's pose, mirrored.
    const rollBox = await page.evaluate(() => {
      const r = document.querySelector('#roll').getBoundingClientRect();
      return { top: r.top + scrollY, height: r.height, vh: innerHeight };
    });
    assert.ok(
      rollBox.height > rollBox.vh * 3,
      `roll chapter is ${rollBox.height}px with the stage`,
    );
    // Up to the handoff r is the roll's own progress. After it the rear screen holds while the
    // menu (09) slides over it, and the pull-back runs in the band below the menu: r = 0.55 +
    // 0.45 × (how far that band has come up the view).
    const atR = async (r, shot) => {
      await page.evaluate(
        ([r, y]) => {
          const band = document.querySelector('[data-stage-pullback]');
          if (r <= 0.551 || !band) return scrollTo({ top: y, behavior: 'instant' });
          const top = band.getBoundingClientRect().top + scrollY;
          scrollTo({ top: Math.round(top - (1 - (r - 0.55) / 0.45) * innerHeight), behavior: 'instant' });
        },
        [r, Math.round(rollBox.top + r * (rollBox.height - rollBox.vh))],
      );
      await page.waitForTimeout(350);
      if (shot)
        await page.screenshot({
          path: `${folder}/${label}-roll-r${String(Math.round(r * 1000)).padStart(4, '0')}.png`,
        });
      return page.evaluate(() => ({ ...window.__melodyStage.ending }));
    };
    const rollStates = [];
    for (const r of [0, 0.06, 0.3, 0.5, 0.6, 0.75, 0.9, 1]) rollStates.push(await atR(r, true));
    if (process.env.STAGE_DIAG) console.log(label, rollStates);
    const byR = (r) => rollStates.find((g) => Math.abs(g.r - r) < 0.02);
    assert.ok(byR(0).arrive > 0.99, 'roll arrives from the photo covering the frame');
    assert.equal(byR(0.3).arrive, 0);
    assert.equal(byR(0.3).active, false);
    assert.equal(byR(0.6).active, true);
    // Ch 09: past the handoff the rear screen holds (r stays at 0.55) while the menu slides over.
    await page.evaluate(
      (y) => scrollTo(0, y),
      Math.round(rollBox.top + 0.8 * (rollBox.height - rollBox.vh)),
    );
    await page.waitForTimeout(350);
    const held = await page.evaluate(() => ({
      r: window.__melodyStage.ending.r,
      menu: document.querySelector('#faq').getBoundingClientRect().top / innerHeight,
    }));
    assert.ok(Math.abs(held.r - 0.55) < 0.01 && held.menu < 0.7, `menu hold ${JSON.stringify(held)}`);
    await page.screenshot({ path: `${folder}/${label}-menu.png` });
    // Roll hold: the centred frame is sharp, the others soft (its photos load lazily).
    await atR(0.3);
    await page.waitForFunction(() => (window.__melodyStage.roll?.planes ?? 0) >= 2, null, {
      timeout: 8000,
    });
    await page.waitForTimeout(600);
    const roll = await page.evaluate(() => window.__melodyStage.roll);
    if (process.env.STAGE_DIAG) console.log(label, roll);
    await page.screenshot({ path: `${folder}/${label}-roll-stage.png` });
    assert.ok(roll.planes >= 2, JSON.stringify(roll));
    assert.ok(roll.biases.includes(0) && roll.biases.some((b) => b > 1), JSON.stringify(roll));
    // Handoff: just after it, the rear screen's picture covers the region the roll was in, and
    // the frame looks the same as just before it (the roll drawn by its planes).
    await atR(0.549);
    const justBefore = await page.screenshot({ path: `${folder}/${label}-handoff-before.png` });
    const handoff = await atR(0.551);
    const justAfter = await page.screenshot({ path: `${folder}/${label}-handoff-after.png` });
    const { lcd, region } = handoff;
    assert.ok(handoff.active, 'rear screen active after the handoff');
    for (const [a, b] of [
      [lcd.left, region.x],
      [lcd.top, region.y],
      [lcd.right, region.x + region.width],
      [lcd.bottom, region.y + region.height],
    ])
      assert.ok(
        Math.abs(a - b) < 3,
        `rear screen ${JSON.stringify(lcd)} vs region ${JSON.stringify(region)}`,
      );
    const seam = await compare(justBefore, justAfter);
    assert.ok(seam.mean < 2, `handoff ΔE00 mean ${seam.mean}`);
    // The end: the hero's turn (150°), mirrored (210°), within 2°.
    const end = byR(1);
    assert.ok(Math.abs(end.yaw - (360 - 150)) < 2, `ending yaw ${end.yaw}`);
    // Reverse: back up into the pull-back gives the same pose.
    const backR = await atR(0.75);
    assert.equal(backR.yaw, byR(0.75).yaw);
    assert.equal(backR.pull, byR(0.75).pull);
    // Ch 07 at rest: camera beside the words; the booking link is clickable above the canvas.
    await page.evaluate(() => document.querySelector('#last').scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${folder}/${label}-last-stage.png` });
    const clickable = await page.evaluate(() => {
      const a = document.querySelector('#last a[href="#contact"]');
      const r = a.getBoundingClientRect();
      // Near its leading edge: in admin preview the draft notice sits over the centre on phones.
      return document.elementFromPoint(r.left + 10, r.top + r.height / 2)?.closest('a') === a;
    });
    assert.ok(clickable, 'closing CTA is covered');
    // Keyboard: a roll link reached after the handoff brings the roll back to its hold.
    await atR(0.8);
    await page.focus('#roll [data-roll-item]:nth-child(2) a');
    await page.waitForTimeout(400);
    const keyedR = await page.evaluate(() => window.__melodyStage.ending.r);
    assert.ok(keyedR >= 0.15 && keyedR <= 0.5, `keyboard focus → roll r ${keyedR}`);
    await page.evaluate(() => document.activeElement.blur());
    // Frame time from the roll's arrival to the closing chapter.
    await atR(0);
    await page.evaluate(() => (window.__melodyStage.hero.frames.length = 0));
    await page.evaluate(
      (span) =>
        new Promise((done) => {
          let n = 0;
          const step = () => (
            scrollBy(0, span / 120),
            ++n < 120 ? requestAnimationFrame(step) : done()
          );
          requestAnimationFrame(step);
        }),
      rollBox.height,
    );
    const endFrames = (await page.evaluate(() => window.__melodyStage.hero.frames)).sort(
      (a, b) => a - b,
    );
    const endP90 = endFrames[Math.floor(endFrames.length * 0.9)] ?? 0;
    if (process.env.STAGE_DIAG) console.log(label, 'ending frames', endFrames.join(' '));
    assert.ok(
      endFrames.length > 60 && endP90 < 20,
      `ending frames ${endFrames.length}, p90 ${endP90}`,
    );
    ok(
      `${label} roll → menu → last: arrives from the photo, focus rack in the hold, rear screen matches the roll's region at the handoff (ΔE00 mean ${seam.mean.toFixed(2)}), holds under the menu, pulls back to yaw ${end.yaw}° (hero 150° mirrored), reverse identical, CTA clickable, keyboard → hold, ${endFrames.length} frames at p90 ${endP90.toFixed(1)} ms`,
    );

    // Frame time while scrolling through the chapter (one step per animation frame).
    await page.evaluate((y) => scrollTo(0, y), chapter.top);
    await page.waitForTimeout(300);
    await page.evaluate(() => (window.__melodyStage.hero.frames.length = 0));
    await page.evaluate(
      (span) =>
        new Promise((done) => {
          let n = 0;
          const step = () => (
            scrollBy(0, span / 90),
            ++n < 90 ? requestAnimationFrame(step) : done()
          );
          requestAnimationFrame(step);
        }),
      chapter.height,
    );
    const frames = (await page.evaluate(() => window.__melodyStage.hero.frames)).sort(
      (a, b) => a - b,
    );
    const p90 = frames[Math.floor(frames.length * 0.9)] ?? 0;
    assert.ok(frames.length > 40 && p90 < 20, `chapter frames ${frames.length}, p90 ${p90}`);

    // Cleanup with the chapter planes included.
    let cleanup = '';
    if (label === 'desktop') {
      await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
      const after = await page.evaluate(() => ({
        disposed: window.__melodyStage.disposed,
        hidden: document.querySelectorAll('img[data-stage-plane]').length,
      }));
      assert.deepEqual(after, { disposed: { geometries: 0, textures: 0 }, hidden: 0 });
      cleanup = ', pagehide → 0 / 0 with DOM photos back';
    }
    assert.deepEqual(errors, []);
    ok(
      `${label} stage: ${frames.length} frames through the chapter at p90 ${p90.toFixed(1)} ms${cleanup}; through q ${states.map((s) => s?.q.toFixed(2)).join(' → ')}; roll focus "${roll.focused}" sharp, others soft`,
    );
    await context.close();
  }

  if (!part('hardening')) return;
  // ---- Phase F: hardening ---------------------------------------------------------------------
  const holdState = (page) =>
    page.evaluate(() => {
      const ring = document.querySelector('[data-ring]');
      return {
        stage: document.documentElement.dataset.stage,
        reason: document.documentElement.dataset.stageReason,
        mounted: document.documentElement.hasAttribute('data-stage-camera'),
        canvas: !!document.querySelector('.stage-canvas'),
        current: ring?.querySelector('[aria-current]')?.getAttribute('href'),
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
  const topOf = (page, id) =>
    page.evaluate((id) => document.querySelector(id).getBoundingClientRect().top, id);

  // Soft snap (STORY-PLAN.md, phase 5): a wheel scroll that stops near a hold settles on it;
  // with reduced motion, or with keyboard focus inside the journey, the page stays put.
  {
    const settle = async (reduced, focus) => {
      const { context, page, errors } = await page$({
        viewport: { width: 1440, height: 900 },
        reducedMotion: reduced ? 'reduce' : 'no-preference',
      });
      // Reduced motion keeps the stage off (and with it the snap); wait for it otherwise.
      if (reduced) await page.waitForTimeout(1500);
      else
        await page.waitForFunction(() => window.__melodyStage?.hero, null, { timeout: 20000 });
      await page.evaluate(() => document.getElementById('verify-no-snap')?.remove());
      if (focus) await page.focus('#roll a');
      const hold = await page.evaluate(() => {
        const r = document.querySelector('#roll').getBoundingClientRect();
        const top = r.top + scrollY;
        const y = Math.round(top + 0.32 * (r.height - innerHeight));
        scrollTo({ top: y - 260, behavior: 'instant' });
        return y;
      });
      await page.mouse.move(700, 450);
      await page.mouse.wheel(0, 160);
      await page.waitForTimeout(1500);
      const y = await page.evaluate(() => scrollY);
      assert.deepEqual(errors, []);
      await context.close();
      return Math.round(y - hold);
    };
    const snapped = await settle(false, false);
    const still = await settle(true, false);
    const keyed = await settle(false, true);
    assert.ok(Math.abs(snapped) <= 2, `snap: ${snapped} px from the roll's hold`);
    assert.ok(Math.abs(still) >= 60, `reduced motion snapped (${still} px)`);
    assert.ok(Math.abs(keyed) >= 60, `keyboard focus snapped (${keyed} px)`);
    ok(
      `soft snap: a wheel stop 100 px short of the roll's hold settles on it (${snapped} px); none with reduced motion (${still} px) or keyboard focus inside (${keyed} px)`,
    );
  }

  // Context loss mid-journey: the stage cleans up, the chapters return to one frame each, the
  // reader stays in the chapter they were in, and every photo is back in the DOM.
  for (const [label, options, id, f] of [
    ['desktop', { viewport: { width: 1440, height: 900 } }, '#sensor', 0.5],
    ['phone', { ...devices['Pixel 7'] }, '#roll', 0.3],
    ['laptop', { viewport: { width: 1366, height: 768 } }, '#glass', 0.61],
  ]) {
    const { context, page, errors } = await page$(options);
    await page.waitForFunction(() => window.__melodyStage?.hero, null, { timeout: 20000 });
    await page.waitForTimeout(1200);
    await scrollToHold(page, id, f);
    await page.waitForTimeout(600);
    const before = await holdState(page);
    assert.equal(before.current, id);
    await page.evaluate(() =>
      document
        .querySelector('.stage-canvas')
        .getContext('webgl2')
        .getExtension('WEBGL_lose_context')
        .loseContext(),
    );
    await page.waitForTimeout(800);
    const after = await holdState(page);
    const top = await topOf(page, id);
    const hidden = await page.evaluate(
      () =>
        [...document.querySelectorAll('[data-photo-theme] img')].filter(
          (img) => img.hasAttribute('data-stage-plane') || getComputedStyle(img).opacity !== '1',
        ).length,
    );
    await page.screenshot({ path: `${folder}/${label}-context-lost.png` });
    assert.deepEqual(
      { ...after, top: top >= 40 && top <= 140 },
      {
        stage: 'off',
        reason: 'context-lost',
        mounted: false,
        canvas: false,
        current: id,
        overflow: after.overflow > 0 ? -1 : after.overflow,
        top: true,
      },
      `${label} after context loss: ${JSON.stringify({ ...after, top })}`,
    );
    assert.equal(hidden, 0, `${hidden} photos still hidden after context loss`);
    assert.deepEqual(errors, []);
    ok(
      `${label} context lost in ${id} at ${f}: stage off and cleaned up, still in ${id} (top ${Math.round(top)} px), photos back, no overflow, no errors`,
    );
    await context.close();
  }

  // The stage arriving late (slow network): three.js held back until the reader is deep in the
  // journey; when the chapters grow to their stage length the reader stays where they were.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addCookies(cookies);
    let release;
    const held = new Promise((done) => (release = done));
    await context.route('**/src/scripts/stage/runtime.ts*', async (route) => {
      await held;
      await route.continue();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(origin + '/admin/preview/?stage=camera', { waitUntil: 'load' });
    // Before the stage: the page is complete and usable (hero photo and booking link).
    const early = await page.evaluate(() => {
      const hero = document.querySelector('#top img');
      return {
        mounted: document.documentElement.hasAttribute('data-stage-camera'),
        hero: !!hero && hero.complete && getComputedStyle(hero).opacity === '1',
        cta: !!document.querySelector('#top a[href="#contact"]'),
      };
    });
    assert.deepEqual(early, { mounted: false, hero: true, cta: true });
    await page.evaluate(() =>
      document.querySelector('#optics').scrollIntoView({ behavior: 'instant' }),
    );
    await page.waitForTimeout(300);
    const top = Math.round(await topOf(page, '#optics'));
    release();
    await page.waitForFunction(() => window.__melodyStage?.hero, null, { timeout: 30000 });
    await page.waitForTimeout(1000);
    const after = await holdState(page);
    const lateTop = Math.round(await topOf(page, '#optics'));
    await page.screenshot({ path: `${folder}/desktop-late-mount.png` });
    assert.equal(after.mounted, true);
    assert.equal(after.current, '#optics');
    assert.ok(Math.abs(lateTop - top) <= 2, `#optics top ${top} → ${lateTop} after a late mount`);
    assert.deepEqual(errors, []);
    ok(
      `late stage (runtime held until the reader reached #optics): page usable before it, #optics stays at ${top} → ${lateTop} px when the chapters grow, no errors`,
    );
    await context.close();
  }

  // 2G: no stage at all; the photographs are the page.
  {
    const context = await browser.newContext({ viewport: { width: 412, height: 839 } });
    await context.addCookies(cookies);
    await context.addInitScript(() =>
      Object.defineProperty(navigator, 'connection', {
        get: () => ({ effectiveType: '2g', saveData: false, addEventListener() {} }),
      }),
    );
    const page = await context.newPage();
    const requested = [];
    page.on('request', (r) => /three|stage\/runtime/.test(r.url()) && requested.push(r.url()));
    await page.goto(origin + '/admin/preview/?stage=camera', { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    const state = await holdState(page);
    assert.deepEqual(
      [state.stage, state.reason, state.canvas, requested.length],
      ['off', 'slow-network', false, 0],
    );
    ok('2G: stage off (slow-network), no three.js requested, no canvas');
    await context.close();
  }

  // The delivered-model path through the whole journey: the stand-in exported as a GLB with the
  // brief's node names, loaded with the dev-only ?stageModel=, every chapter still works.
  const testModel = 'public/stage/__verify-chapters.glb';
  try {
    const { context, page } = await page$(
      { viewport: { width: 1440, height: 900 } },
      '/admin/preview/',
    );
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
    await context.close();
    await mkdir('public/stage', { recursive: true });
    await writeFile(testModel, Buffer.from(glb, 'base64'));
    const run = await page$(
      { viewport: { width: 1440, height: 900 } },
      '/admin/preview/?stage=camera&stageModel=/stage/__verify-chapters.glb',
    );
    const p = run.page;
    await p.waitForFunction(() => window.__melodyStage?.hero, null, { timeout: 20000 });
    assert.equal(await p.evaluate(() => window.__melodyStage.hero.source), 'glb');
    await p.waitForTimeout(1500);
    const visit = async (id, f, read) => {
      await scrollToHold(p, id, f);
      await p.waitForTimeout(450);
      return p.evaluate(read);
    };
    const inside = await visit('#glass', 0.41, () => window.__melodyStage.glass.inside);
    const offer = await visit('#optics', 0.24, () => window.__melodyStage.glass.offers[0]);
    const af = await visit('#beyond', 0.9, () =>
      document.querySelector('.ex-through__still').hasAttribute('data-af'),
    );
    const sensor = await visit('#sensor', 0.7, () =>
      document.querySelector('[data-sensor-still]').hasAttribute('data-af'),
    );
    await p.screenshot({ path: `${folder}/glb-sensor.png` });
    const handoff = await visit('#roll', 0.551, () => ({ ...window.__melodyStage.ending }));
    await p.screenshot({ path: `${folder}/glb-handoff.png` });
    // The pull-back ends as its band (below the menu) reaches the top: the last frame's arrival.
    const end = await visit('#last', 0, () => ({ ...window.__melodyStage.ending }));
    await p.screenshot({ path: `${folder}/glb-ending.png` });
    assert.deepEqual([inside, offer, af, sensor, handoff.active], [true, 1, true, true, true]);
    const { lcd, region } = handoff;
    for (const [a, b] of [
      [lcd.left, region.x],
      [lcd.top, region.y],
      [lcd.right, region.x + region.width],
      [lcd.bottom, region.y + region.height],
    ])
      assert.ok(
        Math.abs(a - b) < 3,
        `GLB rear screen ${JSON.stringify(lcd)} vs ${JSON.stringify(region)}`,
      );
    assert.ok(Math.abs(end.yaw - 210) < 2, `GLB ending yaw ${end.yaw}`);
    await p.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
    assert.deepEqual(await p.evaluate(() => window.__melodyStage.disposed), {
      geometries: 0,
      textures: 0,
    });
    assert.deepEqual(run.errors, []);
    ok(
      `GLB journey: glass inside, offer held, AF on Ch 04/05, rear screen matches the roll region (UVs), yaw ${end.yaw}°, pagehide 0 / 0, no errors`,
    );
    await run.context.close();
  } finally {
    await rm(testModel, { force: true });
  }
}
