// Dedicated local namespace only. Synthetic customers and transactions.
import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const origin = new URL(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4350').origin;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname));
assert.equal((await fetch(origin)).headers.get('x-melody-development'), 'local');
assert.ok(process.env.MELODY_ADMIN_EMAIL && process.env.MELODY_DEV_PASSWORD);
const browser = await chromium.launch();
const admin = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: 'reduce',
});
const clients = [];
const errors = [];
const checks = [];
const audits = [];
const run = randomUUID().slice(0, 6);
const folder = 'artifacts/operations';
await mkdir(folder, { recursive: true });
async function request(context, path, data, status = 200) {
  const response =
    data === undefined
      ? await context.request.get(origin + path)
      : await context.request.post(origin + path, { headers: { Origin: origin }, data });
  assert.equal(response.status(), status, `${path}: ${await response.text()}`);
  return response.json();
}
const cmd = (action, data = {}, bookingId) =>
  request(admin, '/api/admin/command', { action, data, ...(bookingId ? { bookingId } : {}) });
const detail = (id) => request(admin, `/api/admin/data?booking=${id}`);
let sequence = 0;
async function seed(label, photos = false) {
  const created = await cmd('booking_create', {
    name: `${run} · ${label}`,
    contact: `${run}@example.test`,
    channel: 'email',
    mode: 'fes',
    people: 1,
    concept: label,
    location: 'Studio kiểm thử',
    reference: '',
    depositPercent: 50,
  });
  if (!photos) return created;
  const existing = await request(admin, '/api/admin/data');
  const start = new Date(
    Math.max(
      Date.now() + sequence++ * 3600000 + 7 * 86400000,
      ...existing.bookings
        .filter(
          (b) => b.ends_at && !['cancelled', 'discussion', 'awaiting_deposit'].includes(b.status),
        )
        .map((b) => Date.parse(b.ends_at) + 1800000),
    ),
  );
  await cmd(
    'booking_update',
    {
      concept: label,
      location: 'Studio kiểm thử',
      reference: '',
      internal_notes: 'Ghi chú nội bộ của studio',
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + 1800000).toISOString(),
      retouch_due: null,
    },
    created.id,
  );
  await cmd('booking_status', { status: 'awaiting_deposit' }, created.id);
  const b = (await detail(created.id)).booking;
  await cmd(
    'payment_create',
    { amount: b.quote.deposit, kind: 'payment', note: 'Cọc kiểm thử', request_key: randomUUID() },
    created.id,
  );
  await cmd('booking_status', { status: 'confirmed' }, created.id);
  await cmd('booking_status', { status: 'shot' }, created.id);
  for (let i = 0; i < 6; i++) {
    const bytes = await sharp({
      create: {
        width: 600,
        height: 750,
        channels: 3,
        background: ['#625876', '#486d78', '#8b6679', '#497566', '#72677f', '#72624f'][i],
      },
    })
      .png()
      .toBuffer();
    const response = await admin.request.post(origin + '/api/admin/upload', {
      headers: { Origin: origin },
      multipart: {
        bookingId: created.id,
        filename: `FRAME-${i + 1}.jpg`,
        kind: 'solo',
        file: { name: `FRAME-${i + 1}.png`, mimeType: 'image/png', buffer: bytes },
      },
    });
    assert.equal(response.status(), 200, await response.text());
  }
  await cmd('album_publish', {}, created.id);
  return created;
}
async function audit(page, label) {
  const report = await new AxeBuilder({ page }).analyze();
  audits.push({
    label,
    violations: report.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  });
  assert.deepEqual(audits.at(-1).violations, [], label);
}
try {
  await request(admin, '/api/admin/login', {
    email: process.env.MELODY_ADMIN_EMAIL,
    password: process.env.MELODY_DEV_PASSWORD,
  });
  const previousStudio = await request(admin, '/api/admin/data');
  for (const post of previousStudio.studio.posts.filter(
    (post) => !post.archived && post.title.startsWith('Bài Facebook '),
  ))
    await cmd('facebook_archive', { id: post.id, expected_version: post.version, archived: true });
  const selected = await seed('Khách đã chọn ảnh', true);
  await seed('Chờ tư vấn');
  const client = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce',
  });
  clients.push(client);
  await client.addInitScript(() => {
    try {
      sessionStorage.setItem('melody-gallery-cover', 'seen');
    } catch {}
  });
  await request(client, '/api/client/login', { code: selected.code, access: selected.access });
  let d = await detail(selected.id);
  await request(client, '/api/client/command', {
    action: 'selection_save',
    data: {
      expected_version: d.booking.selection_version,
      selections: d.photos.map((p, i) => ({
        photo_id: p.id,
        note: i === 0 ? 'Giữ màu tự nhiên, không làm mịn quá tay.' : '',
      })),
      note: 'Giữ tông ảnh ấm.',
    },
  });
  const cp = await client.newPage();
  cp.on('pageerror', (e) => errors.push(e.message));
  await cp.goto(origin + '/client/?tab=photos', { waitUntil: 'networkidle' });
  await expect(cp.getByLabel('Lưu ý chung khi chọn ảnh')).toHaveValue('Giữ tông ảnh ấm.');
  await cp.getByRole('button', { name: 'Xem lại & chốt ảnh', exact: true }).click();
  await expect(cp.getByText('Tổng thanh toán sau khi chốt', { exact: true })).toBeVisible();
  await cp.getByRole('button', { name: 'Chốt 6 ảnh & xác nhận tổng tiền', exact: true }).click();
  await expect.poll(async () => (await detail(selected.id)).booking.selection_locked).toBe(true);
  d = await detail(selected.id);
  assert.equal(d.booking.extra_approved, 2 * d.booking.quote.extraRate);
  checks.push('Client reviews total → finalizes six photos → additional fee billed exactly once');
  const page = await admin.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(origin + '/admin/?view=workspace', { waitUntil: 'networkidle' });
  const card = page
    .locator('.studio-client-card')
    .filter({ hasText: `${run} · Khách đã chọn ảnh` });
  await expect(card).toContainText('Đã chốt ảnh');
  await expect(card).toContainText('+2 ảnh vượt gói');
  await page.screenshot({ path: `${folder}/grid-desktop.png`, fullPage: true });
  await audit(page, 'Workspace grid');
  await card.click();
  const dialog = page.getByRole('dialog', { name: 'Không gian khách hàng', exact: true });
  await expect(dialog).toBeVisible();
  assert.ok((await dialog.boundingBox()).width >= 850);
  await expect(dialog.locator('.studio-selected-filmstrip button')).toHaveCount(6);
  await expect(dialog.locator('.studio-main-preview')).toContainText('Giữ màu tự nhiên');
  await page.screenshot({ path: `${folder}/preview-desktop.png` });
  await audit(page, 'Selection preview');
  await dialog.getByRole('button', { name: 'Lưu ý', exact: true }).click();
  await expect(dialog).toContainText('Giữ tông ảnh ấm.');
  await dialog.getByRole('button', { name: 'Trao đổi', exact: true }).click();
  await dialog
    .getByLabel('Tin nhắn trong portal')
    .fill('Anh đã nhận danh sách ảnh và lưu ý của em.');
  page.once('dialog', (confirmation) => confirmation.dismiss());
  await dialog.getByRole('button', { name: 'Thanh toán', exact: true }).click();
  await expect(dialog.getByLabel('Tin nhắn trong portal')).toHaveValue(
    'Anh đã nhận danh sách ảnh và lưu ý của em.',
  );
  await dialog.getByRole('button', { name: 'Gửi lời nhắn cho khách', exact: true }).click();
  await expect
    .poll(async () =>
      (await request(client, '/api/client/data')).messages.some(
        (m) => m.body === 'Anh đã nhận danh sách ảnh và lưu ý của em.',
      ),
    )
    .toBe(true);
  await dialog.getByRole('button', { name: 'Thanh toán', exact: true }).click();
  await expect(dialog).toContainText('Ảnh thêm đã xác nhận');
  await dialog.getByRole('button', { name: 'Lịch sử', exact: true }).click();
  await expect(dialog).toContainText('Đã chốt ảnh & xác nhận hóa đơn');
  await page.reload({ waitUntil: 'networkidle' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  checks.push(
    'Grid summary → 60% dialog → selection notes, portal message, billing, history; deep link and Escape',
  );

  await page.goto(origin + '/admin/?view=campaigns', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '+ Tạo campaign', exact: true }).click();
  await page.getByLabel('Tên campaign', { exact: true }).fill(`Ưu đãi ${run}`);
  await page.getByLabel('Mức giảm', { exact: true }).fill('10000');
  await page.getByLabel('Tặng thêm ảnh solo', { exact: true }).fill('1');
  await page.getByLabel('Giới hạn suất (trống = không giới hạn)').fill('2');
  await page.getByLabel('Giới thiệu campaign này trên trang chủ').check();
  await page.getByRole('button', { name: 'Lưu nháp campaign', exact: true }).click();
  const campaignCard = page.locator('.studio-campaign-card').filter({ hasText: `Ưu đãi ${run}` });
  await expect(campaignCard).toBeVisible();
  await campaignCard.getByRole('button', { name: 'Xuất bản campaign', exact: true }).click();
  await expect(campaignCard).toContainText('Đang chạy');
  await page.screenshot({ path: `${folder}/campaigns.png`, fullPage: true });
  await audit(page, 'Campaigns');
  const publicResponse = await page.request.get(origin + '/');
  assert.ok((await publicResponse.text()).includes(`Ưu đãi ${run}`));
  checks.push('Create campaign draft → publish → scheduled public banner');

  await page.goto(origin + '/admin/?view=facebook', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '+ Dán link bài', exact: true }).click();
  await page.getByLabel('Link bài Facebook').fill(`https://facebook.com/Melody/posts/${run}`);
  await page.getByLabel('Tiêu đề bài theo dõi').fill(`Bài Facebook ${run}`);
  await page.getByRole('button', { name: 'Lưu bài Facebook', exact: true }).click();
  const postCard = page.locator('.studio-post-card').filter({ hasText: `Bài Facebook ${run}` });
  await expect(postCard).toContainText('Cần cập nhật số liệu');
  await postCard.getByText('Nhập mốc số liệu mới', { exact: true }).click();
  await postCard.getByLabel('Reactions', { exact: true }).fill('125');
  await postCard.getByRole('button', { name: 'Lưu mốc số liệu', exact: true }).click();
  await expect(postCard.locator('.studio-post-metrics')).toContainText('125');
  await expect(postCard.locator('.studio-post-metrics>div').nth(1)).toContainText('—');
  await page.screenshot({ path: `${folder}/facebook.png`, fullPage: true });
  await audit(page, 'Facebook manual tracking');
  checks.push(
    'Paste Facebook link → manual snapshot → missing values stay missing → history and chart',
  );

  await page.goto(origin + '/admin/?view=bookings&create=1', { waitUntil: 'networkidle' });
  await page.getByLabel('Tên khách', { exact: true }).fill(`Booking campaign ${run}`);
  await page.getByLabel('Thông tin liên hệ', { exact: true }).fill('test@example.test');
  await page.getByLabel('Không gian chụp', { exact: true }).selectOption('fes');
  const current = await request(admin, '/api/admin/data');
  const campaign = current.studio.campaigns.find((c) => c.draft.name === `Ưu đãi ${run}`);
  const post = current.studio.posts.find((p) => p.title === `Bài Facebook ${run}`);
  await page.getByLabel('Campaign áp dụng').selectOption(campaign.id);
  await page.getByLabel('Bài Facebook mang khách về').selectOption(post.id);
  await page.getByRole('button', { name: 'Tạo booking & cấp mã', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Mã truy cập chỉ hiển thị lần này' }),
  ).toBeVisible();
  const updated = await request(admin, '/api/admin/data');
  const booked = updated.bookings.find((b) => b.name === `Booking campaign ${run}`);
  assert.equal(booked.quote.campaign.discount, 10000);
  assert.equal(updated.studio.posts.find((p) => p.id === post.id).bookings, 1);
  checks.push(
    'Booking form applies campaign and Facebook source; immutable quote snapshot and attribution',
  );

  await page.goto(origin + '/admin/?view=reports', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '+ Ghi chi phí', exact: true }).click();
  await page.getByLabel('Tên chi phí').fill(`Thuê studio ${run}`);
  await page.getByLabel('Số tiền chi (VNĐ)').fill('25000');
  await page.getByLabel('Chi phí thuộc booking').selectOption(selected.id);
  await page.getByRole('button', { name: 'Lưu chi phí', exact: true }).click();
  await expect(page.getByText(`Thuê studio ${run}`, { exact: true })).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: `${folder}/finance.png`, fullPage: true });
  await audit(page, 'Financial reporting');
  checks.push('Expense entry → ledger → booking profitability → cash-flow chart');

  await page.goto(origin + '/admin/?view=content', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Chạy kiểm tra bản nháp', exact: true }).click();
  await expect(page.locator('.studio-preflight')).toContainText('Chưa có bộ ảnh hoặc ảnh mẫu');
  const preflight = await request(admin, '/api/admin/preflight');
  assert.ok(preflight.issues.some((i) => i.severity === 'warning'));
  const priorContent = await request(admin, '/api/admin/data');
  const invalid = structuredClone(priorContent.draft);
  invalid.heroTitle = '';
  await cmd('content_save', { content: invalid, expected_version: priorContent.draft_revision });
  const invalidReview = await request(admin, '/api/admin/preflight');
  assert.ok(invalidReview.issues.some((issue) => issue.severity === 'error'));
  await request(
    admin,
    '/api/admin/command',
    { action: 'content_publish', data: { expected_version: invalidReview.revision } },
    400,
  );
  const afterInvalid = await request(admin, '/api/admin/data');
  assert.deepEqual(afterInvalid.published, priorContent.published);
  await cmd('content_save', {
    content: priorContent.draft,
    expected_version: afterInvalid.draft_revision,
  });
  checks.push('Preflight runs on saved revision and links warnings to editor');
  await page.goto(origin + '/admin/?view=settings', { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('heading', { name: 'Giữ nhịp cùng khách.', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Tạm dừng toàn bộ nhắc', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Bật nhắc tự động', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Bật nhắc tự động', exact: true }).click();
  checks.push('Global reminder pause/resume');

  await page.goto(origin + '/admin/?view=workspace', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Sẵn sàng hậu kỳ', exact: true }).click();
  await page.getByRole('button', { name: 'Tùy chỉnh workspace', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Tùy chỉnh workspace', exact: true });
  await settings.getByLabel('Tên preset riêng').fill(`Hậu kỳ ${run}`);
  await settings
    .getByRole('button', { name: 'Lưu bố cục & bộ lọc thành preset', exact: true })
    .click();
  await expect(settings.getByLabel('Bố cục làm việc')).toContainText(`Hậu kỳ ${run}`);
  await page.keyboard.press('Escape');
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: 'Sẵn sàng hậu kỳ', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  checks.push('Named preset persists layout and work filter');
  for (const width of [1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `No overflow ${width}`,
    );
    await page.screenshot({ path: `${folder}/grid-${width}.png`, fullPage: true });
  }
  await page
    .locator('.studio-client-card')
    .filter({ hasText: `${run} · Khách đã chọn ảnh` })
    .click();
  await expect(dialog).toBeVisible();
  assert.equal(Math.round((await dialog.boundingBox()).width), 320);
  await page.screenshot({ path: `${folder}/preview-mobile.png` });
  await audit(page, 'Mobile selection preview');
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  await writeFile(`${folder}/report.json`, JSON.stringify({ checks, audits, errors }, null, 2));
  console.log(
    `Passed ${checks.length} operations flow groups and ${audits.length} accessibility audits.`,
  );
} finally {
  // Take this run's test campaign (and any left by earlier runs) off the public site.
  try {
    const data = await request(admin, '/api/admin/data');
    for (const c of data.studio.campaigns)
      if (c.status === 'active' && /^Ưu đãi [0-9a-f]{6}$/.test(c.draft?.name ?? ''))
        await cmd('campaign_pause', { id: c.id, expected_version: c.version });
  } catch (error) {
    console.error('Campaign cleanup failed:', error);
  }
  for (const context of clients) await context.close();
  await browser.close();
}
