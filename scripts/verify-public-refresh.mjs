import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const origin = new URL(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4321').origin;
const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: 'reduce' });
const errors = [];
context.on('page', (page) => {
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
});
const page = await context.newPage();
await mkdir('artifacts/public-refresh', { recursive: true });
const geometry = [];
try {
  for (const width of [320, 375, 768, 1024, 1280, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const language of ['vi', 'en']) {
      await page.goto(origin + (language === 'en' ? '/en/' : '/'), { waitUntil: 'networkidle' });
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      const header = await page.locator('.site-header').evaluate((el) => ({
        width: el.clientWidth,
        scroll: el.scrollWidth,
        position: getComputedStyle(el).position,
      }));
      assert.equal(header.position, 'relative');
      assert.ok(
        header.scroll <= header.width + 1,
        `${width}/${language}: header overflow ${JSON.stringify(header)}`,
      );
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        `${width}/${language}: page overflow`,
      );
      if (width >= 1024) {
        await expect(page.locator('.site-header .desktop-nav')).toBeVisible();
        for (const link of await page.locator('.site-header .desktop-nav a').all()) {
          await expect(link).toBeVisible();
          const bounds = await link.boundingBox();
          assert.ok(bounds.width >= 44 && bounds.height >= 44);
        }
      }
      await expect(page.locator('[data-navigation-island]')).toBeHidden();
      await page.locator('#fees').scrollIntoViewIfNeeded();
      await expect(page.locator('[data-navigation-island]')).toBeVisible();
      const islandWidth = (await page.locator('[data-navigation-island]').boundingBox()).width;
      // Dynamic island: 30% of the viewport, growing only as far as its icon row needs.
      assert.ok(islandWidth >= Math.floor(width * 0.3) - 20, `${width}: island narrower than 30%`);
      assert.ok(islandWidth <= Math.max(width * 0.3, 600) + 1, `${width}: island too wide`);
      assert.ok(islandWidth <= width - 24, `${width}: island wider than the viewport`);
      const island = page.locator('[data-navigation-island]');
      const islandGeometry = await island.evaluate((el) => ({
        width: el.clientWidth,
        scroll: el.scrollWidth,
        radius: parseFloat(getComputedStyle(el).borderRadius),
      }));
      assert.ok(
        islandGeometry.scroll <= islandGeometry.width + 1,
        `${width}/${language}: island overflow`,
      );
      assert.ok(islandGeometry.radius > 100);
      assert.equal(await page.locator('[data-island-toggle], #island-navigation').count(), 0);
      if (width >= 1024) {
        await expect(island.locator('.desktop-nav')).toBeVisible();
        await expect(island.locator('.desktop-nav a')).toHaveCount(6);
      } else {
        await island.locator('.menu-toggle').click();
        await expect(page.locator('#mobile-menu')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#mobile-menu')).toBeHidden();
        await expect(island.locator('.menu-toggle')).toBeFocused();
      }
      geometry.push({ width, language, header, islandWidth });
      if (width === 375 || width === 1366)
        await page.screenshot({
          path: `artifacts/public-refresh/chooser-${language}-${width}.png`,
        });
    }
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(origin + '/');
  await page.locator('[name=chooser-mode][value=studio]').check();
  await page.locator('[name=chooser-people][value="1"]').check();
  await expect(page.locator('[data-chooser-price]')).toContainText('800.000');
  await page.locator('[data-chooser-book]').click();
  await expect(page.locator('[data-booking-drawer]')).toBeVisible();
  await expect(page.locator('#booking-mode')).toHaveValue('studio');
  await page.locator('[data-brief-next]').click();
  await page.locator('#booking-concept').fill('A forest story');
  await page.locator('[data-brief-next]').click();
  await page.locator('#booking-name').fill('Language test');
  await page.locator('[data-booking-close]').click();
  await page.locator('.site-header [data-language-switch]').click();
  await page.waitForURL('**/en/');
  await expect(page.locator('[name=chooser-mode][value=studio]')).toBeChecked();
  await expect(page.locator('[name=chooser-people][value="1"]')).toBeChecked();
  await page.locator('.site-header .header-cta .button').click();
  await expect(page.locator('#booking-name')).toHaveValue('Language test');
  await expect(page.locator('#booking-concept')).toHaveValue('A forest story');
  await expect(page.locator('[data-brief-review]')).toContainText('Includes');
  await page.locator('[data-booking-close]').click();
  for (const route of ['/en/', '/en/about/', '/en/sample/', '/en/guide/', '/en/demo/']) {
    await page.goto(origin + route, { waitUntil: 'networkidle' });
    const text = await page.locator('body').innerText();
    assert.equal(text.split('\n').filter((line) => /[à-ỹÀ-ỸđĐ]/u.test(line)).length, 0, route);
  }
  await page
    .locator('.p-photo')
    .first()
    .getByRole('button', { name: '♡ Favorite', exact: true })
    .click();
  await page.getByRole('button', { name: 'Favorites', exact: true }).click();
  await expect(page.locator('.p-photo')).toHaveCount(1);
  await page.getByRole('button', { name: 'View demo 1' }).click();
  await expect(page.getByText('Demo notes', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  const audits = [];
  for (const route of ['/', '/en/', '/en/sample/']) {
    await page.goto(origin + route, { waitUntil: 'networkidle' });
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    audits.push({
      route,
      violations: result.violations.map((v) => ({
        id: v.id,
        targets: v.nodes.map((n) => n.target),
      })),
    });
  }
  assert.ok(
    audits.every((a) => a.violations.length === 0),
    JSON.stringify(audits),
  );
  await context.close();
  const motion = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const full = await motion.newPage();
  await full.goto(origin + '/');
  await full.locator('[name=chooser-mode][value=outdoor]').check();
  await expect(full.locator('[data-chooser-price]')).toContainText('600.000');
  assert.ok(
    await full
      .locator('.chooser-indicator')
      .first()
      .evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration) > 0),
  );
  for (const mode of ['studio', 'fes', 'outdoor'])
    await full.locator(`[name=chooser-mode][value=${mode}]`).check();
  await expect(full.locator('[name=chooser-mode][value=outdoor]')).toBeChecked();
  await motion.close();
  assert.deepEqual(errors, []);
  await writeFile(
    'artifacts/public-refresh/report.json',
    JSON.stringify({ geometry, audits, errors }, null, 2),
  );
  console.log(
    'Public refresh passed: responsive navigation, island, package selection, language drafts, English demo, reduced motion, and accessibility.',
  );
} finally {
  await browser.close();
}
