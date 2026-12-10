import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({ headless: true });
const baseUrl = process.env.MELODY_VERIFY_URL ?? 'http://127.0.0.1:4321/';
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.addInitScript(() => {
  window.__fiberDraws = 0;
  const draw = WebGL2RenderingContext.prototype.drawArrays;
  WebGL2RenderingContext.prototype.drawArrays = function (...args) {
    window.__fiberDraws++;
    return draw.apply(this, args);
  };
});
try {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  const fibers = page.locator('.ghost-fibers-container');
  const lens = page.locator('#top .lens-satellite');
  await expect(fibers).toHaveAttribute('data-renderer', 'webgl');
  await expect(fibers).toHaveAttribute('data-animating', 'true');
  await expect(page.locator('#ghost-background canvas')).toHaveCount(1);
  const draws = await page.evaluate(() => window.__fiberDraws);
  await page.waitForTimeout(600);
  const frames = (await page.evaluate(() => window.__fiberDraws)) - draws;
  expect(frames).toBeGreaterThan(1);
  expect(frames).toBeLessThanOrEqual(21);
  expect(await lens.evaluate((el) => getComputedStyle(el).animationPlayState)).toBe('running');
  await page.mouse.move(1250, 550);
  await expect
    .poll(() =>
      page
        .locator('.hero-scene')
        .evaluate((el) => parseFloat(el.style.getPropertyValue('--parallax-x'))),
    )
    .toBeGreaterThan(0);
  const offsets = await page
    .locator('.hero-scene')
    .evaluate((el) =>
      ['--parallax-x', '--parallax-y'].map((key) => parseFloat(el.style.getPropertyValue(key))),
    );
  expect(offsets.every((value) => Math.abs(value) <= 8)).toBe(true);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(fibers).toHaveAttribute('data-animating', 'false');
  expect(await lens.evaluate((el) => getComputedStyle(el).animationPlayState)).toBe('paused');
  const pausedDraws = await page.evaluate(() => window.__fiberDraws);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__fiberDraws)).toBe(pausedDraws);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(fibers).toHaveAttribute('data-animating', 'true');
  const rule = page.locator('#rule-booking summary');
  await rule.click();
  await page.waitForTimeout(280);
  expect(await rule.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(80);
  await rule.click();
  await page.waitForTimeout(50);
  await rule.click();
  await page.waitForTimeout(280);
  await expect(page.locator('#rule-booking')).toHaveAttribute('open', '');
  expect(
    await page
      .locator('#rule-booking .accordion-body')
      .evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBeLessThanOrEqual(1);
  await page.locator('#process').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
  await expect(page.locator('.site-header')).toHaveAttribute('data-scrolled', 'true');
  await expect
    .poll(() => page.locator('.site-header').evaluate((el) => el.getBoundingClientRect().width))
    .toBe(1440);
  expect(
    await page.locator('.site-header').evaluate((el) => Math.round(el.getBoundingClientRect().top)),
  ).toBeLessThan(0);
  await expect(page.locator('[data-navigation-island]')).toBeVisible();
  // Dynamic island: 30% of the viewport, growing only as far as its icon row needs.
  const islandWidth = (await page.locator('[data-navigation-island]').boundingBox()).width;
  expect(islandWidth).toBeGreaterThanOrEqual(Math.floor(1440 * 0.3) - 20);
  expect(islandWidth).toBeLessThan(1440 * 0.5);
  expect(
    await page
      .locator('[data-navigation-island]')
      .evaluate((el) => parseFloat(getComputedStyle(el).borderRadius)),
  ).toBeGreaterThan(100);
  await expect(page.locator('#top')).toHaveAttribute('data-active', 'false');
  expect(await lens.evaluate((el) => getComputedStyle(el).animationPlayState)).toBe('paused');
  await expect.poll(() => page.locator('.workflow-item.is-reached').count()).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(fibers).toHaveAttribute('data-animating', 'false');
  expect(await lens.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  await page.setViewportSize({ width: 3840, height: 2160 });
  await expect
    .poll(() => page.locator('#ghost-background canvas').evaluate((el) => el.width * el.height))
    .toBeLessThanOrEqual(1_600_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#top').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
  await page.mouse.move(350, 450);
  expect(
    await page.locator('.hero-scene').evaluate((el) => el.style.getPropertyValue('--parallax-x')),
  ).toBe('0px');
  await expect(page.locator('#ghost-background canvas')).toHaveCount(1);
  await page
    .locator('#ghost-background canvas')
    .evaluate((el) => el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await expect(fibers).toHaveAttribute('data-renderer', 'fallback');
  await expect(fibers).toHaveAttribute('data-animating', 'false');
  const fallback = await browser.newPage();
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : original.call(this, type, ...args);
    };
  });
  await fallback.goto(baseUrl);
  await expect(fallback.locator('.ghost-fibers-container')).toHaveAttribute(
    'data-renderer',
    'fallback',
  );
  await expect(fallback.locator('.hero-actions a').first()).toBeVisible();
  await fallback.close();
  expect(errors).toEqual([]);
  console.log(
    JSON.stringify(
      {
        ghostFibers: 'WebGL rendered',
        fpsCap: 'passed',
        visibilityPause: 'passed',
        reducedMotion: 'passed',
        maxPixels: 1_600_000,
        dynamicIsland: 'passed',
        mobileParallax: 'disabled',
        contextLossAndNoWebGL: 'passed',
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
