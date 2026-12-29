import { Marked, type Tokens } from 'marked';

export function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// A comment in the source is a note for tools, such as the one that stamps the version.
export function withoutComments(markdown: string): string {
  return markdown
    .split(/(^```[\s\S]*?^```[^\n]*$|^~~~[\s\S]*?^~~~[^\n]*$|`[^`\n]*`)/m)
    .map((part, i) => (i % 2 ? part : part.replace(/[ \t]*<!--[\s\S]*?-->/g, '')))
    .join('');
}

export function wrapTables(html: string): string {
  return html
    .replaceAll('<table>', '<div class="table" tabindex="0"><table>')
    .replaceAll('</table>', '</table></div>');
}

const plain = new Marked({
  gfm: true,
  renderer: {
    html({ text }: Tokens.HTML | Tokens.Tag): string {
      return escape(text);
    },
  },
});

export function renderBody(markdown: string): string {
  return wrapTables(plain.parse(withoutComments(markdown), { async: false }) as string);
}
