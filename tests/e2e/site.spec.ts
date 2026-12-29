import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

async function shot(page: Page, name: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `test-results/screens/${test.info().project.name}-${name}.png`,
    fullPage: !name.startsWith('charter'),
  });
}

async function fitsWidth(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('the home page says what geekofio is and leads to the charter', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Reliable livelihoods, from organizations run by software under rules people approve.',
  );
  await expect(page.getByRole('heading', { name: 'How it works' })).toBeVisible();
  await fitsWidth(page);
  await shot(page, 'home');
  await page.getByRole('link', { name: 'Read the charter' }).click();
  await expect(page).toHaveURL(/\/charter$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('geekofio charter');
});

test('the reading column sits in the middle of the page', async ({ page }) => {
  await page.goto('/');
  const width = page.viewportSize()?.width ?? 0;
  for (const part of ['header.site', 'main', 'footer.site']) {
    const box = await page.locator(part).boundingBox();
    expect(box, part).not.toBeNull();
    if (!box) continue;
    expect(Math.abs(box.x - (width - box.x - box.width)), part).toBeLessThanOrEqual(1);
  }
});

test('the home page in a dark colour scheme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const paper = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(paper).toBe('rgb(22, 21, 19)');
  await shot(page, 'home-dark');
});

test('the header links are large enough to tap', async ({ page }) => {
  await page.goto('/');
  const links = page.locator('header.site a');
  await expect(links).toHaveCount(4);
  for (const link of await links.all()) {
    const box = await link.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  await expect(page.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/geekofio',
  );
});

test('the charter page shows the charter as written', async ({ page }) => {
  await page.goto('/charter');
  await expect(page.getByText(/^Version \d+\.\d+, draft\. Not adopted\./)).toBeVisible();
  await expect(page.locator('nav.layers a')).toHaveCount(5);
  await expect(page.locator('h2[id^="layer-"]')).toHaveCount(5);
  await fitsWidth(page);
  await shot(page, 'charter');
  await page.locator('h3[id="3.8"]').evaluate((h) => h.scrollIntoView());
  await shot(page, 'charter-table');
});

test('a section number is a link to that section', async ({ page }) => {
  await page.goto('/charter');
  const number = page.locator('h3[id="1.2"] a.num');
  await expect(number).toHaveText('1.2');
  await number.click();
  await expect(page).toHaveURL(/\/charter#1\.2$/);
  await page.goto('/charter#3.8');
  await expect(page.locator('h3[id="3.8"]')).toBeInViewport();
});

test('the reference page shows a section beside its policies and cases', async ({ page }) => {
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) blocked.push(message.text());
  });
  await page.goto('/reference');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'The charter, and what holds it in place',
  );
  await expect(page.locator('header.site a[aria-current="page"]')).toHaveText('Reference');
  const actions = page.locator('#section-3\\.3');
  await expect(actions.getByRole('heading', { level: 2 })).toContainText('Actions');
  await expect(actions.locator('svg.strip')).toBeVisible();
  await expect(page.locator('#built svg.diagram').last()).toBeVisible();
  await fitsWidth(page);
  await shot(page, 'reference');

  const wide = (page.viewportSize()?.width ?? 0) >= 1088;
  if (!wide) await actions.locator('details.narrow-only > summary').click();
  const policy = actions.locator('details.policy:visible').first();
  await policy.locator('summary').click();
  await expect(policy.locator('pre')).toContainText('action in Geekofio::Action::"Free"');
  await actions.getByText('The cases').click();
  await expect(actions.locator('.cases li')).toHaveCount(15);
  await fitsWidth(page);
  await actions.scrollIntoViewIfNeeded();
  await shot(page, 'charter-reference-open');
  expect(blocked).toEqual([]);
});

test('a reference section number leads to that section of the charter it quotes', async ({
  page,
}) => {
  await page.goto('/reference');
  const number = page.locator('#section-3\\.8 a.num');
  const href = await number.getAttribute('href');
  if (href !== '/charter#3.8') {
    expect(href).toMatch(/^https:\/\/github\.com\/geekofio\/charter\/blob\/v[\d.]+\/CHARTER\.md$/);
    return;
  }
  await number.click();
  await expect(page).toHaveURL(/\/charter#3\.8$/);
  await expect(page.locator('h3[id="3.8"]')).toBeInViewport();
});

test('reference tables stack on a narrow screen', async ({ page }) => {
  await page.goto('/reference');
  const cell = page.locator('#section-3\\.3 td').first();
  const display = await cell.evaluate((td) => getComputedStyle(td).display);
  expect(display).toBe((page.viewportSize()?.width ?? 0) <= 544 ? 'block' : 'table-cell');
});

test('an unknown address gets the not found page', async ({ page }) => {
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'There is no page at this address.',
  );
  await shot(page, 'not-found');
});

test('pages carry a content security policy, and the health check and versions answer', async ({
  request,
}) => {
  const home = await request.get('/');
  expect(home.headers()['content-security-policy']).toContain("default-src 'none'");
  expect(home.headers()['x-content-type-options']).toBe('nosniff');
  expect(home.headers()['strict-transport-security']).toBe('max-age=31536000');
  const health = await request.get('/api/health');
  expect(await health.json()).toEqual({ ok: true });
  const version = (await (await request.get('/version.json')).json()) as Record<string, string>;
  const recorded = (name: string): string =>
    (
      JSON.parse(readFileSync(`vendor/${name}/.release-please-manifest.json`, 'utf8')) as Record<
        string,
        string
      >
    )['.'] ?? '';
  expect(version).toEqual({ charter: recorded('charter'), platform: recorded('platform') });
});
