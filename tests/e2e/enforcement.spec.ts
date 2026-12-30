import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { renderReference, type Sources } from '../../src/reference.ts';
import { sources } from '../../src/sources.ts';
import { CHARTER_ON_GITHUB, rebuilt, shot, fitsWidth } from './helpers.ts';

const fixture = sources('tests/fixtures/sources');
const IDS = [
  'lease-and-stop',
  'forbidden-actions',
  'human-decisions',
  'record',
  'limits',
  'one-step',
];
const WIDTHS: Record<string, number> = { mobile: 375, tablet: 768, desktop: 1024 };

// The built page, with its stylesheet and headers, holding what the fixtures render.
async function open(page: Page, given: Sources): Promise<void> {
  const main = renderReference(given);
  await page.route('**/enforcement', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /(<main class="reference">)[\s\S]*(<\/main>)/,
      (_, start: string, end: string) => `${start}${main}${end}`,
    );
    await route.fulfill({ response, body });
  });
  await page.goto('/enforcement');
}

async function tappable(page: Page, selector: string): Promise<void> {
  const found = page.locator(selector);
  expect(await found.count(), selector).toBeGreaterThan(0);
  for (const target of await found.all()) {
    if (!(await target.isVisible())) continue;
    const box = await target.boundingBox();
    expect(box?.height, selector).toBeGreaterThanOrEqual(44);
  }
}

test('the page by safeguard fits and reads at each width', async ({ page }, info) => {
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) blocked.push(message.text());
  });
  const width = WIDTHS[info.project.name] ?? 375;
  if (info.project.name === 'desktop') await page.setViewportSize({ width, height: 800 });
  await open(page, fixture);

  await expect(page.locator('.safeguards a')).toHaveCount(IDS.length);
  await expect(page.locator('details[open]')).toHaveCount(0);
  for (const target of ['.safeguards a', 'main summary', '.shown a', '.steps .links a', '.read a'])
    await tappable(page, target);
  await fitsWidth(page);
  await shot(page, `safeguards-${width}`);

  for (const summary of await page.locator('main summary').all())
    if (await summary.isVisible()) await summary.click();
  await expect(page.locator('main details:not([open])')).toHaveCount(0);
  await tappable(page, 'main summary');
  await fitsWidth(page);
  await shot(page, `safeguards-${width}-open`);
  expect(blocked).toEqual([]);

  if (info.project.name !== 'desktop') return;
  await page.setViewportSize({ width: 1280, height: 800 });
  await fitsWidth(page);
  await shot(page, 'safeguards-1280-open');
});

test('a page with nothing fully enforced fits and reads', async ({ page }, info) => {
  test.skip(info.project.name === 'tablet', 'checked narrow and wide');
  const width = WIDTHS[info.project.name] ?? 375;
  if (info.project.name === 'desktop') await page.setViewportSize({ width, height: 800 });
  const status = readFileSync('tests/fixtures/status-none-enforced.json', 'utf8');
  await open(page, { ...fixture, status });
  await expect(page.locator('.safeguards')).not.toContainText('Enforced and tested');
  await tappable(page, '.shown a');
  await fitsWidth(page);
  await shot(page, `none-enforced-${width}`);
});

test('every link to a case has a name of its own', async ({ page }) => {
  const status = readFileSync('tests/fixtures/status-none-enforced.json', 'utf8');
  await open(page, { ...fixture, status });
  for (const more of await page.locator('details.more > summary').all())
    if (await more.isVisible()) await more.click();
  const links = page.locator('.shown a');
  await expect(links.first()).toHaveAccessibleName(
    'the test The lease has run out and an agent asks to do something new. Refused.',
  );
  const names: string[] = [];
  for (const link of await links.all())
    names.push((await link.ariaSnapshot()).split('\n')[0] ?? '');
  expect(names.length).toBeGreaterThan(20);
  expect(new Set(names).size).toBe(names.length);
});

test('a long name set as code does not widen the page', async ({ page }) => {
  const long = `\`${'a_very_long_name_'.repeat(6)}\``;
  const status = (fixture.status ?? '')
    .replace('Agents cannot renew it.', `Agents cannot renew ${long}.`)
    .replace('can stop them at once.', `can stop ${long}.`)
    .replace('Nothing checks this yet.', `Nothing checks ${long}.`);
  await open(page, { ...fixture, status });
  await expect(page.locator('main code', { hasText: 'a_very_long_name_' })).toHaveCount(3);
  await fitsWidth(page);
});

test('what maps to no safeguard is shown under other policies', async ({ page }, info) => {
  test.skip(info.project.name === 'tablet', 'checked narrow and wide');
  const width = WIDTHS[info.project.name] ?? 375;
  if (info.project.name === 'desktop') await page.setViewportSize({ width, height: 800 });
  const { policies } = fixture;
  const cases = JSON.stringify([
    ...(JSON.parse(policies.cases) as unknown[]),
    { name: 'messageBusiness', action: 'messageBusiness', permitted: 'deny', autonomous: 'deny' },
  ]);
  const permitted = `${policies.permitted}
// Charter 3.3, writing to a business about work
@id("permit-message-to-business")
permit (principal, action == Geekofio::Action::"messageBusiness", resource);
`;
  await open(page, { ...fixture, policies: { ...policies, cases, permitted } });
  const other = page.locator('#other-policies');
  await other.locator('details.rules > summary').click();
  await expect(other.getByRole('heading', { level: 2 })).toHaveText('Other policies');
  await fitsWidth(page);
  await page.evaluate(() => document.fonts.ready);
  await other.screenshot({ path: `test-results/screens/${info.project.name}-other-${width}.png` });
});

const STATES: [string, Sources][] = [
  ['older', { ...fixture, shownCharterVersion: '99.0.0' }],
  [
    'level',
    { ...fixture, shownCharter: fixture.charter, shownCharterVersion: fixture.charterVersion },
  ],
];

for (const [name, given] of STATES)
  test(`one charter is named while the platform's is ${name}`, async ({ page }) => {
    await open(page, given);
    const main = page.locator('main');
    await expect(main.locator('.intro')).toContainText(
      `Built from platform ${given.platformVersion}, which follows charter ${given.charterVersion}.`,
    );
    const said = (await main.textContent()) ?? '';
    expect(new Set(said.match(/charter \d+\.\d+\.\d+/g))).toEqual(
      new Set([`charter ${given.charterVersion}`]),
    );
    expect(said).not.toContain('99.0.0');
    await expect(main.locator('.revised')).toHaveCount(name === 'older' ? 1 : 0);
    if (name === 'level') return;
    await main.locator('.revised a').click();
    await expect(page).toHaveURL(/\/charter$/);
  });

test('each row of the summary reaches its section', async ({ page }) => {
  await open(page, fixture);
  for (const id of IDS) {
    await page.locator(`.safeguards a[href="#${id}"]`).click();
    expect(new URL(page.url()).hash).toBe(`#${id}`);
    await expect(page.locator(`section[id="${id}"] h2`)).toBeInViewport();
  }
});

test('the folded policies open from the keyboard', async ({ page }) => {
  await open(page, fixture);
  const rules = page.locator('#human-decisions details.rules');
  const summary = rules.locator(':scope > summary');
  await summary.focus();
  await expect(summary).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(rules).toHaveAttribute('open', '');
  await expect(rules.locator('.outcome').first()).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(rules.locator('details.policies > summary')).toBeFocused();
});

test('a section number opens GitHub where the newest charter words it differently', async ({
  page,
}) => {
  const shownCharter = fixture.shownCharter.replace('may create, fund', 'may make, fund');
  expect(shownCharter).not.toBe(fixture.shownCharter);
  await open(page, { ...fixture, status: undefined, shownCharter });
  const number = page.locator('section.clause[id^="section-"] a.num').first();
  await expect(number).toHaveAttribute('href', CHARTER_ON_GITHUB);
});

const FALLBACKS: [string, Sources, string][] = [
  ['no-status', { ...fixture, status: undefined }, 'does not yet publish what it enforces'],
  [
    'old-charter',
    { ...fixture, charter: fixture.charter.replace(/^- One step\..*\n/m, '') },
    'does not list the safeguards',
  ],
];

for (const [name, given, said] of FALLBACKS)
  test(`the fallback for ${name} shows the policies and says why`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'checked at the narrowest width');
    await open(page, given);
    await expect(page.locator('.notice')).toContainText(said);
    await expect(page.locator('.notice')).toBeInViewport();
    await expect(page.locator('.intro .revised a')).toHaveAttribute('href', '/charter');
    await expect(page.locator('section.clause[id^="section-"]')).toHaveCount(3);
    await fitsWidth(page);
    await shot(page, `fallback-${name}-375`);
  });

test('the fetched releases lay out by safeguard once both publish one', async ({ page }) => {
  test.skip(!rebuilt(), 'the releases shown do not yet publish safeguards');
  await page.goto('/enforcement');
  await expect(page.locator('.safeguards a')).toHaveCount(IDS.length);
  // A charter release may list another number of floors, or none this page can match.
  const floors = renderReference(sources()).match(/<li id="floor-/g)?.length ?? 0;
  await expect(page.locator('.floors li')).toHaveCount(floors);
  if (floors === 0) await expect(page.locator('#floors .notice')).toBeVisible();
  const cases = JSON.parse(
    readFileSync('vendor/platform/charter/policies/tests/cases.json', 'utf8'),
  ) as unknown[];
  await expect(page.locator('.outcome .cases li')).toHaveCount(cases.length);
  await tappable(page, 'main summary');
  await fitsWidth(page);
  await shot(page, 'safeguards-released');
});
