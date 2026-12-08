// Full UX v2 regression; only synthetic data on an explicitly local test server.
import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
const base = process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4333/';
const origin = new URL(base).origin;
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
assert.equal((await fetch(base)).headers.get('x-melody-development'), 'local');
const browser = await chromium.launch({ headless: true });
const admin = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: 'reduce',
});
const client = await browser.newContext({
  viewport: { width: 390, height: 844 },
  reducedMotion: 'reduce',
});
// Fresh test tabs would open on the gallery cover; verify-portal-ui covers that screen.
await client.addInitScript(() => {
  try {
    sessionStorage.setItem('melody-gallery-cover', 'seen');
  } catch {}
});
const page = await admin.newPage();
const failures = [],
  audits = [];
for (const ctx of [admin, client])
  ctx.on('page', (p) => p.on('pageerror', (e) => failures.push(e.message)));
page.on('pageerror', (e) => failures.push(e.message));
await mkdir('artifacts/experience', { recursive: true });
async function request(context, path, data, expected = 200) {
  const response =
    data === undefined
      ? await context.request.get(origin + path)
      : await context.request.post(origin + path, { data, headers: { Origin: origin } });
  assert.equal(response.status(), expected, `${path}: ${await response.text()}`);
  return response.headers()['content-type']?.includes('application/json')
    ? response.json()
    : response;
}
async function command(action, data = {}, bookingId) {
  if (['content_save', 'content_publish'].includes(action) && data.expected_version === undefined)
    data = { ...data, expected_version: (await request(admin, '/api/admin/data')).draft_revision };
  return request(admin, '/api/admin/command', {
    action,
    data,
    ...(bookingId ? { bookingId } : {}),
  });
}
async function detail() {
  return request(admin, `/api/admin/data?booking=${booking.id}`);
}
async function audit(p, label) {
  const r = await new AxeBuilder({ page: p })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  audits.push({
    label,
    violations: r.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  });
}
async function fits(p) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}
let original, booking, cp, cp2;
try {
  await request(admin, '/api/admin/login', {
    email: process.env.MELODY_ADMIN_EMAIL,
    password: process.env.MELODY_DEV_PASSWORD,
  });
  original = await request(admin, '/api/admin/data');
  const name = `Khách trải nghiệm ${randomUUID().slice(0, 6)}`;
  booking = await command('booking_create', {
    name,
    contact: 'experience@example.test',
    channel: 'email',
    mode: 'studio',
    people: 1,
    concept: 'UX verification',
    location: 'HCM',
    reference: '',
    depositPercent: 25,
  });
  const start =
    Date.now() +
    (1000 + Math.floor(Math.random() * 5000)) * 86400000 +
    Math.floor(Math.random() * 10000000);
  await command(
    'booking_update',
    {
      concept: 'UX verification',
      location: 'HCM',
      reference: '',
      internal_notes: 'Synthetic UX fixture',
      starts_at: new Date(start).toISOString(),
      ends_at: new Date(start + 3600000).toISOString(),
      retouch_due: null,
    },
    booking.id,
  );
  await command('booking_status', { status: 'awaiting_deposit' }, booking.id);
  await command(
    'payment_create',
    { amount: 125000, kind: 'payment', note: 'UX test', request_key: randomUUID() },
    booking.id,
  );
  await command('booking_status', { status: 'confirmed' }, booking.id);
  await command('booking_status', { status: 'shot' }, booking.id);
  const fixture = await sharp({
    create: { width: 800, height: 1000, channels: 3, background: '#74619d' },
  })
    .jpeg()
    .toBuffer();
  for (let i = 0; i < 2; i++) {
    const r = await admin.request.post(origin + '/api/admin/upload', {
      headers: { Origin: origin },
      multipart: {
        bookingId: booking.id,
        filename: `UX-frame-${i}.jpg`,
        kind: 'solo',
        file: { name: `frame-${i}.jpg`, mimeType: 'image/jpeg', buffer: fixture },
      },
    });
    assert.equal(r.status(), 200, await r.text());
  }
  await command('album_publish', {}, booking.id);
  await request(client, '/api/client/login', { code: booking.code, access: booking.access });
  cp = await client.newPage();
  cp2 = await client.newPage();
  await cp.goto(origin + '/client/?tab=photos');
  await cp2.goto(origin + '/client/?tab=photos');
  await expect(cp.locator('.sheet-frame')).toHaveCount(2);
  await expect(cp2.locator('.sheet-caption input[type=checkbox]').nth(1)).toBeEnabled();
  await cp.locator('.sheet-caption input[type=checkbox]').first().check();
  await expect(cp.locator('.p-dock-summary')).toContainText('Đã lưu');
  expect((await detail()).selections).toHaveLength(1);
  await cp2.locator('.sheet-caption input[type=checkbox]').nth(1).check();
  await expect(cp2.getByRole('heading', { name: 'Cần đối chiếu lựa chọn' })).toBeVisible();
  expect((await detail()).selections).toHaveLength(1);
  await cp2.getByRole('button', { name: 'Tải bản máy chủ để đối chiếu' }).click();
  await cp2.getByRole('button', { name: 'Dùng bản máy chủ', exact: true }).click();
  await cp.getByRole('button', { name: 'Thêm ghi chú', exact: true }).click();
  await cp.getByLabel('Ghi chú frame').fill('Ghi chú không mất focus.');
  await expect
    .poll(async () => (await detail()).selections[0]?.note)
    .toBe('Ghi chú không mất focus.');
  await expect(cp.getByLabel('Ghi chú frame')).toBeFocused();
  await cp.getByRole('button', { name: 'Đóng', exact: true }).click();
  await cp.locator('.contact-sheet__open').first().click();
  await cp.getByRole('button', { name: 'So sánh ảnh (0/2)', exact: true }).click();
  await cp.keyboard.press('ArrowRight');
  await cp.getByRole('button', { name: 'So sánh ảnh (1/2)', exact: true }).click();
  await cp.getByRole('button', { name: 'Đóng', exact: true }).click();
  await cp.getByRole('button', { name: 'So sánh 2/2', exact: true }).click();
  await expect(cp.locator('.p-compare-grid figure:visible')).toHaveCount(1);
  await cp.getByRole('button', { name: 'Ảnh B', exact: true }).click();
  await expect(cp.locator('.p-compare-grid figure:visible img')).toHaveAttribute(
    'alt',
    'UX-frame-1.jpg',
  );
  await audit(cp, 'mobile compare');
  await cp.getByRole('button', { name: 'Đóng', exact: true }).click();
  await cp.getByRole('button', { name: 'Xem / sửa ghi chú', exact: true }).click();
  await client.setOffline(true);
  await cp.getByLabel('Ghi chú frame').fill('Khôi phục ghi chú sau khi mất kết nối.');
  await expect(cp.locator('.p-dock-summary')).toContainText('Chưa lưu lên máy chủ');
  const offlineDraft = await cp.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('melody-drafts-v2');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const rows = await new Promise((resolve, reject) => {
      const req = db.transaction('drafts').objectStore('drafts').getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows
      .filter((row) => row.key.startsWith('selection:'))
      .map((row) => ({ key: row.key, version: row.version, value: row.value }));
  });
  assert.ok(
    offlineDraft.some((row) =>
      row.value.selections?.some(
        (selection) => selection.note === 'Khôi phục ghi chú sau khi mất kết nối.',
      ),
    ),
    'Offline note is durable before closing the page',
  );
  await cp.close();
  await cp2.close();
  await client.setOffline(false);
  cp = await client.newPage();
  await cp.goto(origin + '/client/?tab=photos');
  const recoveryButton = cp.getByRole('button', { name: 'Khôi phục bản trên thiết bị' });
  // A request may commit even if its acknowledgement was lost. Both recovery
  // and an identical, already-synced server value preserve the offline edit.
  await expect
    .poll(
      async () =>
        (await recoveryButton.isVisible()) ||
        (await detail()).selections[0]?.note === 'Khôi phục ghi chú sau khi mất kết nối.',
    )
    .toBe(true);
  if (await recoveryButton.isVisible()) await recoveryButton.click();
  await expect
    .poll(async () => (await detail()).selections[0]?.note)
    .toBe('Khôi phục ghi chú sau khi mất kết nối.');
  for (const width of [320, 390, 768, 1440]) {
    await cp.setViewportSize({ width, height: 1000 });
    await fits(cp);
    await cp.screenshot({ path: `artifacts/experience/selection-${width}.png`, fullPage: true });
  }
  await audit(cp, 'selection desktop');
  await cp.getByRole('button', { name: 'Xem lại & chốt ảnh' }).click();
  await expect(cp.getByRole('dialog')).toContainText('Khôi phục ghi chú');
  await cp.getByRole('button', { name: 'Chốt 1 ảnh & xác nhận tổng tiền' }).click();
  await expect.poll(async () => (await detail()).booking.selection_locked).toBe(true);
  const locked = await detail(),
    frameId = locked.selections[0].photo_id;
  await request(
    client,
    '/api/client/command',
    {
      action: 'selection_save',
      data: { selections: [], expected_version: locked.booking.selection_version - 1 },
    },
    409,
  );
  for (let i = 0; i < 2; i++) {
    const r = await admin.request.post(origin + '/api/admin/upload', {
      headers: { Origin: origin },
      multipart: {
        bookingId: booking.id,
        proofPhotoId: frameId,
        filename: `retouch-v${i + 1}.jpg`,
        file: { name: 'proof.jpg', mimeType: 'image/jpeg', buffer: fixture },
      },
    });
    assert.equal(r.status(), 200, await r.text());
  }
  expect((await request(client, '/api/client/data')).proofs).toHaveLength(0);
  await command('booking_status', { status: 'retouching' }, booking.id);
  await command(
    'delivery_update',
    { drive_url: 'https://drive.google.com/drive/folders/ux-fixture' },
    booking.id,
  );
  await command('booking_status', { status: 'delivered' }, booking.id);
  await cp.goto(origin + '/client/?tab=delivery');
  await expect(cp.getByLabel('Frame và phiên bản').locator('option')).toHaveCount(2);
  const proofId = await cp.getByLabel('Frame và phiên bản').inputValue();
  await cp.getByRole('button', { name: 'Đặt điểm ghi chú', exact: true }).click();
  const img = cp.locator('.p-proof-canvas > img');
  await expect(img).toBeVisible();
  const bounds = await img.boundingBox();
  await img.click({ position: { x: bounds.width * 0.25, y: bounds.height * 0.75 } });
  await cp.getByLabel('Chi tiết cần chỉnh ở vị trí này').fill('Điều chỉnh vùng tóc.');
  await cp.getByRole('button', { name: 'Thêm điểm vào yêu cầu' }).click();
  const options = await cp
    .getByLabel('Frame và phiên bản')
    .locator('option')
    .evaluateAll((a) => a.map((o) => o.value));
  await cp.getByLabel('Frame và phiên bản').selectOption(options.find((id) => id !== proofId));
  await expect(cp.locator('.p-pin')).toHaveCount(0);
  await cp.getByLabel('Frame và phiên bản').selectOption(proofId);
  await expect(cp.locator('.p-pin')).toHaveCount(1);
  await cp.getByLabel('Tóm tắt yêu cầu chỉnh sửa').fill('Giữ màu tự nhiên, xem điểm ghi chú.');
  await cp.getByRole('button', { name: 'Gửi yêu cầu chỉnh sửa', exact: true }).click();
  await expect.poll(async () => (await detail()).revisions.length).toBe(1);
  const annotation = (await detail()).revisions[0].annotations[0];
  assert.equal(annotation.proofId, proofId);
  assert.ok(Math.abs(annotation.x - 0.25) < 0.01);
  assert.ok(Math.abs(annotation.y - 0.75) < 0.01);
  await audit(cp, 'versioned retouch proof');
  await cp.screenshot({ path: 'artifacts/experience/proof-pins.png', fullPage: true });
  const other = await command('booking_create', {
    name: 'Other private booking',
    contact: 'other@example.test',
    channel: 'email',
    mode: 'studio',
    people: 1,
    concept: '',
    location: '',
    reference: '',
    depositPercent: 25,
  });
  const stranger = await browser.newContext();
  await request(stranger, '/api/client/login', { code: other.code, access: other.access });
  await request(stranger, `/api/client/media/${proofId}?proof=1`, undefined, 404);
  await stranger.close();
  await page.goto(origin + '/admin/?view=bookings&layout=board&q=' + encodeURIComponent(name));
  await expect(page.locator('.p-board-card')).toHaveCount(1);
  await page.locator('.p-board-card').click();
  await expect(page.locator('.studio-booking-page')).toBeVisible();
  await page.locator('.studio-back-link').click();
  await expect(page.locator('.studio-booking-page')).toHaveCount(0);
  await expect(page.getByLabel('Tìm booking')).toHaveValue(name);
  await expect(page.locator('.p-board-card')).toHaveCount(1);
  await page.keyboard.press('Control+k');
  await page
    .getByRole('dialog', { name: 'Tìm kiếm toàn bộ bàn làm việc' })
    .getByRole('searchbox')
    .fill(name);
  await expect(page.locator('.p-search-result')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await page.goto(origin + '/admin/?view=calendar');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByLabel('Chế độ xem', { exact: true })).toHaveValue('list');
  await page
    .getByLabel('Tháng', { exact: true })
    .fill(
      new Date(Date.parse((await detail()).booking.starts_at) + 7 * 3600000)
        .toISOString()
        .slice(0, 7),
    );
  await expect(page.locator('.p-agenda')).toContainText(name);
  await fits(page);
  await audit(page, 'mobile agenda');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(origin + '/admin/?view=content');
  await page.getByLabel('Tiêu đề hero', { exact: true }).fill('');
  await expect.poll(async () => (await request(admin, '/api/admin/data')).draft.heroTitle).toBe('');
  await page.getByRole('button', { name: 'Chạy kiểm tra bản nháp', exact: true }).click();
  await expect(page.locator('.studio-preflight')).toContainText('Đã kiểm tra bản nháp phiên bản');
  const warningConsent = page.getByLabel('Đã xem cảnh báo và vẫn muốn xuất bản phiên bản này');
  if (await warningConsent.count()) await warningConsent.check();
  await page.getByRole('button', { name: 'Lưu & xuất bản' }).click();
  await expect(
    page.getByText('Hãy sửa các lỗi trong kiểm tra trước xuất bản.', { exact: true }),
  ).toBeVisible();
  assert.equal(
    (await request(admin, '/api/admin/data')).published.heroTitle,
    original.published.heroTitle,
  );
  await page.getByLabel('Tiêu đề hero', { exact: true }).fill(original.published.heroTitle);
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  const preview = await request(admin, '/admin/preview/');
  assert.equal(preview.headers()['x-frame-options'], 'SAMEORIGIN');
  assert.ok(preview.headers()['content-security-policy'].includes("frame-ancestors 'self'"));
  assert.match(preview.headers()['cache-control'], /no-store/);
  assert.equal((await fetch(origin + '/admin/preview/')).status, 403);
  await expect(page.locator('.p-preview-frame iframe')).toBeVisible();
  await expect(
    page.frameLocator('.p-preview-frame iframe').getByRole('heading', { level: 1 }),
  ).toBeVisible();
  await audit(page, 'CMS with private preview');
  const publicAsset = await admin.request.post(origin + '/api/admin/upload', {
    headers: { Origin: origin },
    multipart: { file: { name: 'public-fixture.jpg', mimeType: 'image/jpeg', buffer: fixture } },
  });
  const { url } = await publicAsset.json();
  const project = {
    id: randomUUID(),
    slug: `ux-fixture-${randomUUID().slice(0, 8)}`,
    title: 'Câu chuyện thử nghiệm UX',
    category: 'Portrait',
    mood: 'Dịu dàng',
    cover: url,
    focal: { x: 40, y: 45 },
    story: 'Nội dung tổng hợp chỉ để kiểm tra giao diện.',
    preparation: ['Chuẩn bị trang phục.'],
    photos: [{ url, alt: 'Ảnh tổng hợp dùng kiểm tra' }],
    feedback: [],
    recommended: 'studio',
  };
  const published = {
    ...original.published,
    projects: [...(original.published.projects || []), project],
  };
  await command('content_save', { content: published });
  await command('content_publish');
  await page.goto(origin + `/work/${project.slug}/`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(project.title);
  await fits(page);
  await audit(page, 'project page');
  await page.getByRole('link', { name: 'Trao đổi về concept này' }).click();
  await page.locator('[data-brief-next]').click();
  await expect(page.locator('#booking-concept')).toHaveValue(project.title);
  await page.locator('#booking-date').fill('Cuối tuần');
  await page.locator('[data-brief-back]').click();
  await page.locator('[data-brief-next]').click();
  await expect(page.locator('#booking-date')).toHaveValue('Cuối tuần');
  await page.locator('[data-brief-next]').click();
  await page.locator('[data-send-request]').click();
  await expect(page.locator('#booking-name')).toHaveAttribute('aria-invalid', 'true');
  await audit(page, 'wizard validation');
  await page.screenshot({ path: 'artifacts/experience/wizard.png', fullPage: true });
  assert.deepEqual(failures, []);
  assert.deepEqual(
    audits.flatMap((a) => a.violations),
    [],
    JSON.stringify(audits.filter((a) => a.violations.length)),
  );
  console.log(
    'UX v2 passed: 2-tab conflict, autosave focus, offline recovery, compare, review/lock, versioned pins, proof permissions, board context, search, mobile agenda, private CMS preview, project CTA, wizard validation, 4 widths, accessibility.',
  );
} finally {
  if (original) {
    await command('content_save', { content: original.published });
    await command('content_publish');
    if (original.draft) await command('content_save', { content: original.draft });
  }
  await writeFile('artifacts/experience/accessibility.json', JSON.stringify(audits, null, 2));
  await writeFile('artifacts/experience/browser-errors.json', JSON.stringify(failures, null, 2));
  await browser.close();
}
