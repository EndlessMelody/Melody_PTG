// Synthetic studio work only. Run against a dedicated local namespace, never production.
import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const origin = new URL(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4340').origin;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname));
assert.equal((await fetch(origin)).headers.get('x-melody-development'), 'local');
const email = process.env.MELODY_ADMIN_EMAIL,
  password = process.env.MELODY_DEV_PASSWORD;
assert.ok(email && password, 'Local test credentials required.');
const browser = await chromium.launch();
const admin = await browser.newContext({
  reducedMotion: 'reduce',
  viewport: { width: 1440, height: 1000 },
});
const contexts = [admin];
const errors = [],
  audits = [],
  geometry = [];
async function request(context, path, data, expected = 200) {
  const response =
    data === undefined
      ? await context.request.get(origin + path)
      : await context.request.post(origin + path, { headers: { Origin: origin }, data });
  assert.equal(response.status(), expected, `${path}: ${await response.text()}`);
  return response.json();
}
const cmd = (action, data = {}, bookingId) =>
  request(admin, '/api/admin/command', { action, data, ...(bookingId ? { bookingId } : {}) });
const detail = (id) => request(admin, `/api/admin/data?booking=${id}`);
const reuse = process.env.MELODY_STUDIO_REUSE === 'true';
const previous = reuse
  ? JSON.parse(await readFile('artifacts/studio/fixtures.json', 'utf8'))
  : null;
const run = previous?.run || randomUUID().slice(0, 6);
const prefix = `Studio test ${run}`;
const day = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const fixtures = previous?.fixtures || {};
const bytes = await sharp({
  create: { width: 600, height: 750, channels: 3, background: '#4a4668' },
})
  .png()
  .toBuffer();
let sequence = 0;
async function seed(label, stage, dueDays = null) {
  if (reuse && fixtures[label]) return fixtures[label];
  const created = await cmd('booking_create', {
    name: `${prefix} · ${label}`,
    contact: `${run}@example.test`,
    channel: 'email',
    mode: 'fes',
    people: 1,
    concept: label,
    location: 'Studio kiểm thử',
    reference: '',
    depositPercent: 50,
  });
  fixtures[label] = created;
  let start = new Date(Date.parse(`${day}T09:00:00+07:00`) + sequence++ * 3600000);
  const existing = await request(admin, '/api/admin/data');
  const occupied = [
    ...existing.bookings.filter(
      (b) => !['cancelled', 'completed', 'discussion', 'awaiting_deposit'].includes(b.status),
    ),
    ...existing.blocks,
  ];
  while (
    occupied.some(
      (b) =>
        b.starts_at &&
        b.ends_at &&
        Date.parse(b.starts_at) < start.getTime() + 30 * 60000 &&
        Date.parse(b.ends_at) > start.getTime(),
    )
  )
    start = new Date(start.getTime() + 30 * 60000);
  const schedule = {
    concept: label,
    location: 'Studio kiểm thử',
    reference: '',
    internal_notes: 'Dữ liệu kiểm thử riêng.',
    starts_at: start.toISOString(),
    ends_at: new Date(start.getTime() + 30 * 60000).toISOString(),
    retouch_due: dueDays === null ? null : new Date(Date.now() + dueDays * 86400000).toISOString(),
  };
  await cmd('booking_update', schedule, created.id);
  if (stage === 'discussion') return created;
  await cmd('booking_status', { status: 'awaiting_deposit' }, created.id);
  if (stage === 'awaiting_deposit') return created;
  await cmd(
    'payment_create',
    { amount: 75000, kind: 'payment', note: 'Cọc kiểm thử', request_key: randomUUID() },
    created.id,
  );
  await cmd('booking_status', { status: 'confirmed' }, created.id);
  if (stage === 'confirmed') return created;
  await cmd('booking_status', { status: 'shot' }, created.id);
  if (stage === 'shot') return created;
  const upload = await admin.request.post(origin + '/api/admin/upload', {
    headers: { Origin: origin },
    multipart: {
      bookingId: created.id,
      filename: 'Studio-test-preview.jpg',
      kind: 'solo',
      file: { name: 'preview.png', mimeType: 'image/png', buffer: bytes },
    },
  });
  assert.equal(upload.status(), 200, await upload.text());
  await cmd('album_publish', {}, created.id);
  if (stage === 'selecting') return created;
  const client = await browser.newContext({ reducedMotion: 'reduce' });
  contexts.push(client);
  await request(client, '/api/client/login', { code: created.code, access: created.access });
  let data = await request(client, '/api/client/data');
  await request(client, '/api/client/command', {
    action: 'selection_save',
    data: {
      expected_version: data.booking.selection_version,
      selections: [{ photo_id: data.photos[0].id, note: 'Giữ màu tự nhiên.' }],
    },
  });
  data = await request(client, '/api/client/data');
  await request(client, '/api/client/command', {
    action: 'selection_lock',
    data: { expected_version: data.booking.selection_version },
  });
  await cmd('booking_status', { status: 'retouching' }, created.id);
  if (stage === 'retouching') return created;
  await cmd(
    'delivery_update',
    { drive_url: 'https://drive.google.com/drive/folders/studio-fixture' },
    created.id,
  );
  await cmd('booking_status', { status: 'delivered' }, created.id);
  if (stage === 'completed') {
    await cmd(
      'payment_create',
      { amount: 75000, kind: 'payment', note: 'Thanh toán kiểm thử', request_key: randomUUID() },
      created.id,
    );
    await cmd('booking_status', { status: 'completed' }, created.id);
  }
  return created;
}
await mkdir('artifacts/studio', { recursive: true });
try {
  await request(admin, '/api/admin/login', { email, password });
  await seed('Hậu kỳ quá hạn', 'retouching', -1);
  await seed('Ảnh đang chờ chọn', 'selecting');
  await seed('Buổi chụp hôm nay', 'confirmed');
  const payment = await seed('Khách báo chuyển khoản', 'awaiting_deposit');
  const client = await browser.newContext({ reducedMotion: 'reduce' });
  contexts.push(client);
  await request(client, '/api/client/login', { code: payment.code, access: payment.access });
  if (!reuse) await request(client, '/api/client/command', { action: 'payment_notice', data: {} });
  await seed('Hậu kỳ sắp đến hạn', 'retouching', 2);
  await seed('Chuẩn bị JPG', 'shot');
  await seed('Đã bàn giao', 'delivered');
  await seed('Hoàn tất', 'completed');
  for (let i = 0; i < 12; i++) await seed(`Concept đang trao đổi ${i + 1}`, 'discussion');
  if (!reuse)
    await request(admin, '/api/public/inquiries', {
      name: `${prefix} · Khách mới`,
      contact: 'fixture@example.test',
      channel: 'email',
      mode: 'studio',
      people: 1,
      concept: 'Concept kiểm thử',
      preferred_date: '',
      location: '',
      reference: '',
      website: '',
      request_key: randomUUID(),
      moodboard: { items: [], note: '' },
    });
  await writeFile('artifacts/studio/fixtures.json', JSON.stringify({ run, fixtures }, null, 2));
  const page = await admin.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/409/.test(message.text())) errors.push(message.text());
  });
  await page.goto(origin + '/admin/', { waitUntil: 'networkidle' });
  await expect(page.locator('body')).toHaveClass(/studio-admin/);
  await expect(page.getByRole('heading', { name: 'Hôm nay, mình làm gì?' })).toBeVisible();
  await expect(page.locator('.studio-metrics')).toContainText('Việc quá hạn');
  await expect(page.locator('.studio-action-list')).toContainText('cần kiểm tra');
  const beforePaid = (await detail(payment.id)).booking.paid;
  await page
    .locator('.studio-action-list a')
    .filter({ hasText: `${prefix} · Khách báo chuyển khoản` })
    .first()
    .click();
  await expect(page).toHaveURL(/tab=payments/);
  await expect(
    page.getByRole('heading', { name: 'Báo chuyển khoản đang chờ đối soát' }),
  ).toBeVisible();
  assert.equal(
    (await detail(payment.id)).booking.paid,
    beforePaid,
    'Opening payment review must not confirm a transfer',
  );
  await expect(page.locator('.studio-booking-tabs > .p-tabs button')).toHaveCount(6);
  assert.equal(await page.locator('.p-detail-panel').count(), 0);
  await page.goto(origin + '/admin/?view=bookings&queue=overdue', { waitUntil: 'networkidle' });
  await expect(page.locator('.studio-queue-active')).toContainText('Việc quá hạn');
  await expect(
    page.locator('.p-table-title').filter({ hasText: `${prefix} · Hậu kỳ quá hạn` }),
  ).toBeVisible();
  await page.goto(
    origin + '/admin/?view=bookings&q=' + encodeURIComponent(prefix) + '&layout=table',
    { waitUntil: 'networkidle' },
  );
  const target = page.locator(`[data-booking-link="${fixtures['Hậu kỳ quá hạn'].id}"]`);
  await target.scrollIntoViewIfNeeded();
  const oldScroll = await page.evaluate(() => scrollY);
  await target.click();
  await expect(page.locator('.studio-booking-summary h1')).toHaveText('Hậu kỳ quá hạn');
  await page.locator('.studio-next-action .p-button').click();
  await expect(page).toHaveURL(/tab=retouch/);
  await expect(page.locator('.p-retouch-desk')).toBeVisible();
  await page.locator('.studio-back-link').click();
  await expect(page.getByLabel('Tìm booking')).toHaveValue(prefix);
  await expect(target).toBeFocused();
  assert.ok(Math.abs((await page.evaluate(() => scrollY)) - oldScroll) < 5, 'List scroll restored');
  for (const tab of [
    'overview',
    'prepare',
    'photos',
    'retouch',
    'payments',
    'delivery',
    'messages',
    'activity',
  ]) {
    await page.goto(
      origin + `/admin/?view=bookings&booking=${fixtures['Hậu kỳ quá hạn'].id}&tab=${tab}`,
      { waitUntil: 'networkidle' },
    );
    await expect(page.locator('.studio-booking-tabs')).toBeVisible();
    assert.equal(await page.locator('.p-detail-panel').count(), 0);
  }
  // Leaving the retouch desk flushes the latest note before its editor unmounts.
  const retouchId = fixtures['Hậu kỳ quá hạn'].id;
  await page.goto(origin + `/admin/?view=bookings&booking=${retouchId}&tab=overview`, {
    waitUntil: 'networkidle',
  });
  await page.getByRole('button', { name: 'Xem bước Hậu kỳ', exact: true }).click();
  const retouchNote = page.getByLabel('Ghi chú hậu kỳ nội bộ', { exact: true });
  await expect(retouchNote).toBeEnabled();
  const originalNote = await retouchNote.inputValue();
  const editedNote = `Ghi chú chuyển mục ${randomUUID()}`;
  await retouchNote.fill(editedNote);
  await page.getByRole('button', { name: 'Thu chi', exact: true }).click();
  await expect(page).toHaveURL(/tab=payments/);
  assert.equal((await detail(retouchId)).retouch_tasks[0].note, editedNote);
  await page.goBack();
  await expect(retouchNote).toHaveValue(editedNote);
  await retouchNote.fill(originalNote);
  await page.goBack();
  await expect(page).toHaveURL(/tab=overview/);
  assert.equal((await detail(retouchId)).retouch_tasks[0].note, originalNote);
  await page.goForward();
  await expect(retouchNote).toHaveValue(originalNote);
  await page.getByRole('button', { name: 'Xem bước Bàn giao', exact: true }).click();
  await expect(page).toHaveURL(/tab=delivery/);
  assert.equal(
    (await detail(retouchId)).booking.status,
    'retouching',
    'Timeline navigation must not change business status',
  );
  assert.equal((await detail(retouchId)).retouch_tasks[0].note, originalNote);
  // A cancelled navigation keeps manual edits; saving must finish before leaving.
  const editedId = fixtures['Concept đang trao đổi 1'].id;
  await page.goto(origin + `/admin/?view=bookings&booking=${editedId}`, {
    waitUntil: 'networkidle',
  });
  const concept = page.getByLabel('Concept', { exact: true });
  const originalConcept = await concept.inputValue();
  // Browser Back must also wait for the guard before unmounting a dirty tab.
  await page.getByRole('button', { name: 'Chuẩn bị', exact: true }).click();
  const sessionNote = page.getByLabel('Lời dặn riêng', { exact: true });
  await sessionNote.fill('Nội dung chưa lưu khi bấm Back');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.goBack();
  await expect(page).toHaveURL(/tab=prepare/);
  await expect(sessionNote).toHaveValue('Nội dung chưa lưu khi bấm Back');
  page.once('dialog', (dialog) => dialog.accept());
  await page.goBack();
  await expect(concept).toBeVisible();
  assert.equal((await detail(editedId)).booking.session_note, '');
  await concept.fill('Concept chưa lưu');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.locator('.studio-back-link').click();
  await expect(concept).toHaveValue('Concept chưa lưu');
  await expect(page).toHaveURL(new RegExp(`booking=${editedId}`));
  assert.equal((await detail(editedId)).booking.concept, originalConcept);
  const form = concept.locator('xpath=ancestor::form');
  let releaseSave;
  const holdSave = new Promise((resolve) => {
    releaseSave = resolve;
  });
  await page.route('**/api/admin/command', async (route) => {
    if (route.request().postDataJSON()?.action === 'booking_update') await holdSave;
    await route.continue();
  });
  await concept.fill(originalConcept);
  await form.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(form).toHaveAttribute('data-studio-pending', 'true');
  await page.locator('.studio-back-link').click();
  await expect(page).toHaveURL(new RegExp(`booking=${editedId}`));
  releaseSave();
  await expect(form.locator('.p-success')).toBeVisible();
  await page.unroute('**/api/admin/command');
  await page.locator('.studio-back-link').click();
  await expect(page).not.toHaveURL(/booking=/);
  // Explicitly discarding edits leaves the persisted booking unchanged.
  await page.goto(origin + `/admin/?view=bookings&booking=${editedId}`, {
    waitUntil: 'networkidle',
  });
  await concept.fill('Concept bỏ thay đổi');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('.studio-back-link').click();
  await expect(page).not.toHaveURL(/booking=/);
  assert.equal((await detail(editedId)).booking.concept, originalConcept);
  await page.goto(origin + '/admin/', { waitUntil: 'networkidle' });
  assert.equal(
    await page
      .locator('.studio-dashboard')
      .evaluate((el) => getComputedStyle(el).animationDuration),
    '0s',
  );
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.equal(
    await page
      .locator('.studio-dashboard')
      .evaluate((el) => getComputedStyle(el).animationDuration),
    '0.2s',
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [375, 768, 1024, 1366, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const view of [
      'dashboard',
      'inbox',
      'bookings',
      'calendar',
      'customers',
      'reports',
      'content',
      'settings',
    ]) {
      await page.goto(origin + `/admin/?view=${view}`, { waitUntil: 'networkidle' });
      const size = await page.evaluate(() => ({
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
      }));
      assert.ok(
        size.scroll <= size.width + 1,
        `${width}/${view}: page overflow ${JSON.stringify(size)}`,
      );
      geometry.push({ width, view, ...size });
      if (view === 'dashboard') {
        await page.screenshot({ path: `artifacts/studio/dashboard-${width}.png`, fullPage: true });
        if (width >= 768) {
          const bounds = await page.locator('.studio-sidebar-footer').boundingBox();
          assert.ok(
            bounds.y >= 0 && bounds.y + bounds.height <= 901,
            'Sidebar footer stays inside viewport',
          );
        } else {
          await page.getByRole('button', { name: 'Mở điều hướng studio' }).click();
          await expect(page.locator('.studio-mobile-menu')).toBeVisible();
          await page.keyboard.press('Escape');
          await expect(page.getByRole('button', { name: 'Mở điều hướng studio' })).toBeFocused();
        }
      }
    }
    if (width === 375) {
      for (const tab of ['overview', 'retouch', 'payments']) {
        await page.goto(origin + `/admin/?view=bookings&booking=${retouchId}&tab=${tab}`, {
          waitUntil: 'networkidle',
        });
        const size = await page.evaluate(() => ({
          width: innerWidth,
          scroll: document.documentElement.scrollWidth,
        }));
        assert.ok(size.scroll <= size.width + 1, `Mobile booking/${tab} overflow`);
        geometry.push({ width, view: `booking/${tab}`, ...size });
        if (tab === 'overview')
          await page.screenshot({ path: 'artifacts/studio/booking-375.png', fullPage: true });
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const [label, path] of [
    ['dashboard', '/admin/'],
    ['booking', `/admin/?view=bookings&booking=${fixtures['Hậu kỳ quá hạn'].id}`],
    ['inbox', '/admin/?view=inbox'],
    ['reports', '/admin/?view=reports'],
  ]) {
    await page.goto(origin + path, { waitUntil: 'networkidle' });
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    audits.push({
      label,
      violations: result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
    });
    await page.screenshot({ path: `artifacts/studio/${label}-final.png`, fullPage: true });
  }
  const cp = await client.newPage();
  await cp.goto(origin + '/client/', { waitUntil: 'networkidle' });
  await expect(cp.locator('body')).not.toHaveClass(/studio-admin/);
  assert.deepEqual(errors, []);
  assert.ok(
    audits.every((audit) => !audit.violations.length),
    JSON.stringify(audits),
  );
  await writeFile(
    'artifacts/studio/report.json',
    JSON.stringify({ geometry, audits, errors, fixtures }, null, 2),
  );
  console.log(
    'Studio Desk passed: work queues, payment review, booking workspace, URL compatibility, list restoration, unsaved/pending guards, responsive pages, client isolation, and accessibility.',
  );
} finally {
  for (const context of contexts) await context.close();
  await browser.close();
}
