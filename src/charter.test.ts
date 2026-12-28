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

  it('refuses two headings with the same anchor', () => {
    expect(() => renderCharter(`${sample}\n### 1.1 Again\n`)).toThrow(/share #1\.1/);
  });

  it('refuses a charter with no layers', () => {
    expect(() => renderCharter('# title\n\ntext\n')).toThrow(/no layer headings/);
  });
});

describe('the pinned charter', () => {
  const source = readFileSync('vendor/charter/CHARTER.md', 'utf8');
  const html = renderCharter(source);

  it('has an anchor for every numbered section in the source', () => {
    const numbers = [...source.matchAll(/^#{2,4} (\d+\.\d+) /gm)].map((m) => m[1]);
    expect(numbers.length).toBeGreaterThan(20);
    for (const n of numbers) expect(html).toContain(`id="${n}"`);
  });

  it('has five layers', () => {
    expect(html.match(/<h2 id="layer-\d"/g)).toHaveLength(5);
  });

  it('keeps the draft line as written', () => {
    const line = source.split('\n').find((l) => l.startsWith('Version'));
    expect(line).toBeDefined();
    expect(html).toContain(`<p>${line}</p>`);
  });
});
