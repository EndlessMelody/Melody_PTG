import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Only unique, generated test assets are added; finally removes these exact files.
const id = `__melody_verify_${Date.now()}`;
const files = [];
const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const folders = ['featured', 'fes', 'studio', 'outdoor', 'outdoor', 'hero', 'about'];
  for (const [index, folder] of folders.entries()) {
    const path = new URL(`../src/assets/photos/${folder}/${id}_${index}.png`, import.meta.url);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1200"><rect width="1800" height="1200" fill="${['#345170', '#405345', '#594370'][index % 3]}"/><circle cx="900" cy="500" r="300" fill="#8ba8cb"/><text x="100" y="1000" font-size="80" fill="white">TEST FIXTURE ${folder.toUpperCase()} ${index}</text></svg>`;
    await mkdir(new URL('./', path), { recursive: true });
    await writeFile(path, await sharp(Buffer.from(svg)).png().toBuffer(), { flag: 'wx' });
    files.push(path);
  }
  await mkdir(new URL('../artifacts/visual/', import.meta.url), { recursive: true });
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: 'reduce',
    });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4321/', {
      waitUntil: 'networkidle',
    });
    await expect(page.locator('.gallery-card')).toHaveCount(5);
    await expect(page.locator('.ex-hero--photo .ex-hero__photo img').first()).toBeVisible();
    await page.locator('#work').evaluate((element) => element.scrollIntoView());
    await expect(
      page.locator('.gallery-filters').getByRole('button', { name: 'Outdoor', exact: true }),
    ).toBeVisible();
    await page
      .locator('.gallery-filters')
      .getByRole('button', { name: 'Outdoor', exact: true })
      .click();
    await expect(page.locator('.gallery-card:visible')).toHaveCount(2);
    await expect(page.locator('.gallery-count')).toHaveText('2 khung hình');
    const first = page.locator('.gallery-card:visible').first();
    if (await first.getAttribute('href')) errors.push('Gallery still exposes a direct image link');
    const firstName = await first.getAttribute('aria-label');
    expect(
      await first.evaluate((element) =>
        element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
      ),
    ).toBe(false);
    await expect(page.locator('.content-protection-status')).toContainText(
      'ảnh preview có bản quyền',
    );
    await first.click();
    const dialog = page.getByRole('dialog', { name: 'Xem ảnh portfolio' });
    await expect(dialog).toBeVisible();
    await expect(page.locator('.lightbox-pagination span')).toHaveText('1 / 2');
    await expect(page.locator('.lightbox-bottom > p')).toContainText('Outdoor');
    await expect
      .poll(() =>
        page
          .locator('.lightbox-stage img')
          .evaluate((image) => image.complete && image.naturalWidth > 0),
      )
      .toBe(true);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.lightbox-pagination span')).toHaveText('2 / 2');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.lightbox-pagination span')).toHaveText('1 / 2');
    await page.getByRole('button', { name: 'Phóng to' }).click();
    await expect(page.locator('.lightbox-stage')).toHaveAttribute('data-zoomed', 'true');
    await page.getByRole('button', { name: 'Thu nhỏ' }).click();
    await page.screenshot({
      path: fileURLToPath(
        new URL(`../artifacts/visual/fixture-lightbox-${width}.png`, import.meta.url),
      ),
    });
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('button', { name: firstName, exact: true })).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
    await page
      .locator('.gallery-filters')
      .getByRole('button', { name: 'Studio', exact: true })
      .click();
    await expect(page.locator('.gallery-card:visible')).toHaveCount(1);
    await page.locator('.gallery-card:visible').click();
    await expect(page.getByRole('button', { name: 'Ảnh tiếp theo' })).toBeDisabled();
    await page.getByRole('button', { name: 'Đóng ảnh' }).click();
    await page.getByRole('button', { name: 'Tất cả', exact: true }).click();
    await expect(page.locator('.gallery-card:visible')).toHaveCount(5);
    await page.screenshot({
      path: fileURLToPath(
        new URL(`../artifacts/visual/fixture-gallery-${width}.png`, import.meta.url),
      ),
    });
    await page.locator('#about').evaluate((element) => element.scrollIntoView());
    await expect(page.locator('.about-frame.has-photo img')).toBeVisible();
    await page.close();
  }
  console.log(
    JSON.stringify(
      {
        fixtures: files.length,
        viewports: 2,
        filter: 'passed',
        lightbox: 'passed',
        focusRestored: true,
        errors,
      },
      null,
      2,
    ),
  );
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  for (const path of files) await unlink(path);
  console.log(`Removed ${files.length} temporary fixture assets.`);
}
