import { escape } from './markdown.ts';

export interface Crate {
  name: string;
  manifest: string;
  lib: string;
  program: boolean;
}

export interface Part {
  name: string;
  summary: string;
  uses: string[];
  direct: string[];
  rank: number;
  outside: string[];
}

const PREFIX = 'geekofio-';
const OUTSIDE: Record<string, string> = {
  sqlx: 'PostgreSQL',
  'cedar-policy': "the charter's policies",
  hyper: 'public web pages',
};

function dependencies(manifest: string, crate: string): string[] {
  const block = manifest.split(/^\[/m).find((s) => s.startsWith('dependencies]')) ?? '';
  const unread =
    /^\[(dependencies\.|target\..*dependencies)/m.test(manifest) ||
    /^[A-Za-z0-9_-]+\.[a-z]/m.test(block) ||
    /\bpackage\s*=/.test(block) ||
    /^(?:["']|\s+[\w"'-]+\s*=)/m.test(block);
  if (unread)
    throw new Error(`library ${crate} declares a dependency in a form the map cannot read`);
  return [...block.matchAll(/^([A-Za-z0-9_-]+)\s*=/gm)].map(([, name = '']) => name);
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

export function parts(crates: Crate[]): Part[] {
  if (crates.length === 0) throw new Error('the platform has no libraries');
  const names = new Set(crates.map((c) => c.name));
  const made = crates.map((c) => {
    const summary = /^.*?\.(?=\s|$)/.exec(crateDoc(c.lib))?.[0];
    if (!summary) throw new Error(`library ${c.name} does not say what it is`);
    const deps = dependencies(c.manifest, c.name);
    const uses = deps.filter((d) => d.startsWith(PREFIX)).map((d) => d.slice(PREFIX.length));
    for (const u of uses) if (!names.has(u)) throw new Error(`${c.name} builds on unknown ${u}`);
    const outside = deps.flatMap((d) => OUTSIDE[d] ?? []);
    return { name: c.name, summary, uses, direct: [] as string[], rank: -1, outside };
  });
  const by = new Map(made.map((p) => [p.name, p]));
  const get = (name: string): Part => by.get(name) as Part;
  const rank = (p: Part, trail: string[] = []): number => {
    if (trail.includes(p.name)) throw new Error(`${p.name} builds on itself`);
    if (p.rank < 0)
      p.rank = p.uses.length
        ? 1 + Math.max(...p.uses.map((u) => rank(get(u), [...trail, p.name])))
        : 0;
    return p.rank;
  };
  made.forEach((p) => rank(p));
  const reaches = (from: string, to: string): boolean =>
    get(from).uses.some((u) => u === to || reaches(u, to));
  for (const p of made)
    p.direct = p.uses.filter((u) => !p.uses.some((o) => o !== u && reaches(o, u)));
  for (const label of new Set(made.flatMap((p) => p.outside))) {
    const users = made.filter((p) => p.outside.includes(label));
    const low = Math.min(...users.map((p) => p.rank));
    for (const p of users) if (p.rank !== low) p.outside = p.outside.filter((o) => o !== label);
  }
  const used = (p: Part): number => made.filter((o) => o.direct.includes(p.name)).length;
  return made.sort(
    (a, b) =>
      b.rank - a.rank ||
      used(b) - used(a) ||
      b.uses.length - a.uses.length ||
      a.name.localeCompare(b.name),
  );
}

const WIDTH = 340;
const BOX = { w: 92, h: 30 };
const ROW = 74;

function round(n: number): string {
  return String(Math.round(n * 10) / 10);
}

export function mapSvg(list: Part[]): string {
  const top = Math.max(...list.map((p) => p.rank));
  const at = new Map<string, { x: number; y: number }>();
  const lines: string[] = [];
  const labels: string[] = [];
  const texts: { x: number; y: number }[] = [];
  for (let r = top; r >= 0; r--) {
    const y = 12 + (top - r) * ROW;
    const row = list.filter((p) => p.rank === r);
    const beside =
      r > 0 ? row.flatMap((p) => p.outside.map((label) => ({ label, of: p.name }))) : [];
    const slots = row.length + beside.length;
    if (
      slots > 3 ||
      beside.length > 1 ||
      (beside.length > 0 && row.length > 1) ||
      row.some((p) => r === 0 && p.outside.length > 1)
    )
      throw new Error('the library map has no layout for this many parts in one row');
    const x = (i: number): number =>
      slots <= 2 ? (i === 0 ? WIDTH / 4 : (WIDTH * 3) / 4) : ((i + 0.5) * WIDTH) / slots;
    row.forEach((p, i) => at.set(p.name, { x: x(i), y }));
    beside.forEach(({ label, of }, i) => {
      const from = at.get(of) as { x: number; y: number };
      const cx = x(row.length + i);
      const mid = y + BOX.h / 2;
      texts.push({ x: cx, y });
      lines.push(
        `<line class="dash" x1="${round(from.x + BOX.w / 2)}" y1="${mid}" x2="${round(cx - 40)}" y2="${mid}"/>`,
      );
      labels.push(
        `<text class="outside" x="${round(cx)}" y="${mid + 4}" text-anchor="middle">${label}</text>`,
      );
    });
    if (r === 0)
      for (const p of row)
        for (const label of p.outside) {
          const { x: cx } = at.get(p.name) as { x: number };
          lines.push(
            `<line class="dash" x1="${round(cx)}" y1="${y + BOX.h}" x2="${round(cx)}" y2="${y + BOX.h + 22}"/>`,
          );
          labels.push(
            `<text class="outside" x="${round(cx)}" y="${y + BOX.h + 38}" text-anchor="middle">${label}</text>`,
          );
        }
  }
  for (const p of list)
    for (const u of p.direct) {
      const a = at.get(p.name) as { x: number; y: number };
      const b = at.get(u) as { x: number; y: number };
      const x1 = a.x;
      const y1 = a.y + BOX.h;
      const x2 = b.x + Math.sign(a.x - b.x) * 24;
      const y2 = b.y - 2;
      const between = [
        ...[...at]
          .filter(([name]) => name !== p.name && name !== u)
          .map(([name, box]) => ({ name, ...box })),
        ...texts.map((t) => ({ name: 'a label', ...t })),
      ];
      for (const box of between) {
        if (box.y <= a.y || box.y >= b.y) continue;
        const cross = x1 + ((x2 - x1) * (box.y + BOX.h / 2 - y1)) / (y2 - y1);
        if (Math.abs(cross - box.x) < BOX.w / 2 + 6)
          throw new Error(`the arrow from ${p.name} to ${u} would cross ${box.name}`);
      }
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const barb = (d: number): string =>
        `${round(x2 - 7 * Math.cos(angle + d))} ${round(y2 - 7 * Math.sin(angle + d))}`;
      lines.push(
        `<path class="line" d="M${round(x1)} ${y1}L${round(x2)} ${y2}M${barb(0.45)}L${round(x2)} ${y2}L${barb(-0.45)}"/>`,
      );
    }
  const boxes = list.map((p) => {
    const { x, y } = at.get(p.name) as { x: number; y: number };
    return `<rect class="box" x="${round(x - BOX.w / 2)}" y="${y}" width="${BOX.w}" height="${BOX.h}"/><text class="strong" x="${round(x)}" y="${y + 20}" text-anchor="middle">${escape(p.name)}</text>`;
  });
  const height =
    12 + top * ROW + BOX.h + (list.some((p) => p.rank === 0 && p.outside.length) ? 50 : 12);
  return `<svg class="diagram" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-labelledby="map-title"><title id="map-title">The platform's libraries and which builds on which</title>${lines.join('')}${boxes.join('')}${labels.join('')}</svg>`;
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
