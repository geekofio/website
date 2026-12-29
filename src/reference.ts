import { escape, renderBody, withoutComments } from './markdown.ts';
import { callPath, callSvg, mapSvg, parts, type Crate } from './platform.ts';
import {
  OUTCOMES,
  parseCases,
  parseGroups,
  parsePolicies,
  sectionOf,
  type Case,
  type Outcome,
  type Policy,
  type PolicyFiles,
} from './policies.ts';

export interface Sources {
  charter: string;
  shownCharter: string;
  charterVersion: string;
  platformVersion: string;
  policies: PolicyFiles;
  crates: Crate[];
}

const CHARTER = 'https://github.com/geekofio/charter';
const PLATFORM = 'https://github.com/geekofio/platform';

const HANDLING: Record<Outcome, string> = {
  allowed: 'Allowed and logged',
  waits: 'Waits for a human decision',
  refused: 'Refused and flagged',
};
const SHORT: Record<Outcome, string> = {
  allowed: 'allowed',
  waits: 'wait for a person',
  refused: 'refused',
};
const SET: Record<Policy['set'], string> = {
  permitted: 'may happen at all',
  autonomous: 'may happen without a person',
};

function shape(outcome: Outcome, cx: number): string {
  const ring = `<circle class="ring" cx="${cx}" cy="6" r="4.5"/>`;
  if (outcome === 'allowed') return `<circle class="fill" cx="${cx}" cy="6" r="4.5"/>`;
  if (outcome === 'waits') return `${ring}<circle class="fill" cx="${cx}" cy="6" r="1.7"/>`;
  return `${ring}<path class="ring" d="M${cx - 3.2} 9.2 ${cx + 3.2} 2.8"/>`;
}

function mark(outcome: Outcome): string {
  return `<svg class="mark" viewBox="0 0 12 12" aria-hidden="true">${shape(outcome, 6)}</svg>`;
}

function tally(cases: Case[]): string {
  return OUTCOMES.map((o) => `${cases.filter((c) => c.outcome === o).length} ${SHORT[o]}`).join(
    ' · ',
  );
}

function strip(cases: Case[]): string {
  const sorted = OUTCOMES.flatMap((o) => cases.filter((c) => c.outcome === o));
  const shapes = sorted.map((c, i) => shape(c.outcome, i * 14 + 6)).join('');
  return `<svg class="strip" viewBox="0 0 ${sorted.length * 14} 12" role="img" aria-label="${tally(cases)}">${shapes}</svg>`;
}

function words(name: string): string {
  const spaced = name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function labelled(html: string): string {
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

function sectionSource(charter: string, number: string): string | undefined {
  const start = new RegExp(`^### ${number.replace('.', '\\.')} .+$`, 'm').exec(charter);
  if (!start) return undefined;
  const rest = charter.slice(start.index + start[0].length);
  const end = /^#{1,3} /m.exec(rest);
  return start[0] + rest.slice(0, end ? end.index : undefined).trimEnd();
}

// The site's own charter page may show a newer charter than the platform is built against.
function charterHref(sources: Sources, number: string): string {
  const here = sectionSource(sources.charter, number);
  return here !== undefined && here === sectionSource(sources.shownCharter, number)
    ? `/charter#${number}`
    : `${CHARTER}/blob/v${sources.charterVersion}/CHARTER.md`;
}

function sectionText(charter: string, number: string): { title: string; html: string } {
  const start = new RegExp(`^### ${number.replace('.', '\\.')} (.+)$`, 'm').exec(charter);
  if (!start) throw new Error(`a policy cites charter section ${number}, which does not exist`);
  const rest = charter.slice(start.index + start[0].length);
  const end = /^#{1,3} /m.exec(rest);
  return {
    title: escape(start[1] ?? ''),
    html: labelled(renderBody(rest.slice(0, end ? end.index : undefined).trim())),
  };
}

function policyRows(sources: Sources, policies: Policy[]): { html: string; total: number } {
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
  return { html, total: rows.length };
}

function clause(sources: Sources, number: string, cases: Case[], policies: Policy[]): string {
  const { title, html } = sectionText(sources.charter, number);
  const rows = policyRows(sources, policies);
  const sorted = OUTCOMES.flatMap((o) => cases.filter((c) => c.outcome === o));
  const list = sorted.map((c) => `<li>${mark(c.outcome)} ${escape(words(c.name))}</li>`).join('');
  const tested = cases.length
    ? `<h3>Tested by</h3>
        <p>${count(cases.length, 'case', 'cases')}</p>
        ${strip(cases)}
        <p class="soft small">${tally(cases)}</p>
        <details><summary><span class="what">The cases</span></summary><ul class="cases">${list}</ul></details>`
    : '';
  return `<section class="clause" id="section-${number}">
      <div class="text">
        <h2><a class="num" href="${charterHref(sources, number)}">${number}</a> ${title}</h2>
        ${html}
      </div>
      <aside>
        ${tested}
        <h3>Policies</h3>
        <div class="wide-only">${rows.html}</div>
        <details class="narrow-only"><summary><span class="what">${count(rows.total, 'policy', 'policies')}</span></summary>${rows.html}</details>
      </aside>
    </section>`;
}

function built(crates: Crate[], version: string): string {
  const list = parts(crates);
  const path = callPath(crates);
  const idle = crates.some((c) => c.program) ? '' : ' None of them is a program that runs yet.';
  const tree = `${PLATFORM}/tree/v${version}`;
  const entries = list
    .map(
      (p) =>
        `<dt><a href="${tree}/crates/${encodeURIComponent(p.name)}">${escape(p.name)}</a></dt><dd>${escape(p.summary)}</dd>`,
    )
    .join('');
  return `<section class="clause" id="built">
      <div class="text">
        <h2>How it is built</h2>
        <p>Version ${version} of the platform is ${count(list.length, 'library', 'libraries')}.${idle}</p>
        ${path ? `<figure>${callSvg(path)}</figure>` : ''}
        <p>An arrow points from a library to the one it builds on.</p>
        <figure>${mapSvg(list)}</figure>
      </div>
      <aside>
        <h3>The parts</h3>
        <dl class="parts">${entries}</dl>
      </aside>
    </section>`;
}

export function renderReference(given: Sources): string {
  const sources = {
    ...given,
    charter: withoutComments(given.charter),
    shownCharter: withoutComments(given.shownCharter),
  };
  const cases = parseCases(sources.policies.cases);
  const groups = parseGroups(sources.policies.schema);
  const policies = [
    ...parsePolicies(sources.policies.permitted, 'permitted'),
    ...parsePolicies(sources.policies.autonomous, 'autonomous'),
  ];
  const home = (c: Case): string => sectionOf(c.action, policies, groups);
  const numbers = [
    ...new Set([...policies.map((p) => p.sections[0] ?? ''), ...cases.map(home)]),
  ].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const legend = OUTCOMES.map((o) => `<li>${mark(o)} ${HANDLING[o]}</li>`).join('');
  const clauses = numbers.map((n) =>
    clause(
      sources,
      n,
      cases.filter((c) => home(c) === n),
      policies.filter((p) => p.sections[0] === n),
    ),
  );
  return `<div class="intro">
      <h1>The charter, and what holds it in place</h1>
      <p>Parts of the charter are written as policies, so that software can check each thing an agent asks to do. Each of those sections is shown here, from the charter that platform ${sources.platformVersion} is built against, beside its policies and the cases that test them.</p>
      <p>The policies come in two sets: what may happen at all, and what may happen without a person.</p>
      <ul class="legend">${legend}</ul>
    </div>
    ${clauses.join('\n')}
    ${built(sources.crates, sources.platformVersion)}
    <p class="soft stamp">This page is built from <a href="${CHARTER}/tree/v${sources.charterVersion}">charter ${sources.charterVersion}</a> and <a href="${PLATFORM}/tree/v${sources.platformVersion}">platform ${sources.platformVersion}</a>. The policies are licensed under the <a href="${CHARTER}/blob/v${sources.charterVersion}/policies/LICENSE">GNU Affero General Public License v3.0</a>.</p>`;
}
