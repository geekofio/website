import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { renderCharter } from './src/charter.ts';
import { footer, header, type Page } from './src/layout.ts';

const CHARTER = 'vendor/charter/CHARTER.md';

function page(path: string): Page {
  if (path.endsWith('/index.html')) return 'home';
  if (path.endsWith('/charter.html')) return 'charter';
  return 'none';
}

function pages(): Plugin {
  return {
    name: 'pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        return html
          .replace('<!--header-->', header(page(ctx.path)))
          .replace('<!--footer-->', footer())
          .replace('<!--charter-->', () => renderCharter(readFileSync(CHARTER, 'utf8')));
      },
    },
  };
}

export default defineConfig({
  plugins: [pages()],
  build: {
    target: 'es2022',
    sourcemap: false,
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: ['index.html', 'charter.html', '404.html'],
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'worker/**/*.test.ts'],
  },
});
