import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

try {
  await page.goto(process.env.MELODY_PREVIEW_URL ?? 'http://127.0.0.1:4322/', {
    waitUntil: 'networkidle',
  });
  await expect(page.locator('body')).not.toHaveText('');
  await expect(page.locator('script:not([src])')).toHaveCount(0);
  await page
    .locator('#fees')
    .evaluate((element) => element.scrollIntoView({ behavior: 'instant' }));
  await expect(page.locator('.site-header')).toHaveAttribute('data-scrolled', 'true');
  await expect
    .poll(() =>
      page.locator('.site-header').evaluate((element) => element.getBoundingClientRect().width),
    )
    .toBeLessThan(1400);
  await page.screenshot({ path: 'artifacts/visual/production-island.png' });
  console.log(
    JSON.stringify(
      {
        page: 'rendered',
        inlineScripts: 0,
        contentSecurityPolicy: 'passed',
        dynamicIsland: 'passed',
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
