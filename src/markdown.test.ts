import { describe, expect, it } from 'vitest';
import { renderCharter } from './charter';
import { renderBody } from './markdown';

const marked = 'Version 1.2.3, draft. <!-- x-release-please-version -->';

describe('comments in the source', () => {
  it('are left out of a paragraph, with no space where they stood', () => {
    expect(renderBody(marked)).toBe('<p>Version 1.2.3, draft.</p>\n');
  });

  it('are left out when they stand alone, across lines too', () => {
    expect(renderBody('One.\n\n<!-- a\nnote -->\n\nTwo.')).toBe('<p>One.</p>\n<p>Two.</p>\n');
  });

  it('are left out of the charter page', () => {
    const html = renderCharter(`# title\n\n${marked}\n\n## Layer 1: First\n\nText.\n`);
    expect(html).toContain('<p>Version 1.2.3, draft.</p>');
    expect(html).not.toContain('x-release-please');
  });

  it('do not hide other markup, which is still shown as written', () => {
    expect(renderBody('One <b>two</b> three.')).toBe('<p>One &lt;b&gt;two&lt;/b&gt; three.</p>\n');
    expect(renderBody('<script>alert(1)</script>')).toContain('&lt;script&gt;');
    expect(renderBody('<!-- open <b>bold</b>')).not.toContain('<b>');
  });
});
