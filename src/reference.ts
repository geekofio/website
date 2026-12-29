import { escape, renderBody, withoutComments } from './markdown.ts';
import { callPath, callSvg, type Crate } from './platform.ts';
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
  waits: 'Waits for a person',
  refused: 'Refused and flagged',
};
const SHOWN = 5;
const WHOLE = 7;
const SET: Record<Policy['set'], string> = {
  permitted: 'may happen at all',
  autonomous: 'may happen without a person',
};

function mark(outcome: Outcome): string {
  const ring = '<circle class="ring" cx="6" cy="6" r="4.5"/>';
  const shape = {
    allowed: '<circle class="fill" cx="6" cy="6" r="4.5"/>',
    waits: `${ring}<circle class="fill" cx="6" cy="6" r="1.7"/>`,
    refused: `${ring}<path class="ring" d="M2.8 9.2 9.2 2.8"/>`,
  }[outcome];
  return `<svg class="mark" viewBox="0 0 12 12" aria-hidden="true">${shape}</svg>`;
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

function policyRows(sources: Sources, policies: Policy[]): string {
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

function caseList(cases: Case[]): string {
  return `<ul class="cases">${cases.map((c) => `<li>${escape(words(c.name))}</li>`).join('')}</ul>`;
}

function group(outcome: Outcome, cases: Case[]): string {
  const rest = cases.length > WHOLE ? cases.slice(SHOWN) : [];
  const more = rest.length
    ? `<details class="more"><summary><span class="what">${rest.length} more</span></summary>${caseList(rest)}</details>`
    : '';
  const listed = cases.length
    ? `${caseList(cases.slice(0, cases.length - rest.length))}${more}`
    : '<p class="soft">None.</p>';
  return `<div class="outcome" data-outcome="${outcome}">
          <h3>${mark(outcome)} ${HANDLING[outcome]} <span class="total">${cases.length}</span></h3>
          ${listed}
        </div>`;
}

function clause(sources: Sources, number: string, cases: Case[], policies: Policy[]): string {
  const { title, html } = sectionText(sources.charter, number);
  const href = charterHref(sources, number);
  const groups = OUTCOMES.map((o) =>
    group(
      o,
      cases.filter((c) => c.outcome === o),
    ),
  ).join('');
  return `<section class="clause" id="section-${number}">
      <div class="text">
        <h2><a class="num" href="${href}">${number}</a> ${title}</h2>
        ${html}
        <p class="read"><a href="${href}">Read section ${number} in the charter</a></p>
      </div>
      <aside>
        ${groups}
        ${policyRows(sources, policies)}
      </aside>
    </section>`;
}

function status(crates: Crate[], version: string): string {
  if (crates.length === 0) throw new Error('the platform has no libraries');
  const libraries = count(crates.length, 'library', 'libraries');
  const idle = crates.some((c) => c.program) ? '' : ' None of them is a program that runs yet.';
  return `<p>Version ${version} of the platform is ${libraries}.${idle}</p>`;
}

function decision(crates: Crate[], version: string): string {
  const path = callPath(crates);
  if (!path) return '';
  return `<section class="clause" id="decision">
      <div class="text">
        <h2>How a decision is made</h2>
        <figure>${callSvg(path)}</figure>
        <p>The code behind these steps is in <a href="${PLATFORM}/tree/v${version}">version ${version} of the platform</a>.</p>
      </div>
    </section>`;
}

function unchecked(charter: string, cited: number): string {
  const rest = (charter.match(/^### \d+\.\d+ /gm)?.length ?? 0) - cited;
  if (rest === 0) return '';
  const said =
    rest === 1
      ? 'The other numbered section of the charter is text. Nothing checks it yet.'
      : `The other ${rest} numbered sections of the charter are text. Nothing checks them yet.`;
  return `<p class="unchecked">${said}</p>`;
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
  const clauses = numbers.map((n) =>
    clause(
      sources,
      n,
      cases.filter((c) => home(c) === n),
      policies.filter((p) => p.sections[0] === n),
    ),
  );
  const written =
    numbers.length === 1
      ? '1 section of the charter is written as policies, so that software can check each thing an agent asks to do. It is shown here with the cases that test it.'
      : `${numbers.length} sections of the charter are written as policies, so that software can check each thing an agent asks to do. Each is shown here with the cases that test it.`;
  return `<div class="intro">
      <h1>How the rules are enforced</h1>
      <p>${written} The policies come in two sets: what may happen at all, and what may happen without a person.</p>
      ${status(sources.crates, sources.platformVersion)}
    </div>
    ${clauses.join('\n')}
    ${decision(sources.crates, sources.platformVersion)}
    ${unchecked(sources.charter, new Set([...numbers, ...policies.flatMap((p) => p.sections)]).size)}
    <p class="soft stamp">This page is built from <a href="${CHARTER}/tree/v${sources.charterVersion}">charter ${sources.charterVersion}</a> and <a href="${PLATFORM}/tree/v${sources.platformVersion}">platform ${sources.platformVersion}</a>. The policies are licensed under the <a href="${CHARTER}/blob/v${sources.charterVersion}/policies/LICENSE">GNU Affero General Public License v3.0</a>.</p>`;
}
