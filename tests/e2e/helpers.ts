import { expect, test, type Page } from '@playwright/test';
import { renderReference } from '../../src/reference.ts';
import { sources } from '../../src/sources.ts';

export async function shot(page: Page, name: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `test-results/screens/${test.info().project.name}-${name}.png`,
    fullPage: !name.startsWith('charter'),
  });
}

export async function fitsWidth(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

export const CHARTER_ON_GITHUB =
  /^https:\/\/github\.com\/geekofio\/charter\/blob\/v[\d.]+\/CHARTER\.md#[\p{L}\p{N}_-]+$/u;

// Whether the fetched releases lay the enforcement page out by safeguard.
export function rebuilt(): boolean {
  return renderReference(sources()).includes('class="safeguards"');
}
