import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
const base = process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4321/';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname))
  throw new Error('UI tests require a local server.');
if ((await fetch(base)).headers.get('x-melody-development') !== 'local')
  throw new Error('UI tests require MELODY_LOCAL_DEV=true.');
const email = process.env.MELODY_ADMIN_EMAIL,
  password = process.env.MELODY_DEV_PASSWORD;
if (!email || !password) throw new Error('Set local test admin credentials in the environment.');
const browser = await chromium.launch({ headless: true });
const errors = [];
const reports = [];
await mkdir('artifacts/portal', { recursive: true });
const admin = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: 'reduce',
});
const client = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: 'reduce',
});
const page = await admin.newPage(),
  cp = await client.newPage();
for (const p of [page, cp]) {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() !== 'error' || m.text().includes('favicon')) return;
    // Without a Google Drive connection (local dev) the originals upload is answered with
    // 409 DRIVE_REQUIRED, which the picker handles by skipping the full-resolution original.
    if (
      m.text().includes('status of 409') &&
      m.location().url.includes('/api/admin/originals/start')
    )
      return;
    errors.push(m.text());
  });
}
async function audit(p, label) {
  const r = await new AxeBuilder({ page: p })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  reports.push({
    label,
    violations: r.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  });
}
async function overflow(p) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}
try {
  await cp.goto(new URL('client/login/', base).href, { waitUntil: 'networkidle' });
  await expect(cp.getByRole('button', { name: 'Mở booking của tôi' })).toBeEnabled();
  await cp.screenshot({ path: 'artifacts/portal/client-login-desktop.png' });
  await audit(cp, 'client login desktop');
  await cp.setViewportSize({ width: 390, height: 844 });
  await overflow(cp);
  await cp.screenshot({ path: 'artifacts/portal/client-login-mobile.png' });
  const name = `UI fixture ${randomUUID().slice(0, 8)}`;
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.locator('[data-package-link="studio"][data-package-people="0"]').click();
  await page.locator('[data-brief-next]').click();
  await page.locator('[data-brief-next]').click();
  await page.locator('#booking-name').fill(name);
  await page.locator('#booking-contact').fill('ui-fixture@example.test');
  await page.locator('#booking-channel').selectOption('email');
  await page.locator('[data-send-request]').click();
  await expect(page.locator('[data-request-status]')).toContainText('đã nhận được yêu cầu');
  await page.goto(new URL('admin/login/', base).href, { waitUntil: 'networkidle' });
  await page.getByLabel('Email quản trị').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Vào bàn làm việc' }).click();
  await expect(page).toHaveURL(/\/admin\/$/);
  await expect(page.getByRole('heading', { name: 'Hôm nay, mình làm gì?' })).toBeVisible();
  await page.screenshot({ path: 'artifacts/portal/admin-dashboard-desktop.png' });
  await audit(page, 'admin dashboard desktop');
  await page.goto(new URL('admin/?view=inquiries', base).href);
  const card = page
    .locator(':is(.p-card, .ui-card)')
    .filter({ has: page.getByRole('heading', { name, exact: true }) });
  await card.getByText('Tạo booking từ yêu cầu', { exact: true }).click();
  await card.getByRole('button', { name: 'Tạo booking & cấp mã' }).click();
  await expect(page.locator('.p-credential')).toBeVisible();
  const code = (await page.locator('.p-credential dd').nth(0).textContent()).trim();
  const access = (await page.locator('.p-credential dd').nth(1).textContent()).trim();
  const href = await page.locator('.p-credential a').getAttribute('href');
  await page.goto(new URL(href, base).href);
  await expect(page.locator('.p-booking-header')).toContainText(code);
  const day = new Date(Date.now() + (150 + Math.floor(Math.random() * 100)) * 86400000);
  const start = day.toISOString().slice(0, 10) + 'T10:00';
  const end = day.toISOString().slice(0, 10) + 'T11:00';
  const ops = page
    .locator(':is(.p-card, .ui-card)')
    .filter({ has: page.getByRole('heading', { name: 'Thông tin vận hành', exact: true }) });
  await ops.getByLabel('Bắt đầu (giờ Việt Nam)').fill(start);
  await ops.getByLabel('Kết thúc (giờ Việt Nam)').fill(end);
  await ops.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.locator('.studio-booking-facts')).toContainText('10:00');
  await page.locator('.studio-progress-editor > summary').click();
  await page.getByLabel('Chuyển sang').selectOption('awaiting_deposit');
  await page.getByRole('button', { name: 'Cập nhật tiến độ' }).click();
  await expect(page.locator('.p-booking-header>:is(.p-badge, .ui-badge)')).toHaveText('Chờ cọc');
  await page.getByRole('button', { name: 'Thu chi', exact: true }).click();
  await page.getByLabel('Số tiền (VNĐ)', { exact: true }).fill('125000');
  await page.getByLabel('Nội dung / mã giao dịch ngân hàng').fill(`UI bank ${randomUUID()}`);
  await page.getByRole('button', { name: 'Xác nhận giao dịch', exact: true }).click();
  await expect(page.locator('.studio-booking-page tbody')).toContainText('125.000');
  await page.getByLabel('Chuyển sang').selectOption('confirmed');
  await page.getByRole('button', { name: 'Cập nhật tiến độ' }).click();
  await expect(page.locator('.p-booking-header>:is(.p-badge, .ui-badge)')).toHaveText(
    'Đã xác nhận',
  );
  await page.getByLabel('Chuyển sang').selectOption('shot');
  await page.getByRole('button', { name: 'Cập nhật tiến độ' }).click();
  await expect(page.locator('.p-booking-header>:is(.p-badge, .ui-badge)')).toHaveText('Đã chụp');
  await page.getByRole('button', { name: 'Ảnh & hậu kỳ', exact: true }).click();
  const fixture = await sharp({
    create: { width: 800, height: 1000, channels: 3, background: '#80719e' },
  })
    .jpeg()
    .toBuffer();
  await page
    .getByLabel('Ảnh preview', { exact: true })
    .setInputFiles({ name: 'UI-test-frame.jpg', mimeType: 'image/jpeg', buffer: fixture });
  await page.getByRole('button', { name: 'Upload các ảnh đã chọn' }).click();
  await expect(page.locator('.sheet-frame')).toHaveCount(1, { timeout: 20000 });
  await page.getByRole('button', { name: 'Công bố album cho khách' }).click();
  await expect(page.locator('.p-booking-header>:is(.p-badge, .ui-badge)')).toHaveText(
    'Chờ chọn ảnh',
  );
  await cp.goto(new URL('client/login/', base).href);
  await cp.getByLabel('Mã booking', { exact: true }).fill(code);
  await cp.getByLabel('Mã truy cập', { exact: true }).fill(access);
  await cp.getByRole('button', { name: 'Mở booking của tôi' }).click();
  await expect(cp.locator('.p-booking-header')).toContainText(code);
  await cp.getByRole('button', { name: 'Thêm', exact: true }).click();
  await cp.getByRole('button', { name: 'Checklist chuẩn bị', exact: true }).click();
  await cp.locator('.p-checklist input').first().check();
  await cp.getByRole('button', { name: 'Lưu checklist' }).click();
  await expect(cp.getByText('Đã lưu.', { exact: true })).toBeVisible();
  await cp.reload();
  await cp.getByRole('button', { name: 'Thêm', exact: true }).click();
  await cp.getByRole('button', { name: 'Checklist chuẩn bị', exact: true }).click();
  await expect(cp.locator('.p-checklist input').first()).toBeChecked();
  await cp.getByRole('button', { name: 'Ảnh', exact: true }).click();
  // A published album opens on its cover once per tab.
  await expect(cp.getByRole('heading', { level: 2, name: /./ }).first()).toBeVisible();
  await expect(cp.locator('.gallery-cover img')).toBeVisible();
  await cp.getByRole('button', { name: 'Xem ảnh của bạn', exact: true }).click();
  await expect(cp.locator('.sheet-frame img')).toBeVisible();
  await cp.locator('.sheet-frame input[type=checkbox]').check();
  await cp.getByRole('button', { name: 'Thêm ghi chú', exact: true }).click();
  await cp.getByLabel('Ghi chú frame').fill('Giữ màu tự nhiên.');
  await cp.getByRole('button', { name: 'Đóng', exact: true }).click();
  await expect(cp.locator('.p-dock-summary')).toContainText('Đã lưu');
  await cp.reload();
  await expect(cp.locator('.sheet-frame input[type=checkbox]')).toBeChecked();
  await cp.getByRole('button', { name: 'Xem / sửa ghi chú', exact: true }).click();
  await expect(cp.getByLabel('Ghi chú frame')).toHaveValue('Giữ màu tự nhiên.');
  await cp.getByRole('button', { name: 'Đóng', exact: true }).click();
  await cp.getByRole('button', { name: 'Xem lại & chốt ảnh', exact: true }).click();
  await cp.getByRole('button', { name: 'Chốt 1 ảnh & xác nhận tổng tiền' }).click();
  await expect(cp.locator('.p-section-head>:is(.p-badge, .ui-badge)')).toHaveText('Đã chốt');
  await overflow(cp);
  await cp.screenshot({ path: 'artifacts/portal/client-selection-mobile.png', fullPage: true });
  await audit(cp, 'client selection mobile');
  await cp.setViewportSize({ width: 1440, height: 1000 });
  await cp.screenshot({ path: 'artifacts/portal/client-selection-desktop.png' });
  await audit(cp, 'client selection desktop');
  await cp.getByRole('button', { name: 'Trao đổi', exact: true }).click();
  await cp.getByLabel('Lời nhắn', { exact: true }).fill('Mình đã chốt ảnh, cảm ơn Melody.');
  await cp.getByRole('button', { name: 'Gửi lời nhắn' }).click();
  await expect(cp.locator('.p-message')).toContainText('Mình đã chốt ảnh');
  for (const view of ['bookings', 'calendar', 'customers', 'reports', 'content', 'settings']) {
    await page.goto(new URL(`admin/?view=${view}`, base).href);
    await expect(page.locator('.p-admin-main h1')).toBeVisible();
    await overflow(page);
    await audit(page, `admin ${view} desktop`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(new URL('admin/?view=calendar', base).href);
  await expect(page.getByLabel('Chế độ xem', { exact: true })).toHaveValue('list');
  await overflow(page);
  await page.getByLabel('Chế độ xem', { exact: true }).selectOption('week');
  await expect(page.locator('.p-week>article')).toHaveCount(7);
  await overflow(page);
  await page.screenshot({
    path: 'artifacts/portal/admin-calendar-week-mobile.png',
    fullPage: true,
  });
  await page.getByLabel('Chế độ xem', { exact: true }).selectOption('month');
  await page.screenshot({ path: 'artifacts/portal/admin-calendar-mobile.png', fullPage: true });
  await page.goto(new URL('admin/?view=dashboard', base).href);
  await expect(page.locator('.studio-metrics')).toBeVisible();
  await overflow(page);
  await audit(page, 'admin dashboard mobile');
  await page.screenshot({ path: 'artifacts/portal/admin-dashboard-mobile.png', fullPage: true });
  const noScript = await browser.newContext({ javaScriptEnabled: false });
  const np = await noScript.newPage();
  await np.goto(base);
  await expect(np.getByRole('heading', { level: 1 })).toBeVisible();
  await noScript.close();
  assertNoErrors();
  await writeFile('artifacts/portal/accessibility.json', JSON.stringify(reports, null, 2));
  expect(
    reports.flatMap((r) => r.violations),
    JSON.stringify(reports.filter((r) => r.violations.length)),
  ).toEqual([]);
  console.log(
    'Portal browser regression passed: public inquiry, admin login/create/payment/upload, client login/checklist/select/message, desktop/mobile, no-JS public content, and accessibility.',
  );
} finally {
  await writeFile('artifacts/portal/browser-errors.json', JSON.stringify(errors, null, 2));
  await browser.close();
}
function assertNoErrors() {
  expect(errors, 'Browser runtime or CSP errors').toEqual([]);
}
