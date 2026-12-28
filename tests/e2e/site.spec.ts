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
  await expect(links).toHaveCount(3);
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

test('an unknown address gets the not found page', async ({ page }) => {
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'There is no page at this address.',
  );
  await shot(page, 'not-found');
});

test('pages carry a content security policy and the health check answers', async ({ request }) => {
  const home = await request.get('/');
  expect(home.headers()['content-security-policy']).toContain("default-src 'none'");
  expect(home.headers()['x-content-type-options']).toBe('nosniff');
  expect(home.headers()['strict-transport-security']).toBe('max-age=31536000');
  const health = await request.get('/api/health');
  expect(await health.json()).toEqual({ ok: true });
});
