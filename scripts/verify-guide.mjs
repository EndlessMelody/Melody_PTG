import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const browser = await chromium.launch({ headless: true });
const baseUrl = process.env.MELODY_VERIFY_URL ?? 'http://127.0.0.1:4321/';
const errors = [];
await mkdir('artifacts/visual', { recursive: true });
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: 'reduce',
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `artifacts/visual/guide-hero-${width}.png` });
    // Exhibition hero: the photograph, or the three-step guide when no photo is published.
    await expect(page.locator('.ex-hero__photo')).toBeVisible();
    const protocolLink = page.locator('#top a[href="#protocol"]:visible').first();
    if (await protocolLink.count()) await protocolLink.click();
    else await page.locator('#protocol').scrollIntoViewIfNeeded();
    const search = page.getByRole('searchbox');
    await search.fill('doi lich');
    await expect(page.locator('.rules-accordion details:visible')).toHaveCount(2);
    await expect(page.locator('#rule-booking')).toHaveAttribute('open', '');
    await expect(page.locator('[data-rules-status]')).toContainText('điều khoản phù hợp');
    await search.fill('quyen rieng tu');
    await expect(page.locator('#rule-delivery')).toBeVisible();
    await expect(page.locator('.rules-accordion details:visible')).toHaveCount(1);
    await search.fill('xyz-no-match');
    await expect(page.locator('[data-rules-empty]')).toBeVisible();
    await expect(page.locator('.rules-accordion details:visible')).toHaveCount(0);
    await page.locator('[data-clear-rules]').click();
    await expect(search).toBeFocused();
    await expect(page.locator('.rules-accordion details:visible')).toHaveCount(5);
    await expect(page.locator('.rule-list li:visible')).toHaveCount(0);
    await page.locator('[data-expand-rules]').click();
    await expect(page.locator('.rules-accordion details[open]')).toHaveCount(5);
    await search.fill('coc');
    await page.locator('[data-clear-rules]').click();
    await expect(page.locator('.rules-accordion details[open]')).toHaveCount(5);
    await page.locator('[data-expand-rules]').click();
    await expect(page.locator('.rules-accordion details[open]')).toHaveCount(0);
    if (width === 1440) {
      await page.locator('[data-expand-rules]').click();
      await page
        .locator('.protocol-layout')
        .evaluate((el) =>
          scrollTo({ top: scrollY + el.getBoundingClientRect().top + 300, behavior: 'instant' }),
        );
      await expect(page.locator('#protocol [data-sticky-panel]')).toHaveClass(/has-long-track/);
      await expect
        .poll(() =>
          page.locator('#protocol [data-sticky-panel]').evaluate((el) => {
            const rect = el.getBoundingClientRect();
            const headerBottom = Math.max(
              68,
              document.querySelector('.site-header').getBoundingClientRect().bottom,
            );
            return Math.abs(rect.top + rect.height / 2 - (innerHeight + headerBottom) / 2);
          }),
        )
        .toBeLessThan(3);
    }
    for (const [topic, count] of [
      ['prepare', 6],
      ['photos', 5],
      ['delivery', 4],
    ]) {
      await page.locator(`[data-faq-topic="${topic}"]`).click();
      await expect(page.locator('.faq-accordion details:visible')).toHaveCount(Number(count));
      await page.locator('.faq-accordion summary:visible').last().click();
      await expect(page.locator('.faq-accordion details[open]:visible')).toHaveCount(1);
    }
    await page.goto(`${baseUrl}#rule-delivery`, { waitUntil: 'networkidle' });
    await expect(page.locator('#rule-delivery')).toHaveAttribute('open', '');
    await expect(page.locator('#rule-delivery summary')).toBeFocused();
    const summaryTop = await page
      .locator('#rule-delivery summary')
      .evaluate((el) => el.getBoundingClientRect().top);
    expect(summaryTop).toBeGreaterThan(68);

    if (width < 1024) await page.locator('[data-price-mode="outdoor"]').click();
    await page.locator('[data-booking-mode="outdoor"]').click();
    await expect(page.locator('#booking-mode')).toHaveValue('outdoor');
    await expect(page.locator('#booking-message')).toHaveValue(/600K/);
    await page.getByLabel('Số người', { exact: true }).selectOption('1');
    await expect(page.locator('#booking-message')).toHaveValue(/1\.000K/);
    await page.locator('[data-brief-next]').click();
    await page.locator('#booking-concept').fill('Một concept ngoài trời');
    await page.locator('#booking-date').fill('Cuối tuần, buổi chiều');
    await expect(page.locator('#booking-message')).toHaveValue(/Một concept ngoài trời/);
    await page.locator('[data-copy-brief]').click();
    await expect(page.locator('[data-brief-status]')).toContainText('Đã sao chép');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain('Cuối tuần, buổi chiều');
    expect(copied).toContain('1.000K');
    await expect(
      page.getByRole('dialog').getByRole('link', { name: 'Nhắn qua Facebook' }),
    ).toHaveAttribute('href', 'https://www.facebook.com/Endless.Melody');
    await page.evaluate(() =>
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: () => Promise.reject(new Error('Denied')),
      }),
    );
    await page.locator('[data-copy-brief]').click();
    await expect(page.locator('[data-brief-status]')).toContainText('tin nhắn đã chọn');
    await expect(page.locator('#booking-message')).toBeFocused();
    expect(
      await page.locator('#booking-message').evaluate((el) => {
        const field = /** @type {HTMLTextAreaElement} */ (el);
        return field.selectionEnd - field.selectionStart;
      }),
    ).toBeGreaterThan(50);
    await page.locator('[data-booking-close]').click();

    if (width === 390) {
      await page.locator('.site-header').getByRole('button', { name: 'Mở menu' }).click();
      await expect(page.locator('[data-menu-close]')).toBeFocused();
      const lastMenuControl = page
        .locator('.mobile-menu button:not(:disabled):not([hidden]), .mobile-menu a[href]')
        .last();
      await lastMenuControl.focus();
      await page.keyboard.press('Tab');
      await expect(page.locator('[data-menu-close]')).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(lastMenuControl).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(page.locator('.site-header .menu-toggle')).toBeFocused();
      await page.locator('.site-header .menu-toggle').click();
      await page.locator('.mobile-menu a[href="#process"]').click();
      await expect(page.locator('#mobile-menu')).not.toHaveAttribute('open', '');
      await expect(page.locator('#process')).toBeFocused();
      await expect(page).toHaveURL(/#process$/);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    await context.close();
  }
  const noJs = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  await noJs.goto(baseUrl);
  await expect(noJs.locator('[data-rules-tools]')).toBeHidden();
  await noJs.locator('#rule-booking summary').click();
  await expect(noJs.locator('#rule-booking')).toHaveAttribute('open', '');
  await expect(noJs.locator('#booking-message')).toHaveValue(/Chào Melody/);
  await expect(
    noJs.locator('#contact').getByRole('link', { name: 'Nhắn qua Facebook' }),
  ).toBeVisible();
  await noJs.close();
  expect(errors).toEqual([]);
  console.log(
    JSON.stringify(
      {
        search: 'passed',
        deepLinks: 'passed',
        bookingBrief: 'passed',
        clipboardAndFallback: 'passed',
        keyboard: 'passed',
        noJavaScript: 'passed',
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
