import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
const base = process.env.MELODY_PREVIEW_URL ?? 'http://127.0.0.1:4322/';
const publicOrigin = process.env.MELODY_PUBLIC_ORIGIN;
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

try {
  await page.goto(base, {
    waitUntil: 'networkidle',
  });
  await expect(page.locator('body')).not.toHaveText('');
  // Photographs sit on a plain surface: no WebGL background may come back.
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.locator('script:not([src]):not([type="application/json"])')).toHaveCount(0);
  await page
    .locator('#fees')
    .evaluate((element) => element.scrollIntoView({ behavior: 'instant' }));
  await expect(page.locator('.site-header')).toHaveAttribute('data-scrolled', 'true');
  // The full-width header scrolls away; the floating island (64px pill, 24px inset) takes over.
  const island = page.locator('[data-navigation-island]');
  await expect(island).toBeVisible();
  await expect
    .poll(() =>
      island.evaluate((element) => {
        const r = element.getBoundingClientRect();
        return [Math.round(r.width), Math.round(r.height), Math.round(r.top)];
      }),
    )
    .toEqual([1392, 64, 16]);
  await page.screenshot({ path: 'artifacts/visual/production-header.png' });
  for (const path of ['', 'guide/']) {
    await page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
    await expect(page.locator('script:not([src]):not([type="application/json"])')).toHaveCount(0);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Melody/);
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.png');
    if (publicOrigin) {
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        new URL(path, `${publicOrigin}/`).href,
      );
    } else {
      await expect(
        page.locator('link[rel="canonical"], meta[property="og:url"], meta[property="og:image"]'),
      ).toHaveCount(0);
    }
    if (path) {
      await expect(page.locator('.guide-rule')).toHaveCount(5);
      await expect(page.locator('[data-print-guide]')).toBeVisible();
      await expect(page.locator('canvas')).toHaveCount(0);
    }
  }
  for (const path of ['client/login/', 'admin/login/']) {
    const response = await page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
    await expect(page.locator('.p-login')).toBeVisible();
    await expect(page.locator('script:not([src]):not([type="application/json"])')).toHaveCount(0);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex,nofollow',
    );
    expect(response.headers()['cache-control']).toContain('no-store');
    expect(response.headers()['content-security-policy']).toContain("worker-src 'none'");
    expect(response.headers()['x-melody-development']).toBeUndefined();
  }
  const demo = await page.goto(new URL('demo/', base).href, { waitUntil: 'networkidle' });
  await expect(page.locator('.p-demo-banner')).toContainText('Dữ liệu minh họa');
  await expect(page.locator('.p-photo')).toHaveCount(12);
  await expect(page.locator('script:not([src]):not([type="application/json"])')).toHaveCount(0);
  expect(demo.headers()['x-robots-tag']).toContain('noindex');
  await page.locator('.p-favorite-button').first().click();
  await expect(page.locator('.p-favorite-button').first()).toHaveAttribute('aria-pressed', 'true');
  const robots = await page.request.get(new URL('robots.txt', base).href);
  expect(robots.ok()).toBe(true);
  if (publicOrigin) {
    expect(await robots.text()).toContain(`Sitemap: ${publicOrigin}/sitemap.xml`);
    const sitemap = await page.request.get(new URL('sitemap.xml', base).href);
    expect(sitemap.ok()).toBe(true);
    expect(await sitemap.text()).toContain(`${publicOrigin}/guide/`);
  } else {
    expect(await robots.text()).not.toContain('Sitemap:');
    expect((await page.request.get(new URL('sitemap.xml', base).href)).status()).toBe(404);
  }
  expect((await page.request.get(new URL('favicon.png', base).href)).ok()).toBe(true);
  console.log(
    JSON.stringify(
      {
        page: 'rendered',
        inlineScripts: 0,
        contentSecurityPolicy: 'passed',
        dynamicIsland: 'passed',
        guideAndMetadata: 'passed',
        domain: publicOrigin ?? 'intentionally blank',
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
