import { escape } from './markdown.ts';

export interface Crate {
  name: string;
  manifest: string;
  lib: string;
  program: boolean;
}

function crateDoc(lib: string): string {
  const lines: string[] = [];
  for (const line of lib.split('\n')) {
    if (!line.startsWith('//!')) break;
    lines.push(line.slice(3).trim());
  }
  return lines
    .join(' ')
    .replace(/\[`([^`]+)`\]/g, '$1')
    .replaceAll('`', '');
}

const WIDTH = 340;
const BOX = { w: 92, h: 30 };

function round(n: number): string {
  return String(Math.round(n * 10) / 10);
}

export interface CallPath {
  steps: string[];
  ends: string[];
}

const CALL = /Every call an agent makes is (.+?),? and then (.+?)\./;

export function callPath(crates: Crate[]): CallPath | undefined {
  const service = crates.find((c) => c.name === 'service');
  if (!service) return undefined;
  const said = CALL.exec(crateDoc(service.lib));
  const steps = said?.[1]?.split(/,\s*/) ?? [];
  const ends = said?.[2]?.split(/,\s*(?:or\s+)?|\s+or\s+/) ?? [];
  if (steps.length === 0 || ends.length < 2 || ends.length > 3)
    throw new Error('the service library no longer says how a call is handled');
  return { steps: steps.map(escape), ends: ends.map(escape) };
}

function wrapped(text: string, x: number, y: number): string {
  const words = text.split(' ');
  if (text.length <= 12 || words.length < 3)
    return `<text x="${x}" y="${y}" text-anchor="middle">${text}</text>`;
  const first = words.slice(0, 2).join(' ');
  const rest = words.slice(2).join(' ');
  return `<text x="${x}" y="${y}" text-anchor="middle">${first}<tspan x="${x}" dy="15">${rest}</tspan></text>`;
}

export function callSvg(path: CallPath): string {
  const mid = WIDTH / 2;
  const out: string[] = [
    `<text class="caps" x="${mid}" y="14" text-anchor="middle">an agent's call</text>`,
  ];
  let y = 22;
  for (const step of path.steps) {
    out.push(
      `<path class="line" d="M${mid} ${y}V${y + 22}"/>`,
      `<rect class="box" x="${mid - 60}" y="${y + 22}" width="120" height="${BOX.h}"/>`,
      `<text class="strong" x="${mid}" y="${y + 42}" text-anchor="middle">${step}</text>`,
    );
    y += 22 + BOX.h;
  }
  const xs = path.ends.map((_, i) => ((i + 0.5) * WIDTH) / path.ends.length);
  const fork = y + 22;
  out.push(
    `<path class="line" d="M${mid} ${y}V${fork}M${round(xs[0] as number)} ${fork + 18}V${fork}H${round(xs.at(-1) as number)}V${fork + 18}${xs
      .slice(1, -1)
      .map((x) => `M${round(x)} ${fork}V${fork + 18}`)
      .join('')}"/>`,
  );
  path.ends.forEach((end, i) => out.push(wrapped(end, Number(round(xs[i] as number)), fork + 36)));
  return `<svg class="diagram" viewBox="0 0 ${WIDTH} ${fork + 60}" role="img" aria-labelledby="call-title"><title id="call-title">An agent's call is ${path.steps.join(', ')}, then ${path.ends.join(' or ')}</title>${out.join('')}</svg>`;
}
