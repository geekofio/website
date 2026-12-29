import { expect, test } from '@playwright/test';
import { statusDate } from '../../src/home.ts';

const widths: Record<string, number> = { mobile: 375, tablet: 768, desktop: 1024 };
const shots = process.env.SHOTS_DIR ?? 'test-results/screens';
const outside = [
  'mailto:hello@geekofio.com',
  'https://github.com/geekofio',
  'https://github.com/geekofio/charter',
  'https://github.com/geekofio/platform',
  'https://github.com/geekofio/website',
  'https://creativecommons.org/licenses/by-sa/4.0/',
];

test.beforeEach(async ({ page }) => {
  const width = widths[test.info().project.name] ?? 0;
  await page.setViewportSize({ width, height: page.viewportSize()?.height ?? 800 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
});

test('the home page fits the screen', async ({ page }) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  for (const link of await page.locator('main .see a').all()) {
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await page.screenshot({
    path: `${shots}/home-${page.viewportSize()?.width}.png`,
    fullPage: true,
  });
});

test('every link on the home page leads somewhere', async ({ page, request }) => {
  const hrefs = await page
    .locator('a[href]')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
  const broken: string[] = [];
  for (const href of new Set(hrefs)) {
    if (!href.startsWith('/')) {
      if (!outside.includes(href)) broken.push(href);
      continue;
    }
    const [path = '', anchor] = href.split('#');
    const response = await request.get(path);
    if (!response.ok() || (anchor && !(await response.text()).includes(`id="${anchor}"`)))
      broken.push(href);
  }
  expect(broken).toEqual([]);
});

test('the home page dates its status and leaves nothing unfilled', async ({ page }) => {
  const main = page.getByRole('main');
  const time = main.locator('.status time');
  expect(await time.evaluate((el) => el.outerHTML)).toBe(statusDate());
  await expect(main).not.toContainText(/lorem|\btodo\b|\btbd\b|coming soon|<!--|\[[^\]]*\]/i);
});
