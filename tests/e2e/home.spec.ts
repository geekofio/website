import { expect, test } from '@playwright/test';

const widths: Record<string, number> = { mobile: 375, tablet: 768, desktop: 1024 };
const shots = process.env.SHOTS_DIR ?? 'test-results/screens';

const contact = ['mailto:hello@geekofio.com', 'https://github.com/geekofio'];
const sections = [
  '/charter',
  '/charter#2.1',
  '/charter#3.3',
  '/charter#5.7',
  '/charter#3.4',
  '/enforcement',
  '/charter#4.4',
  '/charter#4.1',
  '/charter#4.2',
  '/charter#1.2',
  '/charter#3.4',
  '/charter#5.4',
  '/charter#5.6',
  '/charter#5.1',
  '/charter#4.3',
  'https://github.com/geekofio/charter',
  'https://github.com/geekofio/platform',
  'https://github.com/geekofio/conformance',
  'https://github.com/geekofio/website',
  '/charter#2.14',
  '/charter#3.9',
  '/charter#3.7',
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
  const links = page.locator('main .see a');
  await expect(links).toHaveCount(sections.length);
  for (const link of await links.all()) {
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await page.screenshot({
    path: `${shots}/home-${page.viewportSize()?.width}.png`,
    fullPage: true,
  });
});

test('the home page links where it should', async ({ page, request }) => {
  const hrefs = await page
    .getByRole('main')
    .locator('a')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href')));
  expect(hrefs).toEqual([...sections, ...contact]);
  for (const path of ['/charter', '/enforcement']) {
    expect((await request.get(path)).ok(), path).toBe(true);
  }
});

test('each charter link lands on the section its label names', async ({ page }) => {
  const links = await page
    .locator('main a[href^="/charter#"]')
    .evaluateAll((found) =>
      found.map((a) => ({ href: a.getAttribute('href') ?? '', label: a.textContent.trim() })),
    );
  expect(links).toHaveLength(sections.filter((href) => href.startsWith('/charter#')).length);
  await page.goto('/charter');
  const headings = await page
    .locator('main h3[id]')
    .evaluateAll((found) =>
      Object.fromEntries(found.map((h) => [h.id, h.textContent.trim().toLowerCase()])),
    );
  const wrong = links.filter(({ href, label }) => {
    const id = href.slice('/charter#'.length);
    const title = /^Charter [\d.]+: (.+)$/.exec(label)?.[1] ?? '';
    return !label.startsWith(`Charter ${id}: `) || headings[id] !== `${id} ${title}`.toLowerCase();
  });
  expect(wrong).toEqual([]);
});

test('the home page dates its status and leaves nothing unfilled', async ({ page, request }) => {
  const main = page.getByRole('main');
  const time = main.locator('.status time');
  const day = (await time.getAttribute('datetime')) ?? '';
  // The build may have run just before midnight UTC.
  const built = [0, 1].map((ago) =>
    new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10),
  );
  expect(built).toContain(day);
  await expect(time).toHaveText(
    new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }),
  );
  await expect(main).not.toContainText(/lorem|\btodo\b|\btbd\b|coming soon|\{\{|\[[^\]]*\]/i);
  const html = await (await request.get('/')).text();
  expect(html.match(/<!--[\s\S]*?-->/g)).toEqual([
    "<!-- The date is the build's, so reread this page when any of these stops being true: no openings yet, nothing for sale yet, no money taken in or spent, none tried with paid work. -->",
  ]);
});
