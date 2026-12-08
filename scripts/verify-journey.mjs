// Synthetic fixtures only; never runs against a remote or production server.
import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
const origin = new URL(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4333/').origin;
assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
assert.equal((await fetch(origin)).headers.get('x-melody-development'), 'local');
const browser = await chromium.launch({ headless: true });
const admin = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  }),
  client = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  }),
  publicContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
// Fresh test tabs would open on the gallery cover; verify-portal-ui covers that screen.
await client.addInitScript(() => {
  try {
    sessionStorage.setItem('melody-gallery-cover', 'seen');
  } catch {}
});
const errors = [],
  audits = [];
for (const ctx of [admin, client, publicContext])
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
await mkdir('artifacts/journey', { recursive: true });
async function req(ctx, path, data, status = 200) {
  const r =
    data === undefined
      ? await ctx.request.get(origin + path)
      : await ctx.request.post(origin + path, { headers: { Origin: origin }, data });
  assert.equal(r.status(), status, `${path}: ${await r.text()}`);
  return r.headers()['content-type']?.includes('application/json') ? r.json() : r;
}
async function command(action, data = {}, bookingId) {
  if (['content_save', 'content_publish'].includes(action) && data.expected_version === undefined)
    data = { ...data, expected_version: (await req(admin, '/api/admin/data')).draft_revision };
  return req(admin, '/api/admin/command', { action, data, ...(bookingId ? { bookingId } : {}) });
}
async function check(page, label) {
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    true,
    `overflow ${label}`,
  );
  const a = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  audits.push({
    label,
    violations: a.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
  });
}
const fixture = await sharp({
  create: { width: 800, height: 1000, channels: 3, background: '#72628d' },
})
  .jpeg()
  .toBuffer();
const fixtureAfter = await sharp({
  create: { width: 800, height: 1000, channels: 3, background: '#9c7cad' },
})
  .jpeg()
  .toBuffer();
async function upload(filename, bookingId, photoId, key = randomUUID(), buffer = fixture) {
  const r = await admin.request.post(origin + '/api/admin/upload', {
    headers: { Origin: origin },
    multipart: {
      ...(bookingId ? { bookingId, kind: 'solo' } : {}),
      ...(photoId
        ? { proofPhotoId: photoId, request_key: key, change_note: 'Đã cân chỉnh ánh sáng' }
        : {}),
      filename,
      file: { name: filename, mimeType: 'image/jpeg', buffer },
    },
  });
  assert.equal(r.status(), 200, await r.text());
  return r.json();
}
let original, b;
const page = await admin.newPage(),
  cp = await client.newPage(),
  pub = await publicContext.newPage();
try {
  await req(admin, '/api/admin/login', {
    email: process.env.MELODY_ADMIN_EMAIL,
    password: process.env.MELODY_DEV_PASSWORD,
  });
  original = await req(admin, '/api/admin/data');
  const first = await upload('public-before.jpg'),
    after = await upload('public-after.jpg', null, null, undefined, fixtureAfter),
    loose = await upload('public-loose.jpg');
  const project = {
    id: randomUUID(),
    slug: `journey-${randomUUID().slice(0, 8)}`,
    title: 'Câu chuyện thử UI v3',
    category: 'Portrait',
    mood: 'Dịu dàng',
    cover: first.url,
    focal: { x: 50, y: 50 },
    story: 'Ảnh màu tổng hợp để kiểm tra UI, không phải portfolio.',
    preparation: ['Trang phục sáng'],
    photos: [{ url: first.url, alt: 'Khung màu tổng hợp trước' }],
    feedback: [],
    recommended: 'studio',
    comparisons: [
      {
        id: randomUUID(),
        before: first.url,
        after: after.url,
        alt: 'So sánh khung màu tổng hợp',
        note: 'Điều chỉnh ánh sáng minh họa',
      },
    ],
  };
  const content = {
    ...original.published,
    projects: [project],
    featuredProjectIds: [project.id],
    portfolio: [
      {
        url: first.url,
        title: 'Trong project',
        alt: 'Màu tổng hợp',
        category: 'Portrait',
        credit: '',
      },
      {
        url: loose.url,
        title: 'Ảnh lẻ tổng hợp',
        alt: 'Khung màu để kiểm tra',
        category: 'Portrait',
        credit: '',
      },
    ],
    demoPhotos: [],
  };
  await command('content_save', { content });
  await command('content_publish');
  const noJS = await browser.newContext({ javaScriptEnabled: false });
  const plain = await noJS.newPage();
  await plain.goto(origin + '/');
  await expect(plain.locator('[data-work-panel=photos]')).toBeVisible();
  await expect(plain.locator('[data-work-controls]')).toBeHidden();
  await noJS.close();
  await pub.goto(origin + '/');
  await pub.getByRole('button', { name: 'Theo bộ ảnh', exact: true }).waitFor();
  await expect(pub.locator('.project-cover')).toHaveCount(1);
  await expect(pub.locator('[data-work-panel=photos]')).toBeHidden();
  await pub.getByRole('button', { name: 'Ảnh lẻ', exact: true }).click();
  await expect(pub.locator('[data-work-panel=photos] .gallery-card')).toHaveCount(1);
  await pub.getByRole('button', { name: 'Theo bộ ảnh', exact: true }).click();
  await pub.locator('.project-cover [data-moodboard-pick]').click();
  await pub.getByRole('button', { name: /Ý tưởng của bạn/ }).click();
  await expect(pub.getByRole('dialog')).toBeVisible();
  await pub.getByLabel('Điều bạn thích ở ảnh này').fill('Ánh sáng dịu');
  await pub.getByLabel('Câu chuyện bạn muốn kể').fill('Màu tím và tĩnh lặng');
  await check(pub, 'moodboard mobile');
  await pub.screenshot({ path: 'artifacts/journey/moodboard.png' });
  await pub.getByRole('button', { name: 'Đóng', exact: true }).click();
  await pub.reload();
  await pub.getByRole('button', { name: /Ý tưởng của bạn/ }).click();
  await expect(pub.getByLabel('Điều bạn thích ở ảnh này')).toHaveValue('Ánh sáng dịu');
  await pub.getByRole('button', { name: 'Đóng', exact: true }).click();
  const requestName = `Journey ${randomUUID().slice(0, 6)}`;
  await pub.locator('#booking-mode').selectOption('studio');
  await pub.locator('[data-brief-next]').click();
  await pub.locator('#booking-concept').fill('Story');
  await pub.locator('[data-brief-next]').click();
  await pub.locator('#booking-name').fill(requestName);
  await pub.locator('#booking-contact').fill('journey@example.test');
  await pub.locator('#booking-channel').selectOption('email');
  await pub.locator('[data-send-request]').click();
  await expect(pub.locator('[data-request-status]')).toContainText('đã nhận được yêu cầu');
  await expect(pub.getByRole('button', { name: /Ý tưởng của bạn/ })).toContainText('0/8');
  const inquiry = (await req(admin, '/api/admin/data')).inquiries.find(
    (i) => i.name === requestName,
  );
  assert.equal(inquiry.moodboard.items[0].note, 'Ánh sáng dịu');
  b = await command('booking_create', {
    name: inquiry.name,
    contact: inquiry.contact,
    channel: 'email',
    mode: 'studio',
    people: 1,
    concept: 'Story',
    location: 'HCM',
    reference: '',
    depositPercent: 25,
    request_id: inquiry.id,
  });
  const detail = () => req(admin, `/api/admin/data?booking=${b.id}`);
  assert.equal((await detail()).booking.moodboard.note, 'Màu tím và tĩnh lặng');
  const sessionStart = Date.now() + 10000 + Math.floor(Math.random() * 70000000),
    start = new Date(sessionStart).toISOString(),
    end = new Date(sessionStart + 1000).toISOString();
  await command(
    'booking_update',
    {
      concept: 'Story',
      location: 'HCM, Quận 1',
      reference: '',
      internal_notes: 'Private fixture',
      starts_at: start,
      ends_at: end,
      retouch_due: null,
    },
    b.id,
  );
  await command('session_update', { note: 'Mang áo khoác', checklist: ['Giày thoải mái'] }, b.id);
  await command('booking_status', { status: 'awaiting_deposit' }, b.id);
  await command(
    'payment_create',
    { amount: 125000, kind: 'payment', note: 'Synthetic deposit', request_key: randomUUID() },
    b.id,
  );
  await command('booking_status', { status: 'confirmed' }, b.id);
  await req(client, '/api/client/login', { code: b.code, access: b.access });
  await cp.goto(origin + '/client/');
  await expect(cp.locator('.p-session-companion')).toContainText('Mang áo khoác');
  const ics = await req(client, '/api/client/calendar.ics');
  assert.match(await ics.text(), /BEGIN:VEVENT/);
  await req(publicContext, '/api/client/calendar.ics', undefined, 401);
  await check(cp, 'day of session');
  await command('booking_status', { status: 'shot' }, b.id);
  await upload('IMG_001.JPG', b.id);
  await upload('IMG_002.JPG', b.id);
  await command('album_publish', {}, b.id);
  await cp.goto(origin + '/client/?tab=photos');
  await expect(cp.locator('.sheet-favorite').first()).toBeEnabled();
  const d = await detail(),
    f = d.photos[0],
    total = d.booking.total;
  await cp.locator('.sheet-favorite').first().click();
  await expect.poll(async () => (await detail()).favorites.length).toBe(1);
  assert.equal((await detail()).booking.total, total);
  assert.equal((await detail()).selections.length, 0);
  const cp2 = await client.newPage();
  await cp2.goto(origin + '/client/?tab=photos');
  await expect(cp2.locator('.sheet-favorite').first()).toBeEnabled();
  await cp.locator('.sheet-favorite').nth(1).click();
  await expect.poll(async () => (await detail()).favorites.length).toBe(2);
  await cp2.locator('.sheet-favorite').first().click();
  await expect(cp2.getByRole('heading', { name: /cần đối chiếu/i })).toBeVisible();
  await cp2.close();
  // Fail at the fetch boundary before any bytes can reach the server. Browser
  // request cancellation alone can race a server commit (a lost acknowledgement).
  await cp.evaluate(() => {
    const nativeFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (url.pathname === '/api/client/command')
        return Promise.reject(new TypeError('Synthetic offline transport'));
      return nativeFetch(input, init);
    };
  });
  await client.setOffline(true);
  await cp.locator('.sheet-favorite').first().click();
  await expect(cp.getByText(/Yêu thích: Chưa lưu lên máy chủ/)).toBeVisible();
  assert.equal((await detail()).favorites.length, 2);
  await expect
    .poll(() =>
      cp.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const r = indexedDB.open('melody-drafts-v2');
            r.onsuccess = () => {
              const q = r.result.transaction('drafts').objectStore('drafts').getAll();
              q.onsuccess = () => {
                resolve(q.result.find((x) => x.key.startsWith('favorites:'))?.value.length);
                r.result.close();
              };
            };
            r.onerror = () => reject(r.error);
          }),
      ),
    )
    .toBe(1);
  await cp.close();
  assert.equal(client.pages().length, 0);
  assert.equal((await detail()).favorites.length, 2);
  await client.setOffline(false);
  assert.equal((await detail()).favorites.length, 2);
  const restored = await client.newPage();
  await restored.goto(origin + '/client/?tab=photos');
  await expect(restored.locator('.sheet-frame')).toHaveCount(2);

  await restored.getByRole('button', { name: 'Khôi phục bản trên thiết bị', exact: true }).click();
  await expect.poll(async () => (await detail()).favorites.length).toBe(1);
  await restored.locator('.sheet-caption input[type=checkbox]').first().check();
  await restored.locator('.sheet-caption input[type=checkbox]').nth(1).check();
  await expect.poll(async () => (await detail()).selections.length).toBe(2);
  const selected = await detail();
  await req(client, '/api/client/command', {
    action: 'selection_lock',
    data: { expected_version: selected.booking.selection_version },
  });
  await restored.close();
  await page.goto(origin + `/admin/?view=bookings&booking=${b.id}&tab=retouch`);
  await expect(page.getByLabel('Ghi chú hậu kỳ nội bộ')).toBeEnabled();
  await page.getByLabel('Ghi chú hậu kỳ nội bộ').fill('Tập trung tóc bên trái');
  await page.getByLabel('Trạng thái frame', { exact: true }).selectOption('in_progress');
  await expect
    .poll(async () => (await detail()).retouch_tasks[0]?.note)
    .toBe('Tập trung tóc bên trái');
  assert.deepEqual((await req(client, '/api/client/data')).retouch_tasks, []);
  await page.locator('.p-batch-upload summary').click();
  await page.getByLabel('Chọn các bản retouch').setInputFiles([
    { name: 'img_001.jpg', mimeType: 'image/jpeg', buffer: fixtureAfter },
    { name: 'img_002.jpg', mimeType: 'image/jpeg', buffer: fixtureAfter },
  ]);
  await expect(page.locator('.p-batch-row')).toHaveCount(2);
  await expect(page.locator('.p-batch-row select').first()).not.toHaveValue('');
  await page.getByRole('button', { name: 'Upload / thử lại file chưa xong' }).click();
  await expect.poll(async () => (await detail()).proofs.length).toBe(2);
  const uploadKey = randomUUID();
  const v = await upload('proof.jpg', b.id, f.id, uploadKey, fixture);
  const retry = await upload('proof.jpg', b.id, f.id, uploadKey, fixture);
  assert.equal(v.id, retry.id);
  assert.equal((await detail()).proofs.length, 3);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    if (width <= 700) {
      const sw = page.getByRole('button', { name: 'Xem frame đang làm', exact: true });
      if (await sw.isVisible()) await sw.click();
    }
    await check(page, `retouch desk ${width}`);
    await page.screenshot({ path: `artifacts/journey/desk-${width}.png`, fullPage: true });
  }
  await command('booking_status', { status: 'retouching' }, b.id);
  await command(
    'delivery_update',
    { drive_url: 'https://drive.google.com/drive/folders/journey-fixture' },
    b.id,
  );
  await command(
    'delivery_presentation',
    { title: 'Một câu chuyện màu tím', note: 'Cảm ơn bạn đã đồng hành.', cover: v.id },
    b.id,
  );
  await command('booking_status', { status: 'delivered' }, b.id);
  const delivery = await client.newPage();
  await delivery.goto(origin + '/client/?tab=delivery');
  await expect(delivery.locator('.p-delivery-cover')).toContainText('Một câu chuyện màu tím');
  await delivery.getByLabel('Góp ý sau buổi chụp').fill('Trải nghiệm dễ dùng.');
  await delivery.getByRole('button', { name: 'Gửi góp ý riêng', exact: true }).click();
  await expect.poll(async () => (await detail()).feedback.length).toBe(1);
  const card = delivery.locator('.p-consent-item').filter({ hasText: 'Bản 2' });
  await card.getByRole('checkbox').check();
  await card.getByLabel('Tên / credit được phép hiển thị').fill('Khách demo');
  await card.getByRole('button', { name: 'Lưu quyền giới thiệu ảnh', exact: true }).click();
  await expect.poll(async () => (await detail()).consents.length).toBe(1);
  let consent = (await detail()).consents[0];
  assert.equal(consent.proof_id, v.id);
  await command(
    'consent_resolve',
    {
      id: consent.id,
      expected_version: consent.version,
      status: 'approved',
      response: 'Đồng ý sử dụng trên web',
    },
    b.id,
  );
  consent = (await detail()).consents[0];
  const imported = await req(admin, '/api/admin/import-proof', {
    bookingId: b.id,
    consentId: consent.id,
  });
  assert.ok(imported.url);
  let current = (await req(admin, '/api/admin/data')).draft;
  current = { ...current, heroImage: imported.url };
  await command('content_save', { content: current });
  await command('content_publish');
  await req(client, '/api/client/command', {
    action: 'consent_save',
    data: {
      proof_id: consent.proof_id,
      credit: consent.credit,
      allow: false,
      expected_version: consent.version,
    },
  });
  consent = (await detail()).consents[0];
  let ov = await req(admin, '/api/admin/data');
  await req(
    admin,
    '/api/admin/command',
    { action: 'content_publish', data: { expected_version: ov.draft_revision } },
    409,
  );
  await req(
    admin,
    '/api/admin/command',
    {
      action: 'consent_resolve',
      bookingId: b.id,
      data: {
        id: consent.id,
        expected_version: consent.version,
        status: 'withdrawn',
        response: 'Đã gỡ',
      },
    },
    409,
  );
  current.heroImage = '';
  await command('content_save', { content: current });
  await command('content_publish');
  await command(
    'consent_resolve',
    { id: consent.id, expected_version: consent.version, status: 'withdrawn', response: 'Đã gỡ' },
    b.id,
  );
  await command('booking_status', { status: 'retouching' }, b.id);
  assert.equal((await req(client, '/api/client/data')).proofs.length, 3);
  await delivery.reload();
  await delivery.getByRole('button', { name: 'So sánh phiên bản', exact: true }).click();
  await expect(delivery.getByRole('slider')).toBeVisible();
  await check(delivery, 'delivery and proof comparison');
  await delivery.screenshot({ path: 'artifacts/journey/delivery.png', fullPage: true });
  await page.goto(origin + '/admin/?view=inbox');
  await expect(page.getByRole('heading', { name: 'Hộp việc', exact: true })).toBeVisible();
  await check(page, 'pending inbox');
  await command('notifications_read');
  assert.ok(
    (await req(admin, '/api/admin/inbox?kind=feedback')).items.some((i) => i.booking_id === b.id),
  );
  await page.goto(origin + '/admin/?view=content');
  await page.locator('.p-history-panel summary').click();
  await expect(page.locator('.p-history-row').first()).toBeVisible();
  await page.locator('.p-history-row').first().click();
  await expect(
    page.getByRole('button', { name: 'Khôi phục bản này thành bản nháp', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Khôi phục bản này thành bản nháp', exact: true }).click();
  await expect
    .poll(async () =>
      (await req(admin, '/api/admin/content-history')).items.some(
        (h) => h.reason === 'before_restore',
      ),
    )
    .toBe(true);
  await page.getByLabel('Trang đang preview').selectOption(project.slug);
  await expect(page.locator('.p-preview-frame iframe').last()).toHaveAttribute(
    'src',
    new RegExp(`/work/${project.slug}/`),
  );
  await check(page, 'CMS history and project preview');
  const history = await req(admin, '/api/admin/content-history');
  await req(publicContext, '/api/admin/content-history', undefined, 401);
  await req(publicContext, `/admin/preview/?revision=${history.items[0].id}`, undefined, 403);
  const preview = await req(admin, `/admin/preview/work/${project.slug}/`);
  assert.match(preview.headers()['x-robots-tag'], /noindex/);
  assert.equal(preview.headers()['x-frame-options'], 'SAMEORIGIN');
  await pub.goto(origin + `/work/${project.slug}/`);
  await expect(pub.getByRole('slider')).toBeVisible();
  await pub.getByRole('slider').fill('25');
  await check(pub, 'public before after');
  const posts = [];
  pub.on('request', (r) => {
    if (r.method() === 'POST') posts.push(r.url());
  });
  await pub.goto(origin + '/demo/');
  await expect(pub.locator('.p-photo')).toHaveCount(12);
  await pub.locator('.p-favorite-button').first().click();
  await pub.locator('.p-photo-caption input').first().check();
  await pub.getByRole('button', { name: 'Xem lại & chốt demo', exact: true }).click();
  await pub.getByRole('button', { name: 'Chốt trong demo', exact: true }).click();
  await expect(pub.locator('.p-demo-finish')).toBeVisible();
  assert.deepEqual(posts, []);
  for (const width of [320, 390, 768, 1440]) {
    await pub.setViewportSize({ width, height: 1000 });
    await check(pub, `demo ${width}`);
    await pub.screenshot({ path: `artifacts/journey/demo-${width}.png`, fullPage: true });
  }
  assert.match((await req(publicContext, '/demo/')).headers()['x-robots-tag'], /noindex/);
  assert.deepEqual(errors, []);
  assert.deepEqual(
    audits.flatMap((a) => a.violations),
    [],
    JSON.stringify(audits.filter((a) => a.violations.length)),
  );
  console.log(
    'UX v3 passed: moodboard → inquiry → booking, day card/ICS, favorites CAS/offline/fees, retouch privacy, batch match/retry, delivery/consent/import/withdrawal, real inbox, history restore/private preview, public comparison, no-write demo, four widths and WCAG AA.',
  );
} finally {
  if (original) {
    await command('content_save', { content: original.published });
    await command('content_publish');
    if (original.draft) await command('content_save', { content: original.draft });
  }
  await writeFile('artifacts/journey/accessibility.json', JSON.stringify(audits, null, 2));
  await writeFile('artifacts/journey/browser-errors.json', JSON.stringify(errors, null, 2));
  await browser.close();
}
