import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

async function shot(page: Page, name: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `test-results/screens/${test.info().project.name}-${name}.png`,
    fullPage: !name.startsWith('charter'),
  });
}

const charter = readFileSync('vendor/charter/CHARTER.md', 'utf8');
const enforced = readFileSync('vendor/platform/charter/CHARTER.md', 'utf8');
const cases = JSON.parse(
  readFileSync('vendor/platform/charter/policies/tests/cases.json', 'utf8'),
) as unknown[];
const sections = (text: string): string[] =>
  [...text.matchAll(/^### (\d+\.\d+) /gm)].map(([, n = '']) => n);

async function fitsWidth(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('the home page says what geekofio is and leads to the charter', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'An organization in which software agents will find work and people will be paid to do it.',
  );
  await expect(page.getByRole('heading', { name: 'Where it stands' })).toBeVisible();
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
  await expect(page.locator('header.site').getByRole('link', { name: 'GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/geekofio',
  );
});

test('every page gives the contact address', async ({ page }) => {
  for (const path of ['/', '/charter', '/enforcement', '/no-such-page']) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const link = page.locator('footer.site').getByRole('link', { name: 'hello@geekofio.com' });
    await expect(link, path).toHaveAttribute('href', 'mailto:hello@geekofio.com');
    const lines = await page.locator('footer.site a').evaluateAll((links) =>
      links.map((a) =>
        [...a.getClientRects()].map((r) => ({
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
        })),
      ),
    );
    for (const [i, rects] of lines.entries()) {
      for (const rect of rects) {
        expect(rect.bottom - rect.top, path).toBeGreaterThanOrEqual(44);
        for (const other of lines.slice(i + 1).flat()) {
          const apart =
            Math.min(rect.bottom, other.bottom) <= Math.max(rect.top, other.top) ||
            Math.min(rect.right, other.right) <= Math.max(rect.left, other.left);
          expect(apart, path).toBe(true);
        }
      }
    }
  }
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Contact' })).toBeVisible();
  await expect(
    page.getByRole('main').getByRole('link', { name: 'hello@geekofio.com' }),
  ).toHaveAttribute('href', 'mailto:hello@geekofio.com');
  await expect(page.getByRole('main')).toContainText('Security tab of the affected repository');
  await expect(page.getByRole('main').getByRole('link', { name: 'GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/geekofio',
  );
});

test('the footer is one row beside the licence on a wide screen', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('footer.site');
  await expect(footer.getByRole('link', { name: 'Source' })).toHaveAttribute(
    'href',
    'https://github.com/geekofio/website',
  );
  await expect(footer.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute(
    'href',
    'https://creativecommons.org/licenses/by-sa/4.0/',
  );
  if ((page.viewportSize()?.width ?? 0) < 768) return;
  await page.evaluate(() => document.fonts.ready);
  const edge = await footer.boundingBox();
  const address = await footer.getByRole('link', { name: 'hello@geekofio.com' }).boundingBox();
  const source = await footer.getByRole('link', { name: 'Source' }).boundingBox();
  const licence = await footer.locator('p').boundingBox();
  if (!edge || !address || !source || !licence) throw new Error('the footer has a part missing');
  expect(Math.abs(address.x - edge.x)).toBeLessThanOrEqual(1);
  expect(source.x).toBeGreaterThanOrEqual(address.x + address.width);
  expect(licence.x).toBeGreaterThanOrEqual(source.x + source.width);
  expect(Math.abs(licence.x + licence.width - (edge.x + edge.width))).toBeLessThanOrEqual(1);
  for (const part of [source, licence]) {
    expect(part.y).toBeLessThan(address.y + address.height);
    expect(address.y).toBeLessThan(part.y + part.height);
  }
});

test('the charter page shows the charter as written', async ({ page }) => {
  await page.goto('/charter');
  const layers = charter.match(/^## Layer \d+: /gm)?.length ?? 0;
  expect(layers).toBeGreaterThan(0);
  await expect(page.locator('nav.layers a')).toHaveCount(layers);
  await expect(page.locator('h2[id^="layer-"]')).toHaveCount(layers);
  await expect(page.locator('main h3[id]')).toHaveCount([...charter.matchAll(/^### /gm)].length);
  await fitsWidth(page);
  await shot(page, 'charter');
  const table = page.locator('main .table').first();
  if (await table.count()) {
    await table.evaluate((el) => el.scrollIntoView());
    await shot(page, 'charter-table');
  }
});

test('a section number is a link to that section', async ({ page }) => {
  await page.goto('/charter');
  const [first = '', ...rest] = sections(charter);
  const last = rest.at(-1) ?? first;
  const number = page.locator(`h3[id="${first}"] a.num`);
  await expect(number).toHaveText(first);
  await number.click();
  expect(new URL(page.url()).hash).toBe(`#${first}`);
  await page.goto(`/charter#${last}`);
  await expect(page.locator(`h3[id="${last}"]`)).toBeInViewport();
});

test('the enforcement page shows each section beside its cases and policies', async ({ page }) => {
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) blocked.push(message.text());
  });
  await page.goto('/enforcement');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How the rules are enforced');
  await expect(page.locator('header.site a[aria-current="page"]')).toHaveText('Enforcement');
  const shown = page.locator('section.clause[id^="section-"]');
  const total = await shown.count();
  expect(total).toBeGreaterThan(0);
  await expect(page.locator('.intro')).toContainText(
    `${total} ${total === 1 ? 'section' : 'sections'} of the charter`,
  );
  await expect(page.locator('.intro')).toContainText(/of the platform is \d+ librar(y|ies)\./);
  await expect(page.locator('.outcome')).toHaveCount(total * 3);
  await expect(page.locator('.cases li')).toHaveCount(cases.length);
  const first = shown.first();
  await expect(first.getByRole('heading', { level: 2 })).toBeVisible();
  await expect(first.getByRole('link', { name: /^Read section .+ in the charter$/ })).toBeVisible();
  if (await page.locator('#decision').count())
    await expect(page.locator('#decision svg.diagram')).toBeVisible();
  const unchecked = page.locator('.unchecked');
  if (await unchecked.count()) await expect(unchecked).toContainText(/^The other (\d+ )?numbered/);
  await expect(page.locator('details[open]')).toHaveCount(0);
  for (const summary of await page.locator('summary:visible').all()) {
    const box = await summary.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  await fitsWidth(page);
  await shot(page, 'reference');

  const more = page.locator('details.more').first();
  const folded = (await more.count()) > 0;
  if (folded) {
    const hidden = more.locator('li').first();
    await expect(hidden).toBeHidden();
    await more.locator('summary').click();
    await expect(hidden).toBeVisible();
  }
  const policies = (folded ? shown.filter({ has: more }) : shown)
    .first()
    .locator('details.policies');
  await policies.locator(':scope > summary').click();
  for (const summary of await policies.locator('summary').all()) {
    const box = await summary.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  const policy = policies.locator('details.policy').first();
  await policy.locator('summary').click();
  await expect(policy.locator('pre')).toContainText(/\b(permit|forbid) \(/);
  await fitsWidth(page);
  await (folded ? more : policies).evaluate((el) => el.scrollIntoView());
  await shot(page, 'charter-reference-open');
  expect(blocked).toEqual([]);
});

test('the old reference address lands on enforcement', async ({ page }) => {
  await page.goto('/reference');
  await expect(page).toHaveURL(/\/enforcement$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How the rules are enforced');
});

test('an enforcement section number leads to that section of the charter it quotes', async ({
  page,
}) => {
  await page.goto('/enforcement');
  const number = page.locator('section.clause[id^="section-"] a.num').first();
  const id = (await number.textContent()) ?? '';
  expect(sections(enforced)).toContain(id);
  const href = await number.getAttribute('href');
  if (href !== `/charter#${id}`) {
    expect(href).toMatch(/^https:\/\/github\.com\/geekofio\/charter\/blob\/v[\d.]+\/CHARTER\.md$/);
    return;
  }
  await number.click();
  expect(new URL(page.url()).hash).toBe(`#${id}`);
  await expect(page.locator(`h3[id="${id}"]`)).toBeInViewport();
});

test('enforcement tables stack on a narrow screen', async ({ page }) => {
  await page.goto('/enforcement');
  const cell = page.locator('section.clause td').first();
  test.skip((await cell.count()) === 0, 'no section shown has a table');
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
