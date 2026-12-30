import { escape, renderBody } from './markdown.ts';
import type { Crate } from './platform.ts';
import { OUTCOMES, type Case, type Outcome, type Policy, type PolicyFiles } from './policies.ts';
import { newest } from './releases.ts';

export interface Sources {
  charter: string;
  shownCharter: string;
  charterVersion: string;
  shownCharterVersion: string;
  platformVersion: string;
  // Whether sources.json holds the platform at a release rather than the latest.
  platformHeld?: boolean;
  policies: PolicyFiles;
  crates: Crate[];
  // The platform's conformance/status.json, which not every release has.
  status?: string | undefined;
  platformFile(path: string): string | undefined;
}

export const CHARTER = 'https://github.com/geekofio/charter';
export const PLATFORM = 'https://github.com/geekofio/platform';

const HANDLING: Record<Outcome, string> = {
  allowed: 'Allowed and logged',
  waits: 'Waits for a person',
  refused: 'Refused',
};
const SHOWN = 5;
const WHOLE = 7;
const SET: Record<Policy['set'], string> = {
  permitted: 'may happen at all',
  autonomous: 'may happen without a person',
};

export function mark(kind: Outcome | 'none'): string {
  const ring = '<circle class="ring" cx="6" cy="6" r="4.5"/>';
  const shape = {
    allowed: '<circle class="fill" cx="6" cy="6" r="4.5"/>',
    waits: `${ring}<circle class="fill" cx="6" cy="6" r="1.7"/>`,
    refused: `${ring}<path class="ring" d="M2.8 9.2 9.2 2.8"/>`,
    none: ring,
  }[kind];
  return `<svg class="mark" viewBox="0 0 12 12" aria-hidden="true">${shape}</svg>`;
}

export function words(name: string): string {
  const spaced = name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function labelled(html: string): string {
  return html.replace(/<table>[\s\S]*?<\/table>/g, (table) => {
    const heads = [...table.matchAll(/<th(?:\s[^>]*)?>([\s\S]*?)<\/th>/g)].map(([, h = '']) =>
      h.replace(/<[^>]*>/g, '').replaceAll('"', '&quot;'),
    );
    return table.replace(/<tr>[\s\S]*?<\/tr>/g, (row) => {
      let i = 0;
      return row.replace(/<td/g, () => `<td data-label="${heads[i++] ?? ''}"`);
    });
  });
}

export function sectionSource(charter: string, number: string): string | undefined {
  const start = new RegExp(`^### ${number.replace('.', '\\.')} .+$`, 'm').exec(charter);
  if (!start) return undefined;
  const rest = charter.slice(start.index + start[0].length);
  const end = /^#{1,3} /m.exec(rest);
  return start[0] + rest.slice(0, end ? end.index : undefined).trimEnd();
}

// The site's own charter page may show a newer charter than the platform is built against.
export function charterHref(sources: Sources, number: string): string {
  const here = sectionSource(sources.charter, number);
  if (here !== undefined && here === sectionSource(sources.shownCharter, number))
    return `/charter#${number}`;
  // GitHub names a heading's anchor by its words, lowercased, without punctuation.
  const heading = here
    ?.split('\n')[0]
    ?.replace(/^### |[\s#]+$/g, '')
    .toLowerCase();
  const anchor = heading?.replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-');
  return `${CHARTER}/blob/v${sources.charterVersion}/CHARTER.md${anchor ? `#${anchor}` : ''}`;
}

export function builtFrom(sources: Sources): string {
  const platform = `<a href="${PLATFORM}/tree/v${sources.platformVersion}">platform ${sources.platformVersion}</a>`;
  return `${platform}, which follows <a href="${CHARTER}/tree/v${sources.charterVersion}">charter ${sources.charterVersion}</a>`;
}

// Said only when the charter page shows a later release than the platform follows.
export function revised(sources: Sources): string {
  const { charterVersion: followed, shownCharterVersion: latest } = sources;
  const tags = [followed, latest].map((v) => ({ tag: `v${v}`, commit: '' }));
  if (followed === latest || newest(tags).tag !== `v${latest}`) return '';
  // A held platform may be older than one that has adopted the newer text.
  const state = sources.platformHeld
    ? 'This version of the software follows the earlier text.'
    : 'The software has not adopted the newer text yet, and this page will change when it does.';
  return `<p class="soft revised">The charter has been <a href="/charter">revised since</a>. ${state}</p>`;
}

export function sectionText(charter: string, number: string): { title: string; html: string } {
  const start = new RegExp(`^### ${number.replace('.', '\\.')} (.+)$`, 'm').exec(charter);
  if (!start) throw new Error(`a policy cites charter section ${number}, which does not exist`);
  const rest = charter.slice(start.index + start[0].length);
  const end = /^#{1,3} /m.exec(rest);
  return {
    title: escape(start[1] ?? ''),
    html: labelled(renderBody(rest.slice(0, end ? end.index : undefined).trim())),
  };
}

export function policyRows(sources: Sources, policies: Policy[]): string {
  const rows: (Policy & { tag: string })[] = [];
  for (const p of policies) {
    for (const n of p.sections)
      if (sectionSource(sources.charter, n) === undefined)
        throw new Error(`policy ${p.id} cites charter section ${n}, which does not exist`);
    const twin = rows.find((r) => r.id === p.id && r.source === p.source);
    if (twin) twin.tag = 'both sets';
    else rows.push({ ...p, tag: SET[p.set] });
  }
  const html = rows
    .map((p) => {
      const note = escape(p.note).replace(
        /\d+\.\d+/g,
        (n) => `<a href="${charterHref(sources, n)}">${n}</a>`,
      );
      return `<details class="policy"><summary><span class="what"><code>${escape(p.id)}</code> <span class="soft">${note} · ${p.tag}</span></span></summary><pre>${escape(p.source)}</pre></details>`;
    })
    .join('');
  const label = count(rows.length, 'policy, with its text', 'policies, with their text');
  return `<details class="policies"><summary><span class="what">${label}</span></summary>${html}</details>`;
}

// A long list shows its first few items and folds the rest.
export function folded(items: string[], name: string): string {
  const list = (part: string[]): string =>
    `<ul class="${name}">${part.map((item) => `<li>${item}</li>`).join('')}</ul>`;
  const rest = items.length > WHOLE ? items.slice(SHOWN) : [];
  const more = rest.length
    ? `<details class="more"><summary><span class="what">${rest.length} more</span></summary>${list(rest)}</details>`
    : '';
  return `${list(items.slice(0, items.length - rest.length))}${more}`;
}

function group(outcome: Outcome, heading: string, cases: Case[]): string {
  const listed = cases.length
    ? folded(
        cases.map((c) => escape(words(c.name))),
        'cases',
      )
    : '<p class="soft">None.</p>';
  return `<div class="outcome" data-outcome="${outcome}">
          <h3>${mark(outcome)} ${heading} <span class="total">${cases.length}</span></h3>
          ${listed}
        </div>`;
}

// Only a forbidden action is flagged when it is refused, so the two kinds are headed apart.
export function outcomeGroups(cases: Case[], flagged: (c: Case) => boolean): string {
  return OUTCOMES.map((o) => {
    const held = cases.filter((c) => c.outcome === o);
    const marked = o === 'refused' ? held.filter(flagged) : [];
    if (!marked.length) return group(o, HANDLING[o], held);
    const rest = held.filter((c) => !flagged(c));
    const first = group(o, 'Refused and flagged', marked);
    return rest.length ? first + group(o, HANDLING[o], rest) : first;
  }).join('');
}

function numberedSections(charter: string): string[] {
  return [...charter.matchAll(/^### (\d+\.\d+) /gm)].map(([, n = '']) => n);
}

export function unwritten(sources: Sources, policies: Policy[]): string {
  const cited = new Set(policies.flatMap((p) => p.sections));
  const rest = numberedSections(sources.charter).filter((n) => !cited.has(n)).length;
  if (rest === 0) return '';
  const charter = `charter ${sources.charterVersion}`;
  const said =
    rest === 1
      ? `1 numbered section of ${charter} has no policy written from it.`
      : `${rest} numbered sections of ${charter} have no policy written from them.`;
  return `<p class="unchecked">${said}</p>`;
}
