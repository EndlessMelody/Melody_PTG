import AxeBuilder from '@axe-core/playwright';
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.MELODY_PREVIEW_URL ?? 'http://127.0.0.1:4322/';
const browser = await chromium.launch();
const reports = [];
await mkdir('artifacts/visual', { recursive: true });
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    const audit = async (state) => {
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      reports.push({
        width,
        state,
        violations: result.violations,
        needsReview: result.incomplete.map((item) => ({
          id: item.id,
          targets: item.nodes.map((node) => node.target),
        })),
      });
    };
    await page.goto(base, { waitUntil: 'networkidle' });
    await expect(page.locator('.ghost-fibers-container')).toHaveAttribute('data-renderer', 'webgl');
    await audit('collapsed');
    await page.locator('[data-expand-rules]').click();
    await page.locator('.pricing-comparison > summary').click();
    await page.locator('.brief-options > summary').click();
    await page.locator('.brief-preview > summary').click();
    await page.locator('[data-brief-next]').click();
    await page.locator('[data-brief-next]').click();
    await audit('expanded guide and booking fields');
    if (width === 390) {
      await page.locator('.site-header .menu-toggle').click();
      await audit('mobile menu');
      await page.keyboard.press('Escape');
    }
    await page.goto(new URL('guide/', base).href, { waitUntil: 'networkidle' });
    await audit('printable guide');
    await context.close();
  }
  await writeFile('artifacts/visual/accessibility-results.json', JSON.stringify(reports, null, 2));
  const violations = reports.flatMap((report) =>
    report.violations.map((item) => ({
      width: report.width,
      state: report.state,
      id: item.id,
      nodes: item.nodes.map((node) => ({ target: node.target, reason: node.failureSummary })),
    })),
  );
  console.log(
    JSON.stringify(
      {
        states: reports.length,
        violations,
        manualReview: 'Canvas backgrounds and translucent surfaces also require visual review.',
      },
      null,
      2,
    ),
  );
  expect(violations).toEqual([]);
} finally {
  await browser.close();
}
