import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderCharter } from './charter';

const sample = `# sample charter

Draft line.

## How to read this

Text.

## Layer 1: First

### 1.1 Scope

One <two> & three.

| A | B |
|---|---|
| 1 | 2 |

## Layer 2: Second (outline)

### Pilot thresholds
`;

describe('renderCharter', () => {
  const html = renderCharter(sample);

  it('makes every numbered section a link to itself', () => {
    expect(html).toContain('<h3 id="1.1"><a class="num" href="#1.1">1.1</a> Scope</h3>');
  });

  it('gives each layer an anchor and keeps its full title', () => {
    expect(html).toContain(
      '<h2 id="layer-2"><a class="num" href="#layer-2">Layer 2</a><span class="sep">: </span>Second (outline)</h2>',
    );
  });

  it('lists the layers once, just before the first', () => {
    expect(html.match(/<nav class="layers"/g)).toHaveLength(1);
    expect(html.indexOf('<nav class="layers"')).toBeGreaterThan(html.indexOf('how-to-read-this'));
    expect(html.indexOf('<nav class="layers"')).toBeLessThan(html.indexOf('<h2 id="layer-1"'));
    expect(html).toContain('<li><a href="#layer-2">Layer 2</a> Second (outline)</li>');
  });

  it('gives unnumbered headings an id', () => {
    expect(html).toContain('<h3 id="pilot-thresholds">Pilot thresholds</h3>');
  });

  it('wraps tables so they can scroll on a narrow screen', () => {
    expect(html).toContain('<div class="table" tabindex="0"><table>');
    expect(html).toContain('</table></div>');
  });

  it('escapes text', () => {
    expect(html).toContain('One &lt;two&gt; &amp; three.');
  });

  it('renders inline markup in a heading', () => {
    const marked = renderCharter(`${sample}\n### 2.1 The \`gateway\` & *more*\n`);
    expect(marked).toContain(
      '<h3 id="2.1"><a class="num" href="#2.1">2.1</a> The <code>gateway</code> &amp; <em>more</em></h3>',
    );
  });

  it('refuses two headings with the same anchor', () => {
    expect(() => renderCharter(`${sample}\n### 1.1 Again\n`)).toThrow(/share #1\.1/);
  });

  it('refuses a charter with no layers', () => {
    expect(() => renderCharter('# title\n\ntext\n')).toThrow(/no layer headings/);
  });
});

describe('the fetched charter', () => {
  const source = readFileSync('vendor/charter/CHARTER.md', 'utf8');
  const html = renderCharter(source);
  const numbers = (text: string): string[] =>
    [...text.matchAll(/^#{2,4} (\d+\.\d+) /gm)].map(([, n = '']) => n);

  it('has an anchor for every numbered section in the source', () => {
    expect(numbers(source).length).toBeGreaterThan(0);
    for (const n of numbers(source)) expect(html).toContain(`id="${n}"`);
  });

  it('carries every line, list item and table cell of the source', () => {
    const text = html
      .replace(/<nav class="layers".*?<\/nav>/s, '')
      .replace(/<\/?(a|span|code|em|strong)\b[^>]*>/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&quot;', '"')
      .replaceAll('&#39;', "'")
      .replaceAll('&amp;', '&')
      .replace(/\s+/g, ' ');
    const pieces = source
      .replace(/<!--[\s\S]*?-->/g, '')
      .split('\n')
      .filter((line) => line.trim() !== '' && !/^\|[-| ]+\|$/.test(line))
      .flatMap((line) => (line.startsWith('|') ? line.split('|') : [line]))
      .map((piece) =>
        piece
          .replace(/^#+ /, '')
          .replace(/^(-|\d+\.) /, '')
          .replace(/\s+/g, ' ')
          .trim(),
      )
      .filter((piece) => piece !== '');
    expect(pieces.length).toBeGreaterThan(numbers(source).length);
    for (const piece of pieces) expect(text).toContain(piece);
  });

  it('has a heading for each layer in the source', () => {
    const layers = source.match(/^## Layer \d+: /gm) ?? [];
    expect(layers.length).toBeGreaterThan(0);
    expect(html.match(/<h2 id="layer-\d+"/g)).toHaveLength(layers.length);
  });
});
