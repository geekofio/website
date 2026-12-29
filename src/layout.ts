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
        <a href="/reference"${current(page, 'reference')}>Reference</a>
        <a href="${ORG}">GitHub</a>
      </nav>
    </header>`;
}

export function footer(): string {
  return `<footer class="site">
      <p><a href="mailto:${CONTACT}">${CONTACT}</a></p>
      <p><a href="${SOURCE}">Source of this site</a></p>
      <p>
        The charter text is licensed under
        <a href="${CHARTER_LICENCE}">Creative Commons Attribution-ShareAlike 4.0</a>.
      </p>
    </footer>`;
}
