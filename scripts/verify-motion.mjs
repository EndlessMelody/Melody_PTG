import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({ headless: true });
const baseUrl = process.env.MELODY_VERIFY_URL ?? 'http://127.0.0.1:4321/';
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
try {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  const lens = page.locator('#about .lens-satellite');
  // Photographs sit on a plain surface: no animated WebGL background, and the hero photograph
  // stays still (no parallax layers).
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.locator('#top [data-parallax-layer]')).toHaveCount(0);
  await page.mouse.move(1250, 550);
  expect(await page.locator('#top').evaluate((el) => el.getAttribute('style') || '')).not.toContain(
    'parallax',
  );
  await page.locator('#about').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
  await expect(page.locator('#about')).toHaveAttribute('data-active', 'true');
  await expect
    .poll(() => lens.evaluate((el) => getComputedStyle(el).animationPlayState))
    .toBe('running');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await lens.evaluate((el) => getComputedStyle(el).animationPlayState)).toBe('paused');
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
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
  expect((await page.locator('[data-navigation-island]').boundingBox()).width).toBe(1392);
  expect(
    await page
      .locator('[data-navigation-island]')
      .evaluate((el) => parseFloat(getComputedStyle(el).borderRadius)),
  ).toBeGreaterThan(100);
  await expect(page.locator('#about')).toHaveAttribute('data-active', 'false');
  expect(await lens.evaluate((el) => getComputedStyle(el).animationPlayState)).toBe('paused');
  await expect.poll(() => page.locator('.workflow-item.is-reached').count()).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await lens.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#top').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
  await expect(page.locator('#hero-title')).toBeInViewport();
  expect(errors).toEqual([]);
  console.log(
    JSON.stringify(
      {
        visibilityPause: 'passed',
        reducedMotion: 'passed',
        dynamicIsland: 'passed',
        heroStill: 'passed',
        noCanvas: 'passed',
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
