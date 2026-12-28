import { Marked, type Tokens } from 'marked';

interface Layer {
  id: string;
  label: string;
  title: string;
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function renderCharter(markdown: string): string {
  const layers: Layer[] = [];
  const seen = new Set<string>();

  const claim = (id: string): string => {
    if (seen.has(id)) throw new Error(`the charter has two headings that would share #${id}`);
    seen.add(id);
    return id;
  };

  const marked = new Marked({
    gfm: true,
    renderer: {
      html({ text }: Tokens.HTML | Tokens.Tag): string {
        return escape(text);
      },
      heading({ tokens, text, depth }: Tokens.Heading): string {
        const inline = this.parser.parseInline(tokens);
        const layer = /^(Layer (\d+)): (.+)$/s.exec(inline);
        if (depth === 2 && layer) {
          const [, label = '', number = '', title = ''] = layer;
          const id = claim(`layer-${number}`);
          layers.push({ id, label, title });
          return `<h2 id="${id}"><a class="num" href="#${id}">${label}</a><span class="sep">: </span>${title}</h2>\n`;
        }
        const section = /^(\d+\.\d+) (.+)$/s.exec(inline);
        if (section) {
          const [, number = '', title = ''] = section;
          const id = claim(number);
          return `<h${depth} id="${id}"><a class="num" href="#${id}">${number}</a> ${title}</h${depth}>\n`;
        }
        if (depth === 1) return `<h1>${inline}</h1>\n`;
        return `<h${depth} id="${claim(slug(text))}">${inline}</h${depth}>\n`;
      },
    },
  });

  const html = (marked.parse(markdown, { async: false }) as string)
    .replaceAll('<table>', '<div class="table" tabindex="0"><table>')
    .replaceAll('</table>', '</table></div>');

  const first = layers[0];
  if (!first) throw new Error('the charter has no layer headings');
  const list = layers.map((l) => `<li><a href="#${l.id}">${l.label}</a> ${l.title}</li>`).join('');
  const contents = `<nav class="layers" aria-label="Layers"><ol>${list}</ol></nav>\n`;
  return html.replace(`<h2 id="${first.id}">`, `${contents}<h2 id="${first.id}">`);
}
