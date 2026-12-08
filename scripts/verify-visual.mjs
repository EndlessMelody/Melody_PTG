import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const out = new URL('../artifacts/visual/', import.meta.url);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ reducedMotion: 'reduce' });
const baseUrl = process.env.MELODY_VERIFY_URL ?? 'http://127.0.0.1:4321/';
const results = [];
const errors = [];
for (const [width, height] of [
  [1440, 900],
  [1366, 768],
  [1920, 1080],
  [1024, 768],
  [720, 900],
  [768, 1024],
  [390, 844],
  [375, 667],
  [320, 568],
]) {
  const page = await context.newPage();
  await page.setViewportSize({ width, height });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.reload({ waitUntil: 'networkidle' });
  const refreshedHeader = await page.locator('.site-header').evaluate((header) => {
    const rect = header.getBoundingClientRect();
    return {
      visible: rect.width > 0 && rect.height > 0,
      position: getComputedStyle(header).position,
      top: Math.round(rect.top),
    };
  });
  // The rectangular header sits in normal flow; the floating island takes over once it scrolls away.
  if (!refreshedHeader.visible || refreshedHeader.position === 'fixed' || refreshedHeader.top !== 0)
    errors.push(`${width}: old header disappeared or moved after refresh`);
  if ((await page.locator('.hero-intro').count()) !== 0)
    errors.push(`${width}: removed landing intro header is still rendered`);
  const metrics = await page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    pageOverflow: document.documentElement.scrollWidth > innerWidth,
    headerLogo: document.querySelector('.site-header .brand-logo-frame').getBoundingClientRect()
      .width,
    heroLogo: document.querySelector('.hero-logo')?.getBoundingClientRect().width ?? 0,
    priceCards: [...document.querySelectorAll('.price-panel')].map((card) => ({
      top: card.getBoundingClientRect().top,
      height: card.getBoundingClientRect().height,
      cta: card.querySelector('.price-cta').getBoundingClientRect().bottom,
    })),
    font: getComputedStyle(document.querySelector('h1')).fontFamily,
    fonts: [...document.fonts]
      .filter((f) => f.status === 'loaded')
      .map((f) => ({ family: f.family, weight: f.weight, range: f.unicodeRange })),
    sections: [...document.querySelectorAll('main > section')].map((s) => ({
      id: s.id || 'manifesto',
      height: Math.round(s.getBoundingClientRect().height),
      // The header scrolls away with the page, so a chapter may use the whole viewport.
      available: innerHeight,
      overflowing: s.scrollWidth > s.clientWidth,
      clipped:
        s.scrollHeight > s.clientHeight + 1 &&
        ['hidden', 'clip', 'scroll', 'auto'].includes(getComputedStyle(s).overflowY),
    })),
    outside: [
      ...document.querySelectorAll('main a, main p, main h1, main h2, main h3, main strong'),
    ]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return !e.closest('.gallery-grid') && r.width && (r.right > innerWidth + 1 || r.left < -1);
      })
      .map((e) => e.textContent.slice(0, 50)),
  }));
  if (metrics.headerLogo !== (width <= 700 ? 84 : 108))
    errors.push(`${width}: wrong header logo size`);
  if (metrics.priceCards.length !== 3) errors.push(`${width}: expected three pricing cards`);
  const heroPrices = await page
    .locator('.ex-hero__prices a')
    .evaluateAll((links) =>
      links.map((link) => ({ href: link.getAttribute('href'), text: link.textContent.trim() })),
    );
  const expectedHeroPrices = [
    { href: '#shoot-fes', price: '150K' },
    { href: '#shoot-studio', price: '500K' },
    { href: '#shoot-outdoor', price: '600K' },
  ];
  expectedHeroPrices.forEach((expected, index) => {
    if (
      heroPrices[index]?.href !== expected.href ||
      !heroPrices[index]?.text.includes(expected.price)
    )
      errors.push(`${width}: landing price ${index + 1} is not synced with pricing data`);
  });
  if (
    width >= 1024 &&
    (new Set(metrics.priceCards.map((card) => Math.round(card.top))).size !== 1 ||
      new Set(metrics.priceCards.map((card) => Math.round(card.cta))).size !== 1)
  )
    errors.push(`${width}: pricing cards or CTAs are not aligned`);
  for (const section of metrics.sections) {
    // The inquiry wizard keeps full-size fields and grows naturally; it is no longer
    // the old collapsed contact card. Fees holds the package chooser above the three
    // price cards, and below 1024px chapters stack and grow (only the desktop hero
    // is designed to fit one screen). Clipping and overflow checks still apply.
    if (
      !['contact', 'fees'].includes(section.id) &&
      width >= 1024 &&
      height >= 740 &&
      section.height > section.available + 4
    )
      errors.push(`${width}: collapsed ${section.id} exceeds the viewport`);
    if (section.clipped) errors.push(`${width}: ${section.id} clips vertically expanded content`);
  }
  if (
    !metrics.fonts.some(
      (font) => font.family === 'Be Vietnam Pro' && font.range.includes('U+0-FF'),
    ) ||
    !metrics.fonts.some(
      (font) => font.family === 'Be Vietnam Pro' && font.range.includes('U+1EA0-1EF9'),
    )
  )
    errors.push(`${width}: Latin or Vietnamese font subset was not loaded`);
  await page.screenshot({
    path: new URL(`hero-${width}.png`, out).pathname.replace(/^\/(\w:)/, '$1'),
    fullPage: false,
  });
  if (width === 1440 || width === 390) {
    await page.screenshot({
      path: new URL(`full-${width}.png`, out).pathname.replace(/^\/(\w:)/, '$1'),
      fullPage: true,
    });
    for (const id of ['fees', 'work', 'about', 'process', 'protocol', 'faq', 'contact']) {
      await page.locator(`#${id}`).evaluate((element) => element.scrollIntoView());
      await page.screenshot({
        path: new URL(`${id}-${width}.png`, out).pathname.replace(/^\/(\w:)/, '$1'),
      });
    }
  }
  for (const selector of ['.rules-accordion', '.faq-accordion']) {
    const summaries = page.locator(`${selector} summary:visible`);
    for (let i = 0; i < (await summaries.count()); i++) {
      await summaries.nth(i).click();
      await page.waitForTimeout(260);
      const open = await page.locator(`${selector} details[open]`).count();
      if (open !== 1) errors.push(`${width}: expected one open item in ${selector}, got ${open}`);
      const clipped = await summaries.nth(i).evaluate((e) => {
        const section = e.closest('section');
        const body = e.parentElement.querySelector('.accordion-body');
        return (
          body.scrollHeight > body.clientHeight + 1 ||
          (section.scrollHeight > section.clientHeight + 1 &&
            ['hidden', 'clip'].includes(getComputedStyle(section).overflowY))
        );
      });
      if (clipped) errors.push(`${width}: expanded content is clipped in ${selector}`);
    }
    await summaries.first().click();
    await page.waitForTimeout(50);
    await summaries.first().click();
    await page.waitForTimeout(50);
    await summaries.first().click();
    await page.waitForTimeout(260);
    if ((await page.locator(`${selector} details[open]`).count()) !== 1)
      errors.push(`${width}: rapid accordion toggles lost their final state in ${selector}`);
  }
  if (width >= 1024) {
    for (const id of ['protocol', 'faq']) {
      const sticky = page.locator(`#${id} [data-sticky-panel]`);
      const stickyState = await sticky.evaluate((panel) => ({
        enabled: panel.classList.contains('can-stick'),
        position: getComputedStyle(panel).position,
        fits:
          panel.getBoundingClientRect().height <=
          innerHeight - document.querySelector('.site-header').getBoundingClientRect().height - 48,
      }));
      if (stickyState.fits && (!stickyState.enabled || stickyState.position !== 'sticky'))
        errors.push(`${width}: ${id} left column is not using bounded sticky positioning`);
      if (!stickyState.fits) continue;
      await page.locator(`#${id}`).evaluate((section) =>
        window.scrollTo({
          top: section.offsetTop + section.offsetHeight - window.innerHeight,
          behavior: 'instant',
        }),
      );
      const bounds = await sticky.evaluate((panel) => {
        const panelRect = panel.getBoundingClientRect();
        const sectionRect = panel.closest('section').getBoundingClientRect();
        const layoutRect = panel.parentElement.getBoundingClientRect();
        const headerBottom = document.querySelector('.site-header').getBoundingClientRect().bottom;
        return {
          panelTop: panelRect.top,
          panelBottom: panelRect.bottom,
          sectionBottom: sectionRect.bottom,
          layoutBottom: layoutRect.bottom,
          panelHeight: panelRect.height,
          headerBottom,
        };
      });
      if (
        bounds.panelTop <
          Math.min(bounds.headerBottom, bounds.layoutBottom - bounds.panelHeight) - 1 ||
        bounds.panelBottom > bounds.layoutBottom + 1 ||
        bounds.panelBottom > bounds.sectionBottom + 1
      )
        errors.push(`${width}: ${id} sticky panel escaped its section bounds`);
    }
  }
  if (width < 1024) {
    const menuToggle = page.locator('.site-header .menu-toggle');
    const firstMobileLink = page.locator('.mobile-menu nav a').first();
    await menuToggle.click();
    await firstMobileLink.waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    if ((await menuToggle.getAttribute('aria-expanded')) !== 'false')
      errors.push('Escape did not close menu');
    await menuToggle.click();
    await firstMobileLink.click();
    if (await page.evaluate(() => document.body.classList.contains('menu-open')))
      errors.push('Navigation did not unlock body');
  }
  const facebook = page.locator('#top').getByRole('link', { name: 'Nhắn qua Facebook' });
  if ((await facebook.getAttribute('href')) !== 'https://www.facebook.com/Endless.Melody')
    errors.push('Wrong booking link');
  const faqNumbers = await page.locator('.faq-accordion summary .technical-copy').allTextContents();
  if (faqNumbers.at(-1)?.trim() !== '15' || faqNumbers.some((value) => value.trim().length !== 2))
    errors.push(`${width}: FAQ numbering is not formatted from 01 to 15`);
  if (
    (await facebook.getAttribute('class')) ===
    (await page.getByRole('link', { name: 'Nhắn qua Instagram' }).getAttribute('class'))
  )
    errors.push(`${width}: Facebook and Instagram CTAs do not have distinct hierarchy`);
  results.push(metrics);
  await page.close();
}
const noJs = await browser.newPage({
  javaScriptEnabled: false,
  viewport: { width: 1440, height: 900 },
});
await noJs.goto(baseUrl);
await noJs.locator('.faq-accordion summary').first().click();
if ((await noJs.locator('.faq-accordion details[open]').count()) !== 1)
  errors.push('FAQ does not work without JavaScript');
await noJs.close();
await browser.close();
await writeFile(new URL('report.json', out), JSON.stringify({ results, errors }, null, 2));
console.log(
  JSON.stringify(
    {
      viewports: results.length,
      horizontalOverflow: results.some((r) => r.pageOverflow || r.outside.length),
      errors,
    },
    null,
    2,
  ),
);
if (errors.length || results.some((r) => r.pageOverflow || r.outside.length)) process.exitCode = 1;
