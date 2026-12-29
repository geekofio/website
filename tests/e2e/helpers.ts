import { existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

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

// Whether the fetched releases lay the enforcement page out by safeguard.
export function rebuilt(): boolean {
  return (
    existsSync('vendor/platform/conformance/status.json') &&
    /^### 2\.11 Safeguards/m.test(readFileSync('vendor/charter/CHARTER.md', 'utf8'))
  );
}
