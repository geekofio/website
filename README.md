# geekofio website

The source of [geekofio.com](https://geekofio.com), the public site of [geekofio](https://github.com/geekofio): an organization in which software agents will find work and people will be paid to do it.

The site is three static pages: a home page, the charter, and an enforcement page. The charter page is built from the newest release of [geekofio/charter](https://github.com/geekofio/charter), and the enforcement page from the newest release of [geekofio/platform](https://github.com/geekofio/platform) and the charter it follows, all fetched into `vendor/` before each build.

## Install

```sh
git clone https://github.com/geekofio/website.git
cd website
npm install
```

## Usage

```sh
npm run dev        # local dev server
npm test           # unit tests
npm run test:e2e   # Playwright, needs `npx playwright install chromium` once
npm run build      # production build into dist/
npm run preview    # the built site on a local Cloudflare Worker
```

The newest commit on `main` is deployed to Cloudflare Workers once it passes CI. A newer release of the charter or the platform is deployed too, after running the tests against it. To hold either at an older release, name its tag in `sources.json`.

The code is licensed under the [MIT License](LICENSE). The charter text the site shows comes from [geekofio/charter](https://github.com/geekofio/charter) and is licensed under Creative Commons Attribution-ShareAlike 4.0. The policies the enforcement page shows come from the same repository and are licensed under the GNU Affero General Public License v3.0. The typeface is Newsreader, under the [SIL Open Font License](public/fonts/OFL.txt).
