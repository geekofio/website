import { Marked, type RendererObject, type Tokens } from 'marked';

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

function escapeText(text: string): string {
  return text
    .replace(/&(?!#?\w+;)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// The source is fetched, so nothing in it reaches the page as markup of its own.
export const safe: RendererObject = {
  html({ text }: Tokens.HTML | Tokens.Tag): string {
    return escape(text);
  },
  // marked passes text after a raw <code>, <pre>, <kbd> or <script> tag through untouched.
  text(token: Tokens.Text | Tokens.Escape): string {
    return 'tokens' in token && token.tokens
      ? this.parser.parseInline(token.tokens)
      : escapeText(token.text);
  },
  link({ href, tokens }: Tokens.Link): string {
    const text = this.parser.parseInline(tokens);
    return /^(https?:\/\/|mailto:|#|\/(?![/\\&\s]))/i.test(href)
      ? `<a href="${escapeText(href)}">${text}</a>`
      : text;
  },
  image({ tokens, text }: Tokens.Image): string {
    return escapeText(tokens ? this.parser.parseInline(tokens, this.parser.textRenderer) : text);
  },
};

const plain = new Marked({ gfm: true, renderer: safe });

export function renderInline(markdown: string): string {
  return plain.parseInline(withoutComments(markdown), { async: false }) as string;
}

export function renderBody(markdown: string): string {
  return wrapTables(plain.parse(withoutComments(markdown), { async: false }) as string);
}
