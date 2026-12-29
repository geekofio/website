import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { renderCharter } from './src/charter.ts';
import { statusDate } from './src/home.ts';
import { footer, header, type Page } from './src/layout.ts';
import { renderReference } from './src/reference.ts';
import { charterText, sources, versions } from './src/sources.ts';

function page(path: string): Page {
  if (path.endsWith('/index.html')) return 'home';
  if (path.endsWith('/charter.html')) return 'charter';
  if (path.endsWith('/enforcement.html')) return 'reference';
  return 'none';
}

function pages(): Plugin {
  return {
    name: 'pages',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify(versions()),
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        return html
          .replace('<!--header-->', header(page(ctx.path)))
          .replace('<!--footer-->', footer())
          .replace('<!--as-of-->', () => statusDate())
          .replace('<!--charter-->', () => renderCharter(charterText()))
          .replace('<!--reference-->', () => renderReference(sources()));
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
      input: ['index.html', 'charter.html', 'enforcement.html', '404.html'],
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'worker/**/*.test.ts'],
  },
});
