import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  reducedMotion: 'no-preference',
});
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
try {
  await page.goto(process.env.MELODY_VERIFY_URL ?? 'http://127.0.0.1:4321/', {
    waitUntil: 'networkidle',
  });
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'full');
  await expect(page.locator('#top')).toHaveAttribute('data-active', 'true');
  await expect(page.locator('.site-header')).toHaveAttribute('data-scrolled', 'false');
  const headingSelection = await page
    .locator('h1')
    .evaluate((heading) => getComputedStyle(heading).userSelect);
  expect(headingSelection).toBe('none');
  const light = page.locator('#top .ambient-light--a');
  const hexa = page.locator('#top .hexa-flow');
  expect(await hexa.evaluate((el) => getComputedStyle(el).animationPlayState)).toBe('running');
  const initialGradient = await hexa.evaluate((el) => getComputedStyle(el).backgroundPosition);
  await expect
    .poll(() => hexa.evaluate((el) => getComputedStyle(el).backgroundPosition))
    .not.toBe(initialGradient);
  expect(await light.evaluate((el) => getComputedStyle(el).animationPlayState)).toBe('running');
  const initial = await light.evaluate((el) => getComputedStyle(el).transform);
  await expect.poll(() => light.evaluate((el) => getComputedStyle(el).transform)).not.toBe(initial);
  await page.mouse.move(1250, 550);
  await expect
    .poll(() =>
      page
        .locator('.hero-scene')
        .evaluate((el) => parseFloat(el.style.getPropertyValue('--parallax-x'))),
    )
    .toBeGreaterThan(0);
  const offset = await page
    .locator('.hero-scene')
    .evaluate((el) =>
      [el.style.getPropertyValue('--parallax-x'), el.style.getPropertyValue('--parallax-y')].map(
        parseFloat,
      ),
    );
  expect(offset.every((value) => Math.abs(value) <= 8)).toBe(true);
  // Emulate the document visibility signal; headless tabs do not reliably become hidden.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('html')).toHaveAttribute('data-page-visible', 'false');
  expect(await hexa.evaluate((el) => getComputedStyle(el).animationPlayState)).toBe('paused');
  expect(await light.evaluate((el) => getComputedStyle(el).animationPlayState)).toBe('paused');
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('html')).toHaveAttribute('data-page-visible', 'true');
  await page.locator('#process').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
  await expect(page.locator('.site-header')).toHaveAttribute('data-scrolled', 'true');
  await expect
    .poll(() =>
      page.locator('.site-header').evaluate((element) => element.getBoundingClientRect().width),
    )
    .toBeLessThan(1400);
  const island = await page.locator('.site-header').evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      width: rect.width,
      viewport: innerWidth,
      top: Math.round(rect.top),
      radius: Number.parseFloat(getComputedStyle(element).borderRadius),
    };
  });
  expect(island.width).toBeLessThan(island.viewport);
  expect(island.top).toBeGreaterThan(0);
  expect(island.radius).toBeGreaterThan(20);
  await expect(page.locator('#top')).toHaveAttribute('data-active', 'false');
  expect(await hexa.evaluate((el) => getComputedStyle(el).animationPlayState)).toBe('paused');
  expect(await light.evaluate((el) => getComputedStyle(el).animationPlayState)).toBe('paused');
  await expect.poll(() => page.locator('.workflow-item.is-reached').count()).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  expect(await hexa.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  expect(await light.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  await expect.poll(() => page.locator('.workflow-item.is-reached').count()).toBe(5);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#top').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
  await page.mouse.move(350, 450);
  expect(
    await page.locator('.hero-scene').evaluate((el) => el.style.getPropertyValue('--parallax-x')),
  ).toBe('0px');
  console.log(
    JSON.stringify(
      {
        animatedBackground: 'passed',
        hexaGradientLoop: 'passed',
        offscreenPause: 'passed',
        simulatedVisibilityPause: 'passed',
        reducedMotion: 'passed',
        parallaxBound: '8px',
        dynamicIsland: 'passed',
        protectedBrandCopy: 'passed',
        errors,
      },
      null,
      2,
    ),
  );
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
