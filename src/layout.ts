export type Page = 'home' | 'charter' | 'reference' | 'none';

const SOURCE = 'https://github.com/geekofio/website';
const ORG = 'https://github.com/geekofio';
const CONTACT = 'hello@geekofio.com';
const CHARTER_LICENCE = 'https://creativecommons.org/licenses/by-sa/4.0/';

function current(page: Page, own: Page): string {
  return page === own ? ' aria-current="page"' : '';
}

export function header(page: Page): string {
  return `<header class="site">
      <a class="wordmark" href="/"${current(page, 'home')}>geekofio</a>
      <nav aria-label="Site">
        <a href="/charter"${current(page, 'charter')}>Charter</a>
        <a href="/enforcement"${current(page, 'reference')}>Enforcement</a>
        <a href="${ORG}">GitHub</a>
      </nav>
    </header>`;
}

export function dated(now: Date): string {
  const words = now.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `<time datetime="${now.toISOString().slice(0, 10)}">${words}</time>`;
}

export function footer(): string {
  return `<footer class="site">
      <nav aria-label="Contact and source">
        <a href="mailto:${CONTACT}">${CONTACT}</a>
        <a href="${SOURCE}">Source</a>
      </nav>
      <p>Charter text licensed under <a href="${CHARTER_LICENCE}">CC BY-SA 4.0</a></p>
    </footer>`;
}
