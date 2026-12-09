// Performance profile of the home story (not a pass/fail check): load cost, then a constant-speed
// scroll through every chapter while recording frame intervals, long animation frames (with the
// scripts that caused them) and Chrome's own script/layout/style time per chapter.
//   node --env-file=.env.local scripts/perf-journey.mjs [origin] [phone|desktop] [cpu-slowdown]
// Defaults: the local production preview (pnpm preview, port 4322), phone, 4× CPU slowdown.
// Uses the admin session in .melody-local/verify-admin-state.json to see the draft's photos.
import { chromium, devices } from '@playwright/test';
import { existsSync } from 'node:fs';

const [origin = 'http://127.0.0.1:4322', size = 'phone', slow = '4'] = process.argv.slice(2);
const gpuArgs =
  process.platform === 'win32'
    ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--enable-gpu', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: gpuArgs });
const state = '.melody-local/verify-admin-state.json';
// Refresh the admin session if it has expired (run with --env-file=.env.local for this).
if (process.env.MELODY_ADMIN_EMAIL) {
  const admin = await browser.newContext(existsSync(state) ? { storageState: state } : {});
  if ((await admin.request.get(origin + '/api/admin/data')).status() !== 200) {
    const r = await admin.request.post(origin + '/api/admin/login', {
      headers: { Origin: origin },
      data: { email: process.env.MELODY_ADMIN_EMAIL, password: process.env.MELODY_DEV_PASSWORD },
    });
    if (r.ok()) await admin.storageState({ path: state });
  }
  await admin.close();
}
const context = await browser.newContext({
  ...(size === 'phone' ? devices['Pixel 7'] : { viewport: { width: 1440, height: 900 } }),
  storageState: existsSync(state) ? state : undefined,
});
// Snap would settle the scripted scroll; the profile measures the scroll itself.
await context.addInitScript(() => {
  addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent = 'html { scroll-snap-type: none !important; }';
    document.head.append(s);
  });
  window.__loaf = [];
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        window.__loaf.push({
          start: e.startTime,
          y: Math.round(scrollY),
          duration: e.duration,
          blocking: e.blockingDuration,
          render: e.renderStart ? e.startTime + e.duration - e.renderStart : 0,
          style: e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0,
          scripts: e.scripts.map((s) => ({
            src: `${(s.sourceURL || '').split('/').pop()}:${s.sourceFunctionName || s.invoker}`,
            duration: s.duration,
            layout: s.forcedStyleAndLayoutDuration,
          })),
        });
    }).observe({ type: 'long-animation-frame', buffered: true });
  } catch {}
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send('Performance.enable');
if (Number(slow) > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
const bytes = { js: 0, css: 0, img: 0, other: 0 };
page.on('response', async (r) => {
  const type = r.request().resourceType();
  const len = Number((await r.headerValue('content-length').catch(() => null)) ?? 0);
  const body = len || (await r.body().catch(() => Buffer.alloc(0))).length;
  if (type === 'script') bytes.js += body;
  else if (type === 'stylesheet') bytes.css += body;
  else if (type === 'image') bytes.img += body;
  else bytes.other += body;
});
const path = existsSync(state) ? '/admin/preview/?stage=camera&intro=off' : '/?intro=off';
const t0 = Date.now();
await page.goto(origin + path, { waitUntil: 'load' });
const loadMs = Date.now() - t0;
await page.waitForTimeout(4000);
const vitals = await page.evaluate(() => {
  const paint = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
  const lcp = performance.getEntriesByType('largest-contentful-paint').at(-1)?.startTime ?? 0;
  const tbt = performance
    .getEntriesByType('longtask')
    .reduce((s, t) => s + Math.max(0, t.duration - 50), 0);
  return { fcp: Math.round(paint), lcp: Math.round(lcp), stage: !!window.__melodyStage?.hero };
});
const kb = (n) => `${Math.round(n / 1024)} KB`;
console.log(
  `${size} ×${slow} CPU · load ${loadMs} ms · FCP ${vitals.fcp} ms · LCP ${vitals.lcp} ms · stage ${vitals.stage} · JS ${kb(bytes.js)} · CSS ${kb(bytes.css)} · img ${kb(bytes.img)}`,
);

// The chapters in page order (top of each), to attribute frames to the chapter on screen.
const marks = await page.evaluate(() =>
  [...document.querySelectorAll('main > section[id], main > div[data-stage-pullback]')].map(
    (el) => ({ id: el.id || 'band', top: el.getBoundingClientRect().top + scrollY }),
  ),
);
const metrics = async () =>
  Object.fromEntries(
    (await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]),
  );
await page.evaluate(() => {
  scrollTo({ top: 0, behavior: 'instant' });
  window.__loaf.length = 0;
});
await page.waitForTimeout(800);
// Scroll at a steady reading speed: 1.2 viewports a second, one step per animation frame.
const rows = [];
const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
let at = 0;
for (const [i, mark] of marks.entries()) {
  const end = Math.min(total, marks[i + 1]?.top ?? total);
  if (end <= at) continue;
  const before = await metrics();
  const frames = await page.evaluate(
    ([from, to]) =>
      new Promise((done) => {
        const step = (innerHeight * 1.2) / 60;
        const out = [];
        let last = performance.now();
        let y = from;
        const tick = (now) => {
          out.push(now - last);
          last = now;
          y = Math.min(to, y + step);
          scrollTo({ top: y, behavior: 'instant' });
          if (y < to) requestAnimationFrame(tick);
          else done(out.slice(1));
        };
        scrollTo({ top: from, behavior: 'instant' });
        requestAnimationFrame((now) => ((last = now), requestAnimationFrame(tick)));
      }),
    [at, end],
  );
  const after = await metrics();
  at = end;
  if (frames.length < 5) continue;
  const sorted = [...frames].sort((a, b) => a - b);
  const d = (k) => ((after[k] - before[k]) * 1000) / frames.length;
  rows.push({
    chapter: mark.id,
    frames: frames.length,
    p50: sorted[Math.floor(sorted.length * 0.5)].toFixed(1),
    p90: sorted[Math.floor(sorted.length * 0.9)].toFixed(1),
    jank: frames.filter((f) => f > 25).length,
    'script/f': d('ScriptDuration').toFixed(2),
    'layout/f': d('LayoutDuration').toFixed(2),
    'style/f': d('RecalcStyleDuration').toFixed(2),
    'layouts/f': ((after.LayoutCount - before.LayoutCount) / frames.length).toFixed(2),
  });
}
console.table(rows);
// Long animation frames: which scripts were in them.
const loaf = await page.evaluate(() => window.__loaf);
const by = new Map();
for (const f of loaf)
  for (const s of f.scripts) {
    const e = by.get(s.src) ?? { src: s.src, frames: 0, ms: 0, forcedLayout: 0 };
    e.frames++;
    e.ms += s.duration;
    e.forcedLayout += s.layout;
    by.set(s.src, e);
  }
console.log(
  `long animation frames: ${loaf.length}, mean ${(loaf.reduce((s, f) => s + f.duration, 0) / Math.max(1, loaf.length)).toFixed(0)} ms, style+layout share ${(
    loaf.reduce((s, f) => s + f.style, 0) /
    Math.max(
      1,
      loaf.reduce((s, f) => s + f.duration, 0),
    )
  ).toFixed(2)}`,
);
console.table(
  [...by.values()]
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 12)
    .map((e) => ({ ...e, ms: Math.round(e.ms), forcedLayout: Math.round(e.forcedLayout) })),
);
const where = (y) => [...marks].reverse().find((m) => m.top <= y + 400)?.id ?? 'top';
console.log(
  'longest frames:',
  [...loaf]
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 8)
    .map(
      (f) =>
        `${Math.round(f.duration)}ms@${where(f.y)} [render ${Math.round(f.render)} style ${Math.round(f.style)}; ${f.scripts.map((x) => `${x.src} ${Math.round(x.duration)}`).join(', ')}]`,
    )
    .join('\n  '),
);
await browser.close();
