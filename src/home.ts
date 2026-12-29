import { readFileSync } from 'node:fs';

const HEADING = /^#{2,3} \[?\d+\.\d+\.\d+.*\((\d{4}-\d{2}-\d{2})\)\s*$/m;

export function releaseDate(changelog: string): string {
  const found = HEADING.exec(changelog)?.[1];
  if (!found) throw new Error('a changelog has no dated release');
  return found;
}

export function asOf(changelogs: string[]): string {
  const newest = changelogs.map(releaseDate).sort().at(-1);
  if (!newest) throw new Error('there is no changelog to date the home page by');
  const words = new Date(`${newest}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `<time datetime="${newest}">${words}</time>`;
}

export function statusDate(vendor = 'vendor'): string {
  return asOf(
    ['charter', 'platform'].map((repo) => readFileSync(`${vendor}/${repo}/CHANGELOG.md`, 'utf8')),
  );
}
