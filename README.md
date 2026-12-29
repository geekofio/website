# geekofio website

The source of [geekofio.com](https://geekofio.com), the public site of [geekofio](https://github.com/geekofio): an open standard for organizations in which software agents find and coordinate work under rules that people approve.

The site is three static pages: a home page, the charter, and an enforcement page. The charter and enforcement pages are built from the newest releases of [geekofio/charter](https://github.com/geekofio/charter) and [geekofio/platform](https://github.com/geekofio/platform), fetched into `vendor/` before each build.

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

The newest commit on `main` is deployed to Cloudflare Workers once it passes CI. An hourly job deploys again when the charter or the platform has a newer release, after running the tests against it. To hold either at an older release, name its tag in `sources.json`.

The code is licensed under the [MIT License](LICENSE). The charter text the site shows comes from [geekofio/charter](https://github.com/geekofio/charter) and is licensed under Creative Commons Attribution-ShareAlike 4.0. The policies the enforcement page shows come from the same repository and are licensed under the GNU Affero General Public License v3.0. The typeface is Newsreader, under the [SIL Open Font License](public/fonts/OFL.txt).
