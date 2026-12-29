import { Marked, type Tokens } from 'marked';

export function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// A comment in the source is a note for tools, such as the one that stamps the version.
export function shown(html: string): string {
  return /^\s*<!--[\s\S]*?-->\s*$/.test(html) ? '' : escape(html);
}

export function finish(html: string): string {
  return html
    .replace(/[ \t]+<\/p>/g, '</p>')
    .replace(/<p><\/p>\n?/g, '')
    .replaceAll('<table>', '<div class="table" tabindex="0"><table>')
    .replaceAll('</table>', '</table></div>');
}

const plain = new Marked({
  gfm: true,
  renderer: {
    html({ text }: Tokens.HTML | Tokens.Tag): string {
      return shown(text);
    },
  },
});

export function renderBody(markdown: string): string {
  return finish(plain.parse(markdown, { async: false }) as string);
}
