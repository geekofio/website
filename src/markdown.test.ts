import { describe, expect, it } from 'vitest';
import { renderCharter } from './charter';
import { renderBody, withoutComments } from './markdown';

const marked = 'Version 1.2.3, draft. <!-- x-release-please-version -->';

describe('comments in the source', () => {
  it('are left out of a paragraph, with no space where they stood', () => {
    expect(renderBody(marked)).toBe('<p>Version 1.2.3, draft.</p>\n');
  });

  it('are left out when they stand alone, across lines too', () => {
    expect(renderBody('One.\n\n<!-- a\nnote -->\n\nTwo.')).toBe('<p>One.</p>\n<p>Two.</p>\n');
  });

  it('keep what stands between or beside them', () => {
    expect(renderBody('<!-- a --> Important sentence. <!-- b -->')).toBe(
      '<p>Important sentence.</p>\n',
    );
    expect(renderBody('<!-- a --> <script>x</script> <!-- b -->')).toContain(
      '&lt;script&gt;x&lt;/script&gt;',
    );
    expect(renderBody('<div>\n<!-- note -->\n</div>')).not.toContain('note');
    expect(renderBody('<div>\n<!-- note -->\n</div>')).toContain('&lt;div&gt;');
  });

  it('are left out of list items, table cells and headings', () => {
    expect(renderBody('- one <!-- c -->\n- two')).toContain('<li>one</li>');
    expect(renderBody('| A <!-- c --> |\n|---|\n| 1 <!-- d --> |')).toMatch(
      /<th>A<\/th>[\s\S]*<td>1<\/td>/,
    );
    const html = renderCharter(
      `# title\n\n${marked}\n\n## Layer 1: First <!-- c -->\n\n### Terms <!-- d -->\n\nText.\n`,
    );
    expect(html).toContain('<p>Version 1.2.3, draft.</p>');
    expect(html).toContain('<span class="sep">: </span>First</h2>');
    expect(html).toContain('<h3 id="terms">Terms</h3>');
    expect(html).not.toContain('--');
  });

  it('are kept inside code, where they are part of what is shown', () => {
    for (const kept of [
      'Use `<!-- x -->` here.',
      'Use ``<!-- x -->`` here.',
      'Use `a\n<!-- x -->` here.',
      'a\n\n```\n<!-- kept -->\n```\n',
      'a\n\n~~~html\n<!-- kept -->\n~~~\n',
      '- item\n\n  ```\n  <!-- kept -->\n  ```\n',
      '> ```\n> <!-- kept -->\n> ```\n',
      '````\n```\n<!-- kept -->\n```\n````\n',
      '```\n<!-- kept, and the fence never closes\n',
    ])
      expect(withoutComments(kept), kept).toBe(kept);
    expect(withoutComments('a\n\n```\n<!-- kept -->\n```\n\nb <!-- gone -->\n')).toBe(
      'a\n\n```\n<!-- kept -->\n```\n\nb\n',
    );
  });

  it('are removed whole when they hold code marks, and leave the words around them apart', () => {
    expect(withoutComments('a <!-- see `x` --> b')).toBe('a b');
    expect(withoutComments('a <!-- ``` --> b `c` <!-- d -->')).toBe('a b `c`');
    expect(withoutComments('One <!-- c -->two')).toBe('One two');
    expect(withoutComments('One<!-- c -->two')).toBe('Onetwo');
    expect(withoutComments('a `<!--` b <!-- c --> d')).toBe('a `<!--` b d');
  });

  it('do not hide other markup or an unfinished comment, which are shown as written', () => {
    expect(renderBody('One <b>two</b> three.')).toBe('<p>One &lt;b&gt;two&lt;/b&gt; three.</p>\n');
    expect(renderBody('<!-- open <b>bold</b>')).toContain('&lt;b&gt;bold&lt;/b&gt;');
  });
});

describe('markup in the source', () => {
  it('is shown as text after a raw code, pre, kbd or script tag too', () => {
    for (const tag of ['code', 'pre', 'kbd', 'script']) {
      const html = renderBody(`a <${tag}> <img src=x onerror=alert(1) b`);
      expect(html, tag).toBe(`<p>a &lt;${tag}&gt; &lt;img src=x onerror=alert(1) b</p>\n`);
    }
    expect(renderBody('| a |\n|---|\n| <code> <img src=x |')).toContain('&lt;img src=x');
  });

  it('is shown as text in a charter heading and the list of layers', () => {
    const html = renderCharter('# t\n\n## Layer 1: A <code> <img src=x\n\nz <kbd> <svg onload=1\n');
    expect(html).not.toMatch(/<(img|svg)\b/);
    expect(html.match(/&lt;img src=x/g)).toHaveLength(2);
  });

  it('keeps entities, quotes and escapes reading as they did', () => {
    expect(renderBody('Tom & Jerry\'s "show" &amp; more \\< less')).toBe(
      '<p>Tom &amp; Jerry&#39;s &quot;show&quot; &amp; more &lt; less</p>\n',
    );
    expect(renderBody('Use `<b>` and **bold** and *em*.')).toBe(
      '<p>Use <code>&lt;b&gt;</code> and <strong>bold</strong> and <em>em</em>.</p>\n',
    );
  });

  it('links only to web, mail and same-site addresses, and shows no images', () => {
    expect(renderBody('[a](https://example.com/?q="x")')).toBe(
      '<p><a href="https://example.com/?q=&quot;x&quot;">a</a></p>\n',
    );
    expect(renderBody('[b](/charter#3.2) [c](#top) [d](mailto:x@example.com)')).toContain(
      '<a href="/charter#3.2">b</a> <a href="#top">c</a> <a href="mailto:x@example.com">d</a>',
    );
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,x',
      '//evil.example/x',
      'JaVaScRiPt:x',
      '/\\evil.example',
      '/&#47;evil.example',
      '/&sol;evil.example',
      '/&Tab;/evil.example',
      '</\t/evil.example>',
    ])
      expect(renderBody(`[click](${bad})`), bad).toBe('<p>click</p>\n');
    expect(renderBody('![alt <b>](https://example.com/x.png "t")')).toBe('<p>alt &lt;b&gt;</p>\n');
    expect(renderBody('![the **new** logo \\*](x.png)')).toBe('<p>the new logo *</p>\n');
    expect(renderBody('<https://example.com>')).toBe(
      '<p><a href="https://example.com">https://example.com</a></p>\n',
    );
  });
});
