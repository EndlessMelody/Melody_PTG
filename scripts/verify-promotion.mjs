// Uses synthetic content in a separately configured local database only.
import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const origin = new URL(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4333/').origin;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname));
assert.equal((await fetch(origin)).headers.get('x-melody-development'), 'local');
assert.ok(
  process.env.MELODY_ADMIN_EMAIL && process.env.MELODY_DEV_PASSWORD,
  'Local test login required',
);
const browser = await chromium.launch();
const admin = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: 'reduce',
});
const visitor = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: 'reduce',
});
admin.setDefaultTimeout(10000);
visitor.setDefaultTimeout(10000);
admin.setDefaultNavigationTimeout(30000);
visitor.setDefaultNavigationTimeout(30000);
const errors = [],
  audits = [],
  geometry = [];
for (const context of [admin, visitor])
  context.on('page', (page) => {
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !/403|401/.test(message.text()))
        errors.push(message.text());
    });
  });
await mkdir('artifacts/promotion', { recursive: true });
async function request(context, path, data, status = 200) {
  const response =
    data === undefined
      ? await context.request.get(origin + path)
      : await context.request.post(origin + path, { headers: { Origin: origin }, data });
  assert.equal(response.status(), status, `${path}: ${await response.text()}`);
  return response.headers()['content-type']?.includes('application/json')
    ? response.json()
    : response;
}
async function command(action, data = {}) {
  const overview = await request(admin, '/api/admin/data');
  return request(admin, '/api/admin/command', {
    action,
    data: { ...data, expected_version: overview.draft_revision },
  });
}
async function audit(page, label) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  audits.push({
    label,
    violations: result.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
  });
}
async function headerFits(page, label) {
  const result = await page.locator('.site-header').evaluate((header) => {
    const h = header.getBoundingClientRect();
    const button = header.querySelector('.header-cta .button');
    const b = button.getBoundingClientRect();
    const text = button.querySelector('span').getBoundingClientRect();
    return {
      height: h.height,
      button: b.height,
      text: text.height,
      contained: b.top > h.top && b.bottom < h.bottom && b.left > h.left && b.right < h.right,
      fit: [...header.children]
        .filter((el) => getComputedStyle(el).display !== 'none')
        .every((el) => {
          const r = el.getBoundingClientRect();
          return r.left >= h.left && r.right <= h.right && r.top >= h.top && r.bottom <= h.bottom;
        }),
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
    };
  });
  geometry.push({ label, ...result });
  // The rectangular header is 80px (76px up to 480px wide); the 64px pill is the floating island.
  assert.equal(result.height, page.viewportSize().width <= 480 ? 76 : 80, label);
  assert.equal(result.button, 44, label);
  assert.ok(
    result.contained && result.fit && !result.overflow && result.text < 22,
    JSON.stringify({ label, ...result }),
  );
}
const photo = await sharp({
  create: { width: 900, height: 1200, channels: 3, background: '#574d75' },
})
  .jpeg()
  .toBuffer();
const page = await admin.newPage(),
  publicPage = await visitor.newPage();
let original;
try {
  await request(admin, '/api/admin/login', {
    email: process.env.MELODY_ADMIN_EMAIL,
    password: process.env.MELODY_DEV_PASSWORD,
  });
  original = await request(admin, '/api/admin/data');
  const upload = await admin.request.post(origin + '/api/admin/upload', {
    headers: { Origin: origin },
    multipart: {
      filename: 'promotion-test.jpg',
      file: { name: 'promotion-test.jpg', mimeType: 'image/jpeg', buffer: photo },
    },
  });
  assert.equal(upload.status(), 200, await upload.text());
  const { url } = await upload.json();
  const secondUpload = await admin.request.post(origin + '/api/admin/upload', {
    headers: { Origin: origin },
    multipart: {
      filename: 'promotion-second.jpg',
      file: {
        name: 'promotion-second.jpg',
        mimeType: 'image/jpeg',
        buffer: await sharp({
          create: { width: 900, height: 1200, channels: 3, background: '#334b64' },
        })
          .jpeg()
          .toBuffer(),
      },
    },
  });
  assert.equal(secondUpload.status(), 200);
  const secondUrl = (await secondUpload.json()).url;
  const gearId = randomUUID();
  const projects = Array.from({ length: 7 }, (_, i) => ({
    id: randomUUID(),
    slug: `promotion-test-${randomUUID().slice(0, 8)}`,
    title: `Bộ ảnh kiểm thử ${i + 1}`,
    category: i % 2 ? 'Outdoor' : 'Studio',
    mood: i % 2 ? 'Trong trẻo' : 'Trầm',
    cover: url,
    focal: { x: 50, y: 50 },
    story: 'Nội dung thử nghiệm cục bộ cho hành trình từ ảnh tới yêu cầu.',
    preparation: [],
    photos: [
      { url, alt: 'Khung màu kiểm thử' },
      { url: secondUrl, alt: 'Khung màu thứ hai' },
    ],
    feedback:
      i === 0 ? [{ name: 'Khách kiểm thử', quote: 'Lời nhận xét cục bộ về ánh sáng.' }] : [],
    comparisons:
      i === 0
        ? [
            {
              id: randomUUID(),
              before: url,
              after: secondUrl,
              alt: 'So sánh ánh sáng kiểm thử',
              note: 'Hoàn thiện ánh sáng từ bộ ảnh thật.',
            },
          ]
        : [],
    recommended: i % 2 ? 'outdoor' : 'studio',
    gearIds: [gearId],
  }));
  const content = {
    ...original.published,
    projects,
    featuredProjectIds: projects.slice(0, 2).map((p) => p.id),
    heroProjectIds: projects.slice(0, 3).map((p) => p.id),
    portfolio: [
      {
        url,
        title: 'Khung kiểm thử',
        alt: 'Khung màu kiểm thử',
        category: 'Studio',
        credit: 'Nội dung thử cục bộ',
      },
    ],
    about: {
      portrait: url,
      portraitAlt: 'Ảnh chân dung kiểm thử',
      story: 'Câu chuyện chỉ có trong bản nháp kiểm thử.',
      approach: 'Cách chụp được kiểm thử.',
      behindScenes: [
        {
          id: randomUUID(),
          url,
          alt: 'Hậu trường kiểm thử',
          caption: 'Thiết lập ánh sáng kiểm thử.',
        },
      ],
      setups: [
        {
          id: randomUUID(),
          title: 'Setup ánh sáng kiểm thử',
          image: url,
          alt: 'Ảnh setup kiểm thử',
          caption: 'Thiết lập có điểm tương tác.',
          projectIds: [projects[0].id],
          points: [{ id: randomUUID(), gearId, x: 30, y: 50 }],
        },
      ],
    },
    gear: [
      {
        id: gearId,
        category: 'camera',
        name: 'Máy ảnh kiểm thử',
        image: url,
        description: 'Thiết bị chỉ dùng làm dữ liệu thử.',
      },
    ],
  };
  await command('content_save', { content });
  for (const route of ['about', 'sample']) {
    const publicResponse = await request(visitor, `/${route}/`);
    assert.ok(!(await publicResponse.text()).includes('chỉ có trong bản nháp kiểm thử'));
    await request(visitor, `/admin/preview/${route}/`, undefined, 403);
    await request(visitor, `/${route}/?preview=draft`, undefined, 403);
    const preview = await request(admin, `/admin/preview/${route}/`);
    assert.equal(preview.headers()['x-frame-options'], 'SAMEORIGIN');
    assert.match(preview.headers()['cache-control'], /no-store/);
    assert.match(preview.headers()['x-robots-tag'], /noindex/);
  }
  await page.goto(origin + '/admin/?view=content');
  await page.getByRole('button', { name: 'Về Melody & thiết bị', exact: true }).click();
  await page
    .getByLabel('Câu chuyện của mình', { exact: true })
    .fill('Câu chuyện kiểm thử đã sửa từ admin.');
  const portraitForm = page.locator('form').filter({
    has: page.getByRole('button', { name: 'Upload ảnh chân dung / giới thiệu', exact: true }),
  });
  await portraitForm
    .locator('input[type=file]')
    .setInputFiles({ name: 'portrait-test.jpg', mimeType: 'image/jpeg', buffer: photo });
  await portraitForm
    .getByRole('button', { name: 'Upload ảnh chân dung / giới thiệu', exact: true })
    .click();
  await expect(portraitForm.getByText('Đã lưu.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Thêm thiết bị', exact: true }).click();
  await page.getByLabel('Tên thiết bị', { exact: true }).last().fill('Ống kính kiểm thử');
  await page.getByLabel('Nhóm thiết bị', { exact: true }).last().selectOption('lens');
  await page
    .getByLabel('Mình dùng thiết bị này như thế nào', { exact: true })
    .last()
    .fill('Nội dung thiết bị thêm từ giao diện admin.');
  await page.getByRole('checkbox', { name: 'Ống kính kiểm thử', exact: true }).check();
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect
    .poll(async () => (await request(admin, '/api/admin/data')).draft.gear.length)
    .toBe(2);
  await expect
    .poll(async () => (await request(admin, '/api/admin/data')).draft.about.setups[0].points.length)
    .toBe(2);
  await page.getByLabel('Trang đang preview', { exact: true }).selectOption('page:about');
  await expect(page.locator('.p-cms-preview iframe')).toHaveAttribute('src', /\/preview\/about\//);
  await expect(
    page
      .frameLocator('.p-cms-preview iframe')
      .getByText('Câu chuyện kiểm thử đã sửa từ admin.', { exact: true }),
  ).toBeVisible();
  await page.getByLabel('Kích thước preview', { exact: true }).selectOption('mobile');
  await page.screenshot({ path: 'artifacts/promotion/admin-about.png' });
  await page.getByLabel('Trang đang preview', { exact: true }).selectOption('page:sample');
  await expect(page.frameLocator('.p-cms-preview iframe').locator('.project-cover')).toHaveCount(7);
  await page.getByRole('button', { name: 'Chạy kiểm tra bản nháp', exact: true }).click();
  await expect(page.locator('.studio-preflight')).toContainText('Đã kiểm tra bản nháp phiên bản');
  const warningConsent = page.getByLabel('Đã xem cảnh báo và vẫn muốn xuất bản phiên bản này');
  if (await warningConsent.count()) await warningConsent.check();
  await page.getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click();
  await expect
    .poll(async () => (await request(admin, '/api/admin/data')).published.gear.length)
    .toBe(2);

  await publicPage.goto(origin + '/');
  await expect(publicPage.locator('[data-concept-spotlight]')).toBeVisible();
  await publicPage.locator('[data-spotlight-select]').nth(1).click();
  await expect(publicPage.locator('[data-spotlight-panel]:visible strong')).toHaveText(
    projects[1].title,
  );
  await publicPage.locator('[data-spotlight-panel]:visible .spotlight-book').click();
  await expect(publicPage.locator('[data-booking-drawer]')).toBeVisible();
  await expect(publicPage.locator('#booking-concept')).toHaveValue(projects[1].title);
  await publicPage.locator('[data-booking-close]').click();
  await expect(publicPage.locator('[data-inline-booking] [data-booking-brief]')).toHaveCount(1);
  // The header and the floating navigation island share the same contents; use whichever shows.
  const headerCta = publicPage.locator('.header-cta .button:visible').first();
  await headerCta.click();
  await expect(publicPage.locator('#booking-concept')).toHaveValue(projects[1].title);
  await publicPage.keyboard.press('Escape');
  await expect(publicPage.locator('.header-cta .button:focus')).toHaveCount(1);
  await publicPage.locator('input[name=chooser-mode][value=outdoor]').check();
  await publicPage.locator('input[name=chooser-people][value="1"]').check();
  await expect(publicPage.locator('[data-chooser-price]')).toContainText('1.000.000');
  await publicPage.locator('[data-chooser-book]').click();
  await expect(publicPage.locator('#booking-mode')).toHaveValue('outdoor');
  await expect(publicPage.locator('#booking-people')).toHaveValue('1');
  await publicPage.keyboard.press('Escape');
  await expect(publicPage.locator('#finishing .retouch-quote')).toContainText(
    'Lời nhận xét cục bộ',
  );
  await publicPage.evaluate(() => scrollTo(0, 0));
  await publicPage.screenshot({ path: 'artifacts/promotion/spotlight-desktop.png' });

  for (const width of [360, 390, 768, 1280, 1440, 1920]) {
    await publicPage.setViewportSize({ width, height: 1000 });
    for (const route of ['/', '/about/', '/sample/']) {
      await publicPage.goto(origin + route, { waitUntil: 'networkidle' });
      await headerFits(publicPage, `${route} ${width} top`);
      if (route === '/') {
        assert.ok(
          await publicPage.evaluate(() => {
            // The booking actions stay in the first screen, and the photo never covers them.
            const actions = document.querySelector('.ex-hero__actions').getBoundingClientRect();
            const photo = document.querySelector('.ex-hero__photo').getBoundingClientRect();
            const apart = actions.left >= photo.right - 1 || actions.top >= photo.bottom - 1;
            return apart && (innerWidth <= 760 || actions.bottom <= innerHeight);
          }),
          `hero actions hidden or covered at ${width}`,
        );
      }
      await publicPage.evaluate(() => scrollTo(0, 600));
      await expect(publicPage.locator('.site-header')).toHaveAttribute('data-scrolled', 'true');
      await headerFits(publicPage, `${route} ${width} scrolled`);
      if (width === 390 || width === 1440) {
        await publicPage.evaluate(() => scrollTo(0, 0));
        await publicPage.screenshot({
          path: `artifacts/promotion/${route === '/' ? 'home' : route.slice(1, -1)}-${width}.png`,
        });
      }
    }
  }
  // A 1440px browser at 200% zoom has a 720px CSS layout viewport.
  await publicPage.setViewportSize({ width: 720, height: 500 });
  await publicPage.goto(origin + '/about/');
  await headerFits(publicPage, 'about effective 200% zoom');
  await publicPage.locator('.site-header .menu-toggle').focus();
  await publicPage.keyboard.press('Enter');
  await expect(publicPage.locator('#mobile-menu')).toBeVisible();
  await expect(publicPage.locator('#mobile-menu a[href="/about/"]')).toHaveAttribute(
    'aria-current',
    'page',
  );
  await publicPage.keyboard.press('Escape');
  await expect(publicPage.locator('.site-header .menu-toggle')).toBeFocused();
  await publicPage.locator('.site-header .menu-toggle').click();
  await publicPage.locator('#mobile-menu a[href="/sample/"]').click();
  await expect(publicPage).toHaveURL(origin + '/sample/');
  await expect(publicPage.locator('#mobile-menu')).not.toBeVisible();
  await publicPage.setViewportSize({ width: 1440, height: 1000 });
  await publicPage.reload();
  await expect(publicPage.locator('.site-header .desktop-nav a[href="/sample/"]')).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(publicPage.locator('.project-cover:visible')).toHaveCount(7);
  await publicPage.getByRole('button', { name: 'Studio', exact: true }).click();
  await expect(publicPage.locator('.project-cover:visible')).toHaveCount(4);
  await publicPage.locator('[data-sample-mood]').selectOption('Trong trẻo');
  await expect(publicPage.locator('[data-sample-empty]')).toBeVisible();
  await publicPage.locator('[data-sample-reset]').click();
  await expect(publicPage.locator('.project-cover:visible')).toHaveCount(7);
  await publicPage.getByRole('button', { name: 'Ảnh lẻ', exact: true }).click();
  await expect(publicPage.locator('.sample-photo:visible')).toHaveCount(2);
  await publicPage.locator('.sample-photo').first().click();
  await expect(publicPage.locator('.photo-lightbox')).toBeVisible();
  await expect(publicPage.locator('[data-lightbox-filmstrip] button')).toHaveCount(2);
  await publicPage.locator('[data-lightbox-filmstrip] button').nth(1).click();
  await expect(publicPage.locator('.lightbox-pagination > span')).toHaveText('2 / 2');
  await publicPage.locator('[data-lightbox-moodboard]').click();
  await expect(publicPage.locator('[data-lightbox-moodboard]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await publicPage.locator('[data-lightbox-zoom]').click();
  await publicPage.keyboard.press('Escape');
  await expect(publicPage.locator('.sample-photo').first()).toBeFocused();
  await publicPage.locator('.sample-photo').first().click();
  await publicPage.locator('[data-lightbox-moodboard]').click();
  await publicPage.keyboard.press('Escape');
  await publicPage.locator('.moodboard-trigger').click();
  await expect(publicPage.locator('.moodboard-items article')).toHaveCount(2);
  await publicPage.getByRole('button', { name: 'Đưa ảnh 2 lên trước', exact: true }).click();
  await publicPage
    .locator('.moodboard-note-tags')
    .first()
    .getByRole('button', { name: 'ánh sáng', exact: true })
    .click();
  await expect(publicPage.locator('.moodboard-items textarea').first()).toHaveValue(
    'Thích ánh sáng.',
  );
  await publicPage.keyboard.press('Escape');
  await audit(publicPage, 'sample desktop');
  await publicPage.goto(origin + '/about/');
  await expect(publicPage.locator('.setup-hotspot')).toHaveCount(2);
  await publicPage.locator('.setup-hotspot').nth(1).click();
  await expect(publicPage.locator('[data-setup-detail]:visible h4')).toHaveText(
    'Ống kính kiểm thử',
  );
  await expect(
    publicPage.getByRole('heading', { name: 'Máy ảnh kiểm thử', exact: true }),
  ).toBeVisible();
  await publicPage.locator(`#gear-${gearId} a`).first().click();
  await expect(publicPage).toHaveURL(origin + `/work/${projects[0].slug}/`);
  await publicPage.getByRole('link', { name: 'Máy ảnh kiểm thử', exact: true }).click();
  await expect(publicPage).toHaveURL(origin + `/about/#gear-${gearId}`);
  await audit(publicPage, 'about desktop');
  await publicPage.setViewportSize({ width: 390, height: 844 });
  await publicPage.reload();
  await audit(publicPage, 'about mobile');
  await publicPage.goto(origin + '/sample/');
  await audit(publicPage, 'sample mobile');
  await publicPage.goto(origin + `/work/${projects[0].slug}/`);
  await publicPage.locator('.project-photo-open').first().click();
  await expect(publicPage.locator('.photo-lightbox')).toBeVisible();
  await publicPage.keyboard.press('Escape');
  await publicPage.getByRole('link', { name: 'Trao đổi về concept này', exact: true }).click();
  await expect(publicPage.locator('[data-booking-drawer]')).toBeVisible();
  await expect(publicPage).toHaveURL(origin + `/work/${projects[0].slug}/`);
  await audit(publicPage, 'booking drawer mobile');
  await publicPage.screenshot({ path: 'artifacts/promotion/booking-drawer-mobile.png' });
  await expect(publicPage.locator('#booking-mode')).toHaveValue('studio');
  await publicPage.locator('[data-brief-next]').click();
  await expect(publicPage.locator('#booking-concept')).toHaveValue(projects[0].title);
  await publicPage.locator('[data-brief-next]').click();
  await publicPage.locator('#booking-name').fill('Khách kiểm thử promotion');
  await publicPage.locator('#booking-channel').selectOption('email');
  await publicPage.locator('#booking-contact').fill('promotion@example.test');
  await publicPage.locator('[data-send-request]').click();
  await expect(publicPage.locator('[data-request-status]')).toContainText('Melody đã nhận');
  assert.ok(
    (await request(admin, '/api/admin/data')).inquiries.some(
      (r) => r.concept === projects[0].title,
    ),
  );
  await page.getByRole('button', { name: 'Về Melody & thiết bị', exact: true }).click();
  await page.getByRole('button', { name: 'Gỡ thiết bị', exact: true }).first().click();
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect
    .poll(async () => (await request(admin, '/api/admin/data')).draft.projects[0].gearIds)
    .toEqual([]);
  const noJS = await browser.newContext({ javaScriptEnabled: false });
  const fallback = await noJS.newPage();
  await fallback.goto(origin + '/sample/');
  await expect(fallback.locator('.project-cover')).toHaveCount(7);
  await fallback.goto(origin + '/about/');
  await expect(
    fallback.getByText('Câu chuyện kiểm thử đã sửa từ admin.', { exact: true }),
  ).toBeVisible();
  await noJS.close();
  const touchContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const touchPage = await touchContext.newPage();
  touchPage.on('pageerror', (error) => errors.push(error.message));
  await touchPage.goto(origin + '/sample/');
  await touchPage.getByRole('button', { name: 'Ảnh lẻ', exact: true }).click();
  await touchPage.locator('.sample-photo').first().click();
  const stage = await touchPage.locator('.lightbox-stage').boundingBox();
  assert.ok(stage);
  const cdp = await touchContext.newCDPSession(touchPage);
  const y = stage.y + stage.height / 2;
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: stage.x + stage.width * 0.8, y }],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: stage.x + stage.width * 0.2, y }],
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(touchPage.locator('.lightbox-pagination > span')).toHaveText('2 / 2');
  await touchContext.close();
  assert.deepEqual(errors, []);
  assert.ok(
    audits.every((a) => a.violations.length === 0),
    JSON.stringify(audits),
  );
  console.log(
    'Promotion verified: spotlight, package chooser, persistent drawer, moodboard reordering/tags, filmstrip/swipe, setup hotspots, retouch story, CMS, accessibility, real inquiry and responsive headers.',
  );
} catch (error) {
  errors.push(error.stack || String(error));
  await publicPage.screenshot({ path: 'artifacts/promotion/failure-public.png' }).catch(() => {});
  await page.screenshot({ path: 'artifacts/promotion/failure-admin.png' }).catch(() => {});
  throw error;
} finally {
  if (original) {
    await request(admin, '/api/admin/login', {
      email: process.env.MELODY_ADMIN_EMAIL,
      password: process.env.MELODY_DEV_PASSWORD,
    });
    await command('content_save', { content: original.published });
    await command('content_publish');
    if (original.draft) await command('content_save', { content: original.draft });
  }
  await writeFile(
    'artifacts/promotion/report.json',
    JSON.stringify({ errors, audits, geometry }, null, 2),
  );
  await browser.close();
}
