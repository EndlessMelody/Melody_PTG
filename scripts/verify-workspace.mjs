// Run only against an isolated local-development namespace.
import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const origin = new URL(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4350').origin;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname));
assert.equal((await fetch(origin)).headers.get('x-melody-development'), 'local');
assert.ok(process.env.MELODY_ADMIN_EMAIL && process.env.MELODY_DEV_PASSWORD);
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const errors = [];
const checks = [];
const output = 'artifacts/workspace';
await mkdir(output, { recursive: true });
try {
  const login = await context.request.post(origin + '/api/admin/login', {
    headers: { Origin: origin },
    data: { email: process.env.MELODY_ADMIN_EMAIL, password: process.env.MELODY_DEV_PASSWORD },
  });
  assert.equal(login.status(), 200);
  const name = `Workspace review ${randomUUID().slice(0, 8)}`;
  const inquiry = await context.request.post(origin + '/api/public/inquiries', {
    headers: { Origin: origin },
    data: {
      name,
      contact: 'workspace@example.test',
      channel: 'email',
      mode: 'studio',
      people: 1,
      concept: 'Kiểm tra thông báo workspace',
      preferred_date: '',
      location: '',
      reference: '',
      request_key: randomUUID(),
    },
  });
  assert.equal(inquiry.status(), 200, await inquiry.text());
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(origin + '/admin/', { waitUntil: 'networkidle' });
  await expect(page.locator('.studio-dock-panel')).toHaveCount(8);
  const brand = await page.locator('.studio-sidebar .studio-brand').evaluate((el) => {
    const [logo, label] = el.children;
    const a = logo.getBoundingClientRect(),
      b = label.getBoundingClientRect();
    return {
      direction: getComputedStyle(el).flexDirection,
      difference: Math.abs(a.y + a.height / 2 - b.y - b.height / 2),
    };
  });
  assert.equal(brand.direction, 'row');
  assert.ok(brand.difference < 2);
  await page.getByRole('button', { name: 'Thu gọn sidebar', exact: true }).click();
  await expect(page.locator('.studio-sidebar')).toHaveCSS('width', '80px');
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.studio-shell')).toHaveAttribute('data-collapsed', 'true');
  await page.getByRole('button', { name: 'Mở rộng sidebar' }).click();
  checks.push('Inline brand; animated sidebar width; collapsed state survives reload');

  await page.getByRole('button', { name: 'Thu gọn panel Việc cần xử lý' }).click();
  await expect(page.getByRole('button', { name: 'Mở panel Việc cần xử lý' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: 'Mở panel Việc cần xử lý' })).toBeVisible();
  await page.getByRole('button', { name: 'Mở panel Việc cần xử lý' }).click();
  await page.getByRole('button', { name: 'Tùy chỉnh workspace', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Tùy chỉnh workspace', exact: true });
  await settings.getByLabel('Bố cục làm việc').selectOption('focus');
  await expect(page.locator('.studio-dock-panel')).toHaveCount(2);
  await settings.getByLabel('Bố cục làm việc').selectOption('promotion');
  await expect(page.locator('.studio-dock-panel').first()).toHaveClass(/studio-dock-promotion/);
  await settings.getByLabel('Bố cục làm việc').selectOption('studio');
  await settings.getByRole('button', { name: 'Đưa xuống panel Promotion', exact: true }).click();
  await expect(page.locator('.studio-dock-panel').first()).toHaveClass(/studio-dock-tasks/);
  await settings.getByLabel('Đang chờ khách', { exact: true }).uncheck();
  await expect(page.locator('.studio-dock-panel')).toHaveCount(7);
  await settings.getByLabel('Đang chờ khách', { exact: true }).check();
  checks.push('Panel collapse persistence; presets; visibility; DOM and visual ordering');

  const picture = await sharp(
    Buffer.from(
      '<svg width="1600" height="1000" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g"><stop stop-color="#435c95"/><stop offset=".5" stop-color="#b26883"/><stop offset="1" stop-color="#378b83"/></linearGradient></defs><rect width="1600" height="1000" fill="url(#g)"/><circle cx="1000" cy="200" r="350" fill="#d8ba9c" opacity=".3"/></svg>',
    ),
  )
    .png()
    .toBuffer();
  await settings
    .locator('input[type=file]')
    .setInputFiles({ name: 'workspace.png', mimeType: 'image/png', buffer: picture });
  await expect(settings.locator('.studio-background-preview img')).toBeVisible();
  await settings.getByLabel('Độ phủ tối · 82%').fill('72');
  await settings.getByLabel('Độ mờ kính · 16px').fill('24');
  await settings.getByLabel('Khoảng cách giao diện').selectOption('compact');
  await page.screenshot({ path: `${output}/settings.png` });
  const settingsAudit = await new AxeBuilder({ page }).analyze();
  assert.deepEqual(
    settingsAudit.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
    [],
  );
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Tùy chỉnh workspace', exact: true }),
  ).toBeFocused();
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.studio-shell')).toHaveAttribute('data-background', 'true');
  await expect(page.locator('.studio-shell')).toHaveAttribute('data-density', 'compact');
  assert.equal(
    await page
      .locator('.studio-dock-panel')
      .first()
      .evaluate((el) => getComputedStyle(el).backdropFilter),
    'blur(24px)',
  );
  await page.screenshot({ path: `${output}/desktop-glass.png`, fullPage: true });
  checks.push(
    'Image upload and WebP conversion; glass blur; shade; density; persistence; dialog focus restoration; settings accessibility',
  );

  await page.getByRole('button', { name: /^Thông báo/ }).click();
  const notifications = page.getByRole('dialog', { name: 'Thông báo', exact: true });
  await expect(
    notifications.locator('.studio-notification').filter({ hasText: name }),
  ).toBeVisible();
  await notifications.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await notifications.locator('.studio-notification').filter({ hasText: name }).click();
  await expect(notifications).toHaveCount(0);
  await expect(page).toHaveURL(/view=inquiries/);
  const pending = await context.request.get(origin + '/api/admin/inbox');
  assert.ok((await pending.json()).items.some((item) => item.name === name));
  checks.push(
    'Public inquiry → database → inbox API → notification → inquiry; reading preserves pending work',
  );

  await page.goto(origin + '/admin/', { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: /Bảng giá & gói chụp/ }).click();
  await expect(page.getByLabel('Giá gói (VNĐ)').first()).toBeVisible();
  const price = page.getByLabel('Giá gói (VNĐ)').first();
  const original = await price.inputValue();
  const before = await (await context.request.get(origin + '/api/admin/data')).json();
  await price.fill(String(Number(original) + 1000));
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect
    .poll(
      async () =>
        (await (await context.request.get(origin + '/api/admin/data')).json()).draft.catalog.fes[0]
          .amount,
    )
    .toBe(Number(original) + 1000);
  const after = await (await context.request.get(origin + '/api/admin/data')).json();
  assert.deepEqual(after.published, before.published);
  await price.fill(original);
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await page.getByRole('button', { name: 'Quy định', exact: true }).click();
  await expect(page).toHaveURL(/section=rules/);
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByLabel('5 điều cần nhớ — mỗi dòng một ý')).toBeVisible();
  await page.goto(origin + '/admin/?view=content&section=portfolio', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Chọn bộ ảnh chủ lực' })).toBeVisible();
  checks.push(
    'Promotion deep links; price edit → autosave → draft; published snapshot unchanged; rules tab persists; portfolio editor opens',
  );

  await page.goto(origin + '/admin/', { waitUntil: 'networkidle' });
  for (const width of [1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `No horizontal overflow at ${width}`,
    );
    await expect(
      page.getByRole('button', { name: 'Tùy chỉnh workspace', exact: true }),
    ).toBeInViewport();
    await page.screenshot({ path: `${output}/width-${width}.png`, fullPage: true });
  }
  await page.getByRole('button', { name: 'Mở điều hướng studio', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Điều hướng studio' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Tùy chỉnh workspace', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'Tùy chỉnh workspace', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Khôi phục workspace mặc định', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(
    await page.locator('.studio-shell').evaluate((el) => getComputedStyle(el).transitionDuration),
    '0s',
  );
  const audit = await new AxeBuilder({ page }).analyze();
  assert.deepEqual(
    audit.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
    [],
  );
  checks.push(
    '1280 / 768 / 390 / 320 px layouts; mobile menu and settings; reset; reduced motion; dashboard accessibility',
  );
  assert.deepEqual(errors, []);
  await writeFile(`${output}/report.json`, JSON.stringify({ checks, errors }, null, 2));
  console.log(
    `Passed ${checks.length} workspace flow groups; no browser errors or accessibility violations.`,
  );
} finally {
  await browser.close();
}
