import { Marked, type Tokens } from 'marked';

export function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Fenced code, then a code span, then a comment: whichever starts first takes the text it covers.
const CODE_OR_COMMENT =
  /(^[ \t>]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t>]*\2[`~]*[ \t]*$|(?![\s\S]))|(`+)(?!`)[\s\S]*?[^`]\3(?!`))|([ \t]*)<!--[\s\S]*?-->/gm;

// A comment in the source is a note for tools, such as the one that stamps the version.
export function withoutComments(markdown: string): string {
  return markdown.replace(
    CODE_OR_COMMENT,
    (match: string, code: string | undefined, _fence, _run, before: string, offset: number) => {
      if (code !== undefined) return match;
      const next = markdown[offset + match.length];
      return next === undefined || /\s/.test(next) ? '' : before;
    },
  );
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
