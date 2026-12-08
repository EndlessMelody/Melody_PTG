import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const base = new URL(process.env.MELODY_VERIFY_URL ?? 'http://127.0.0.1:4321/').href;
const browser = await chromium.launch();
const errors = [];
await mkdir('artifacts/visual', { recursive: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base, { waitUntil: 'networkidle' });
  await expect(page.locator('#hero-title')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'artifacts/visual/upgrade-hero-desktop.png' });
  for (const id of ['fees', 'protocol', 'process', 'faq']) {
    await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
    await expect(page.locator(`.site-header .desktop-nav a[href="#${id}"]`)).toHaveAttribute(
      'aria-current',
      'location',
    );
  }

  // Both choices must survive the handoff, including when a different pair was selected before.
  for (const mode of ['fes', 'studio', 'outdoor']) {
    for (const people of ['1', '0']) {
      const packageLink = page.locator(
        `.package-row[data-package-link="${mode}"][data-package-people="${people}"]`,
      );
      const price = await packageLink.locator('strong').innerText();
      await packageLink.click();
      await expect(page.locator('#booking-mode')).toHaveValue(mode);
      await expect(page.locator('#booking-people')).toHaveValue(people);
      await expect(page.locator('#booking-message')).toHaveValue(
        new RegExp(price.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
      );
      await page.locator('[data-booking-close]').click();
    }
  }
  await page.locator('[data-brief-next]').click();
  await page.locator('#booking-location').fill('Quận 3, TP. Hồ Chí Minh');
  await expect(page.locator('#booking-message')).toHaveValue(/Quận 3/);
  await page.locator('[data-copy-brief]').click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Quận 3');

  await page.locator('.pricing-comparison > summary').click();
  await expect(page.locator('.pricing-comparison table')).toBeVisible();
  const expectedPolicies = await page.locator('.rule-list li').allTextContents();
  const expectedQuestions = await page.locator('.faq-accordion summary strong').allTextContents();
  await page.locator('.checklist-notes > summary').click();
  await page.locator('[data-checklist-item="0"]').check();
  await page.locator('[data-checklist-item="3"]').check();
  await expect(page.locator('[data-checklist-status]')).toHaveText('2 / 5 đã chuẩn bị');
  await page.locator('[data-checklist-reset]').click();
  await expect(page.locator('[data-checklist-item]:checked')).toHaveCount(0);
  await expect(page.locator('[data-checklist-status]')).toHaveText('0 / 5 đã chuẩn bị');

  await page.goto(`${base}?source=private#rule-delivery`, { waitUntil: 'networkidle' });
  const copy = page.locator('#rule-delivery [data-copy-rule]');
  await copy.click();
  const shared = await page.evaluate(() => navigator.clipboard.readText());
  expect(shared).toBe(`${base}#rule-delivery`);
  await page.evaluate(() =>
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: () => Promise.reject(new Error('Clipboard unavailable')),
    }),
  );
  await copy.click();
  const fallback = page.locator('#rule-delivery .rule-share-url');
  await expect(fallback).toBeFocused();
  await expect(fallback).toHaveValue(shared);
  expect(
    await fallback.evaluate((el) => {
      const input = /** @type {HTMLInputElement} */ (el);
      return input.selectionEnd - input.selectionStart;
    }),
  ).toBe(shared.length);

  await page.goto(new URL('guide/', base).href, { waitUntil: 'networkidle' });
  const guideText = await page.locator('main').innerText();
  for (const policy of expectedPolicies) expect(guideText).toContain(policy.trim());
  for (const question of expectedQuestions) expect(guideText).toContain(question.trim());
  await expect(page.locator('.guide-question')).toHaveCount(15);
  await expect(page.locator('.guide-rule')).toHaveCount(5);
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.evaluate(() => {
    window.print = () => {
      document.documentElement.dataset.printCalled = 'true';
    };
  });
  await page.locator('[data-print-guide]').click();
  await expect(page.locator('html')).toHaveAttribute('data-print-called', 'true');
  await page.pdf({
    path: 'artifacts/visual/melody-session-guide.pdf',
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
  });
  await page.setViewportSize({ width: 320, height: 568 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'artifacts/visual/upgrade-guide-mobile.png' });
  await context.close();

  const motion = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'no-preference',
  });
  const phone = await motion.newPage();
  phone.on('pageerror', (error) => errors.push(error.message));
  await phone.goto(base, { waitUntil: 'networkidle' });
  await phone.evaluate(() => document.fonts.ready);
  const header = await phone.locator('.site-header').evaluate((el) => {
    const header = el.getBoundingClientRect();
    return [...el.querySelectorAll('.brand-lockup, .header-cta .button, .menu-toggle')].map(
      (child) => {
        const box = child.getBoundingClientRect();
        return box.top >= header.top && box.bottom <= header.bottom;
      },
    );
  });
  expect(header.every(Boolean)).toBe(true);
  await phone.screenshot({ path: 'artifacts/visual/upgrade-hero-mobile.png' });
  await phone.locator('.site-header .menu-toggle').click();
  const toggle = phone.locator('.mobile-menu [data-motion-toggle]');
  await toggle.focus();
  await phone.keyboard.press('Tab');
  await expect(phone.locator('[data-menu-close]')).toBeFocused();
  await phone.keyboard.press('Shift+Tab');
  await expect(toggle).toBeFocused();
  await toggle.click();
  await expect(phone.locator('html')).toHaveAttribute('data-motion', 'reduced');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await phone.keyboard.press('Escape');
  await phone.reload({ waitUntil: 'networkidle' });
  await expect(phone.locator('html')).toHaveAttribute('data-motion', 'reduced');
  await expect(phone.locator('.site-footer [data-motion-toggle]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await phone.locator('.site-footer [data-motion-toggle]').click();
  await expect(phone.locator('html')).toHaveAttribute('data-motion', 'full');
  await phone.emulateMedia({ reducedMotion: 'reduce' });
  await expect(phone.locator('html')).toHaveAttribute('data-motion', 'reduced');
  await expect(phone.locator('.site-footer [data-motion-toggle]')).toBeDisabled();
  await motion.close();

  const noStorage = await browser.newContext({ reducedMotion: 'no-preference' });
  await noStorage.addInitScript(() => {
    for (const method of ['getItem', 'setItem'])
      Object.defineProperty(Storage.prototype, method, {
        configurable: true,
        value: () => {
          throw new Error('Storage disabled');
        },
      });
  });
  const privatePage = await noStorage.newPage();
  privatePage.on('pageerror', (error) => errors.push(error.message));
  await privatePage.goto(base, { waitUntil: 'networkidle' });
  await privatePage.locator('.site-footer [data-motion-toggle]').click();
  await expect(privatePage.locator('html')).toHaveAttribute('data-motion', 'reduced');
  await noStorage.close();

  const noJs = await browser.newPage({ javaScriptEnabled: false });
  await noJs.goto(new URL('guide/', base).href);
  await expect(noJs.locator('.guide-rule')).toHaveCount(5);
  await expect(noJs.locator('[data-print-guide]')).toBeHidden();
  await noJs.close();
  expect(errors).toEqual([]);
  const report = {
    packageHandoff: '6 choices passed',
    location: 'passed',
    policySharing: 'clipboard and manual fallback passed',
    checklist: 'passed',
    guide: 'full policies, 15 FAQs, PDF and no-JS passed',
    motion: 'persistence, system preference, focus trap and blocked storage passed',
    errors,
  };
  await writeFile('artifacts/visual/upgrade-results.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
