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
