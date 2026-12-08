import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import sharp from 'sharp';

const origin = new URL(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4360').origin;
assert.ok(
  ['localhost', '127.0.0.1'].includes(new URL(origin).hostname),
  'Use a dedicated local verification server.',
);
assert.equal((await fetch(origin)).headers.get('x-melody-development'), 'local');
const email = process.env.MELODY_ADMIN_EMAIL,
  password = process.env.MELODY_DEV_PASSWORD;
assert.ok(email && password, 'Set the local server admin credentials.');
const browser = await chromium.launch({ headless: true });
const admin = await browser.newContext(),
  client = await browser.newContext(),
  outsider = await browser.newContext(),
  guest = await browser.newContext();
// Fresh test tabs would open on the gallery cover; verify-portal-ui covers that screen.
await client.addInitScript(() => {
  try {
    sessionStorage.setItem('melody-gallery-cover', 'seen');
  } catch {}
});
const cp = await client.newPage(),
  ap = await admin.newPage(),
  gp = await guest.newPage();
const failures = [],
  audits = [];
for (const page of [cp, ap, gp]) page.on('pageerror', (error) => failures.push(error.message));
const headers = { Origin: origin };
async function request(context, path, data, expected = 200) {
  const response =
    data === undefined
      ? await context.request.get(origin + path)
      : await context.request.post(origin + path, { headers, data });
  const text = await response.text();
  assert.equal(response.status(), expected, `${path}: ${text.slice(0, 500)}`);
  return response.headers()['content-type']?.includes('application/json')
    ? JSON.parse(text)
    : response;
}
const cmd = (context, action, data = {}, bookingId = booking.id, status = 200) =>
  request(
    context,
    `/api/${context === admin ? 'admin' : 'client'}/command`,
    { action, data, bookingId },
    status,
  );
const read = (context = client, id = booking.id) =>
  request(context, `/api/${context === admin ? 'admin' : 'client'}/data?booking=${id}`);
const unique = randomUUID().slice(0, 8);
let booking, other;
const image = await sharp({
  create: { width: 320, height: 440, channels: 3, background: '#65507e' },
})
  .webp()
  .toBuffer();
async function upload(context, name, purpose = 'message') {
  const response = await context.request.post(
    `${origin}/api/${context === admin ? 'admin' : 'client'}/attachments?booking=${booking.id}`,
    {
      headers,
      multipart: {
        file: { name, mimeType: 'image/webp', buffer: image },
        purpose,
        bookingId: booking.id,
      },
    },
  );
  assert.equal(response.status(), 200, await response.text());
  return response.json();
}
async function audit(page, label) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  audits.push({
    label,
    violations: result.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
  });
  assert.equal(result.violations.length, 0, `${label}: ${JSON.stringify(audits.at(-1))}`);
}
async function fit(page, width, height, label) {
  await page.setViewportSize({ width, height });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    .toBe(true);
  await page.screenshot({ path: `artifacts/client-upgrade/${label}.png` });
  if (width > 350 && height > 500)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 2),
      `${label}: document should fit the viewport`,
    );
}
try {
  await mkdir('artifacts/client-upgrade', { recursive: true });
  await request(admin, '/api/admin/login', { email, password });
  const create = (name) =>
    request(admin, '/api/admin/command', {
      action: 'booking_create',
      data: {
        name,
        contact: `${unique}@example.test`,
        channel: 'email',
        mode: 'studio',
        people: 1,
        concept: `Client upgrade ${unique}`,
        location: 'Local studio',
        reference: '',
        depositPercent: 25,
      },
    });
  booking = await create(`Upgrade ${unique}`);
  other = await create(`Other ${unique}`);
  await request(outsider, '/api/client/login', { code: other.code, access: other.access });
  await request(outsider, `/api/client/data?booking=${booking.id}`, undefined, 401);
  await cp.goto(`${origin}/client/login/`, { waitUntil: 'networkidle' });
  await cp.getByRole('button', { name: 'Email của tôi', exact: true }).click();
  await cp.getByLabel('Email của bạn', { exact: true }).fill(`login-${unique}@example.test`);
  await cp.getByRole('button', { name: 'Gửi mã đăng nhập email', exact: true }).click();
  await expect(cp.getByLabel('Mã xác minh email', { exact: true })).toBeVisible();
  await fit(cp, 1440, 900, 'email-login-desktop');
  await fit(cp, 1366, 650, 'email-login-short-laptop');
  await fit(cp, 390, 844, 'email-login-mobile');
  await audit(cp, 'email OTP login mobile');
  await cp.goto(`${origin}/client/login/`, { waitUntil: 'networkidle' });
  await cp.getByLabel('Mã booking', { exact: true }).fill(booking.code);
  await cp.getByLabel('Mã truy cập', { exact: true }).fill(booking.access);
  await cp.getByRole('button', { name: 'Mở booking của tôi', exact: true }).click();
  await expect(cp.locator('.p-booking-header')).toContainText(booking.code);
  await cp.goto(`${origin}/client/?booking=${booking.id}&tab=prepare`, {
    waitUntil: 'networkidle',
  });
  await cp.getByLabel('Ý tưởng chung', { exact: true }).fill('Một buổi chụp ánh sáng tự nhiên');
  await cp.getByLabel('Mức retouch mong muốn', { exact: true }).fill('Giữ texture da');
  await expect.poll(async () => (await read()).upgrade.preferences.retouch).toBe('Giữ texture da');
  await cp.getByRole('button', { name: 'Gửi brief để thống nhất', exact: true }).click();
  let detail = await read();
  await expect
    .poll(async () => {
      const d = await read();
      return d.upgrade.brief_submitted_version === d.upgrade.brief_version;
    })
    .toBe(true);
  detail = await read();
  await cmd(admin, 'brief_approve', { expected_version: detail.upgrade.brief_version });
  const mood = await upload(client, 'reference.webp', 'moodboard');
  const avifResponse = await client.request.post(
    `${origin}/api/client/attachments?booking=${booking.id}`,
    {
      headers,
      multipart: {
        file: {
          name: 'reference.avif',
          mimeType: 'image/avif',
          buffer: await sharp(image).avif().toBuffer(),
        },
        purpose: 'moodboard',
        bookingId: booking.id,
      },
    },
  );
  assert.equal(avifResponse.status(), 200, await avifResponse.text());
  assert.equal((await avifResponse.json()).content_type, 'image/webp');
  detail = await read();
  await cmd(client, 'brief_save', {
    expected_version: detail.upgrade.brief_version,
    note: 'Reference mới',
    preferences: detail.upgrade.preferences,
    items: [{ key: `attachment:${mood.id}`, note: 'Ánh sáng' }],
  });
  assert.equal((await read()).upgrade.brief_approved_version, null);
  await request(admin, `/api/admin/attachments/${mood.id}?booking=${booking.id}`);
  await request(outsider, `/api/client/attachments/${mood.id}?booking=${other.id}`, undefined, 404);
  const before = (await read()).booking.total;
  const proposal = await cmd(admin, 'charge_propose', {
    expected_version: 0,
    title: 'Thuê studio thêm',
    amount: 100000,
    note: 'Thêm một giờ',
    request_key: randomUUID(),
  });
  assert.equal((await read()).booking.total, before);
  await cp.goto(`${origin}/client/?booking=${booking.id}&tab=payments`, {
    waitUntil: 'networkidle',
  });
  await cp.getByRole('button', { name: 'Gửi quyết định về chi phí', exact: true }).click();
  await expect.poll(async () => (await read()).booking.total).toBe(before + 100000);
  await cmd(
    client,
    'charge_reply',
    { id: proposal.id, expected_version: 1, approved: true, response: '' },
    booking.id,
    409,
  );
  const attachment = await upload(client, 'wardrobe.webp');
  await request(
    outsider,
    `/api/client/attachments/${attachment.id}?booking=${other.id}`,
    undefined,
    404,
  );
  const message = await cmd(client, 'message', {
    body: 'Trang phục tham khảo',
    attachments: [attachment.id],
  });
  await cmd(admin, 'message', { body: 'Đã nhận reference', reply_to: message.id, attachments: [] });
  await request(client, `/api/client/attachments/${attachment.id}?booking=${booking.id}`);
  const pdf = Buffer.from(
    '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF',
  );
  const pdfResponse = await client.request.post(
    `${origin}/api/client/attachments?booking=${booking.id}`,
    {
      headers,
      multipart: {
        file: { name: 'receipt.pdf', mimeType: 'application/pdf', buffer: pdf },
        purpose: 'message',
        bookingId: booking.id,
      },
    },
  );
  assert.equal(pdfResponse.status(), 200, await pdfResponse.text());
  const receipt = await pdfResponse.json();
  const downloaded = await request(
    client,
    `/api/client/attachments/${receipt.id}?booking=${booking.id}`,
  );
  assert.match(downloaded.headers()['content-disposition'], /attachment/);
  // Verify OTP via the actual UI and local-only, authenticated inbox; no real email is sent.
  await cp.getByRole('button', { name: 'Hồ sơ của tôi', exact: true }).click();
  const ownerEmail = `owner-${unique}@example.test`;
  await cp.getByLabel('Email của bạn', { exact: true }).fill(ownerEmail);
  await cp.getByRole('button', { name: 'Gửi mã đăng nhập email', exact: true }).click();
  const inbox = await request(admin, '/api/admin/email-inbox');
  const otp = inbox.messages.find((m) => m.email === ownerEmail).code;
  await cp.getByLabel('Mã xác minh email', { exact: true }).fill(otp);
  await cp.getByRole('button', { name: 'Xác minh mã email', exact: true }).click();
  await expect(cp.getByRole('heading', { name: 'Buổi chụp của tôi', exact: true })).toBeVisible();
  await cp.getByLabel('Mã booking cần liên kết', { exact: true }).fill(booking.code);
  await cp.getByLabel('Mã truy cập booking cần liên kết', { exact: true }).fill(booking.access);
  await cp.getByRole('button', { name: 'Liên kết booking', exact: true }).click();
  await expect(cp.locator('.p-booking-header')).toContainText(booking.code);
  const profile = await request(client, '/api/client/account');
  await request(client, '/api/client/account/save', {
    expected_version: profile.account.version,
    preferences: (await read()).upgrade.preferences,
    notifications: { messages: true, proofs: true, agreement: true },
  });
  await cmd(admin, 'message', { body: 'Email test event', attachments: [] });
  assert.ok((await read(admin)).upgrade.email_outbox.length > 0);
  await request(outsider, '/api/client/account/request', {
    email: `outsider-${unique}@example.test`,
  });
  const inbox2 = await request(admin, '/api/admin/email-inbox');
  await request(outsider, '/api/client/account/verify', {
    email: `outsider-${unique}@example.test`,
    code: inbox2.messages.find((m) => m.email === `outsider-${unique}@example.test`).code,
  });
  await request(
    outsider,
    '/api/client/account/claim',
    { code: booking.code, access: booking.access },
    409,
  );
  // Two bookings linked to one account; explicit booking access also works in another browser tab.
  const secondOwned = await create(`Second owned ${unique}`);
  await request(client, '/api/client/account/claim', {
    code: secondOwned.code,
    access: secondOwned.access,
  });
  assert.equal((await request(client, '/api/client/account')).bookings.length, 2);
  assert.equal((await read(client, booking.id)).booking.id, booking.id);
  await cmd(client, 'brief_submit', { expected_version: (await read()).upgrade.brief_version });
  await request(client, '/api/client/account/select', { bookingId: booking.id });
  const start = new Date(Date.now() + (1000 + Math.floor(Math.random() * 500)) * 86400000);
  const end = new Date(start.getTime() + 3600000);
  await cmd(admin, 'booking_update', {
    concept: `Client upgrade ${unique}`,
    location: 'Local studio',
    reference: '',
    internal_notes: '',
    starts_at: start.toISOString(),
    ends_at: end.toISOString(),
    retouch_due: null,
  });
  await cmd(admin, 'booking_status', { status: 'awaiting_deposit' });
  await cmd(admin, 'payment_create', {
    amount: (await read()).booking.quote.deposit,
    kind: 'payment',
    note: 'Local payment',
    request_key: randomUUID(),
  });
  await cmd(admin, 'booking_status', { status: 'confirmed' });
  await cmd(admin, 'booking_status', { status: 'shot' });
  for (let i = 0; i < 27; i++) {
    const response = await admin.request.post(origin + '/api/admin/upload', {
      headers,
      multipart: {
        file: { name: 'preview.webp', mimeType: 'image/webp', buffer: image },
        filename: `frame-${String(i).padStart(2, '0')}.jpg`,
        kind: 'solo',
        bookingId: booking.id,
      },
    });
    assert.equal(response.status(), 200, await response.text());
  }
  assert.equal((await read()).photos.length, 0);
  await cmd(admin, 'album_publish');
  detail = await read();
  const first = detail.photos[0],
    hiddenPhoto = detail.photos[1];
  await cmd(admin, 'photo_group', {
    photos: detail.photos.slice(0, 5).map((p) => p.id),
    group: 'Outfit A',
  });
  await cmd(admin, 'photo_group', {
    photos: detail.photos.slice(5).map((p) => p.id),
    group: 'Outfit B',
  });
  const invitation = await cmd(client, 'companion_create', {
    name: 'Friend',
    groups: ['Outfit A'],
    request_key: randomUUID(),
  });
  await gp.goto(`${origin}/client/companion/#${invitation.invitation}`, {
    waitUntil: 'networkidle',
  });
  await expect(gp.getByRole('button', { name: '♡ Bình chọn ảnh này' }).first()).toBeEnabled();
  assert.equal(new URL(gp.url()).hash, '');
  assert.equal((await request(guest, '/api/client/companion/data')).photos.length, 5);
  await request(guest, `/api/client/companion/media/${detail.photos[6].id}`, undefined, 409);
  await gp.getByRole('button', { name: '♡ Bình chọn ảnh này' }).first().click();
  await expect.poll(async () => (await read()).upgrade.votes.length).toBe(1);
  await request(guest, `/api/client/data?booking=${booking.id}`, undefined, 401);
  await cp.goto(`${origin}/client/?booking=${booking.id}&tab=photos`, { waitUntil: 'networkidle' });
  await expect(cp.getByRole('button', { name: 'Trang sau', exact: true })).toBeVisible();
  await cp.getByLabel('Tìm tên file ảnh', { exact: true }).fill('frame-00');
  await expect(cp.locator('.sheet-grid .sheet-frame')).toHaveCount(1);
  await cp.getByRole('button', { name: 'Xem frame-00.jpg', exact: true }).click();
  await expect(cp.locator('dialog[open]')).toBeVisible();
  // "Not sure" is a mark in the loupe now (key U), next to favourite and select.
  await cp
    .locator('dialog.loupe')
    .getByRole('button', { name: /^Đang phân vân/ })
    .click();
  await cp.keyboard.press('Escape');
  await expect
    .poll(async () =>
      (await read()).upgrade.progress.some((p) => p.photo_id === first.id && p.seen),
    )
    .toBe(true);
  await expect
    .poll(async () =>
      (await read()).upgrade.progress.some((p) => p.photo_id === first.id && p.uncertain),
    )
    .toBe(true);
  await cp.getByLabel('Tìm tên file ảnh', { exact: true }).fill('');
  await audit(cp, 'photo selection desktop');
  await fit(cp, 1440, 900, 'photos-desktop');
  await fit(cp, 1366, 650, 'photos-short-laptop');
  await fit(cp, 390, 844, 'photos-mobile');
  await audit(cp, 'photo selection mobile');
  await fit(cp, 320, 568, 'photos-small-mobile');
  await cp.setViewportSize({ width: 1366, height: 650 });
  // Increased text size and short viewport simulate text zoom and keyboard availability.
  await cp.addStyleTag({ content: ':root{font-size:32px}' });
  assert.ok(
    await cp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    'text zoom must not overflow horizontally',
  );
  await cp.screenshot({ path: 'artifacts/client-upgrade/photos-text-zoom.png' });
  await cp.goto(`${origin}/client/?booking=${booking.id}&tab=prepare`, {
    waitUntil: 'networkidle',
  });
  await fit(cp, 390, 420, 'prepare-keyboard');
  detail = await read();
  await cmd(client, 'selection_save', {
    expected_version: detail.booking.selection_version,
    selections: [
      { photo_id: first.id, note: '' },
      { photo_id: hiddenPhoto.id, note: '' },
    ],
    note: '',
  });
  detail = await read();
  await cmd(client, 'selection_lock', {
    expected_version: detail.booking.selection_version,
    expected_total: detail.booking.total,
  });
  await request(guest, '/api/client/companion/vote', { photo_id: first.id, vote: false }, 409);
  await cmd(admin, 'booking_status', { status: 'retouching' });
  const proofs = [];
  for (const photo of [first, hiddenPhoto]) {
    const response = await admin.request.post(origin + '/api/admin/upload', {
      headers,
      multipart: {
        file: { name: 'sample.webp', mimeType: 'image/webp', buffer: image },
        filename: 'sample.webp',
        kind: 'solo',
        bookingId: booking.id,
        proofPhotoId: photo.id,
        request_key: randomUUID(),
        change_note: 'Sample retouch',
      },
    });
    assert.equal(response.status(), 200, await response.text());
    proofs.push(await response.json());
  }
  await cmd(admin, 'sample_settings', { expected_version: 0, required: true, reason: '' });
  await cmd(admin, 'sample_publish', {
    expected_version: 1,
    proofs: [proofs[0].id],
    note: 'Warm tone',
  });
  assert.equal((await read()).proofs.length, 1);
  await request(
    client,
    `/api/client/media/${proofs[1].id}?booking=${booking.id}&proof=1`,
    undefined,
    404,
  );
  await cmd(admin, 'delivery_update', {
    drive_url: 'https://drive.google.com/drive/folders/client-upgrade-test',
  });
  await cmd(admin, 'booking_status', { status: 'delivered' }, booking.id, 409);
  await cp.goto(`${origin}/client/?booking=${booking.id}&tab=delivery`, {
    waitUntil: 'networkidle',
  });
  await cp.setViewportSize({ width: 1440, height: 900 });
  await expect(cp.getByRole('button', { name: 'Gửi phản hồi mẫu', exact: true })).toBeVisible();
  await cp.getByRole('button', { name: 'Gửi phản hồi mẫu', exact: true }).click();
  await expect.poll(async () => (await read()).upgrade.sample_status).toBe('approved');
  assert.equal((await read()).revisions.length, 0);
  await audit(cp, 'sample approval');
  await cp.getByRole('region', { name: 'Duyệt retouch mẫu', exact: true }).scrollIntoViewIfNeeded();
  await cp.screenshot({ path: 'artifacts/client-upgrade/sample-approved.png' });
  await cmd(admin, 'booking_status', { status: 'delivered' });
  await cmd(client, 'companion_revoke', { id: invitation.id });
  await request(guest, '/api/client/companion/data', undefined, 401);
  await request(guest, `/api/client/companion/media/${first.id}`, undefined, 401);
  await cp.goto(`${origin}/client/?booking=${booking.id}&view=account`, {
    waitUntil: 'networkidle',
  });
  await fit(cp, 1440, 900, 'account-desktop');
  await audit(cp, 'account desktop');
  await fit(cp, 390, 844, 'account-mobile');
  await ap.goto(`${origin}/admin/?view=bookings&booking=${booking.id}&tab=prepare`, {
    waitUntil: 'networkidle',
  });
  await expect(ap.locator('.p-booking-header')).toContainText(booking.code);
  await audit(ap, 'admin preparation');
  await ap.screenshot({ path: 'artifacts/client-upgrade/admin-preparation.png' });
  assert.deepEqual(failures, [], 'No browser exceptions');
  console.log(
    'Client upgrade passed: legacy + email login, multi-booking, brief versioning, charge approval, private uploads/replies, photo review, companion boundaries, sample approval and responsive/a11y checks.',
  );
} finally {
  await writeFile('artifacts/client-upgrade/accessibility.json', JSON.stringify(audits, null, 2));
  await browser.close();
}
