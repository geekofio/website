import { marked, type Tokens } from 'marked';
import { homeOf, policyHomes } from './filing.ts';
import { escape, renderInline } from './markdown.ts';
import {
  CHARTER,
  PLATFORM,
  count,
  folded,
  mark,
  outcomeGroups,
  policyRows,
  sectionSource,
  unwritten,
  type Sources,
} from './parts.ts';
import { callPath, callSvg, running } from './platform.ts';
import {
  flagged,
  parseCases,
  parseGroups,
  parsePolicies,
  type Case,
  type Outcome,
  type Policy,
} from './policies.ts';
import {
  SAFEGUARD_IDS,
  testLine,
  type Check,
  type Floor,
  type Safeguard,
  type SafeguardId,
  type State,
  type Status,
} from './status.ts';

// The words that open each safeguard's bullet in charter section 2.11.
const LEADS: Record<SafeguardId, string> = {
  'lease-and-stop': 'A lease and a stop',
  'forbidden-actions': 'Forbidden actions',
  'human-decisions': 'Human decisions',
  record: 'A record',
  limits: 'Limits',
  'one-step': 'One step',
};

const STATE: Record<State, { said: string; kind: Outcome | 'none' }> = {
  enforced: { said: 'Enforced and tested', kind: 'allowed' },
  partly: { said: 'Partly', kind: 'waits' },
  'not-yet': { said: 'Not yet', kind: 'none' },
};

const CHECK: Record<Check, { said: string; kind: Outcome | 'none' }> = {
  software: { said: 'Checked by software', kind: 'allowed' },
  human: { said: 'Left to a person', kind: 'waits' },
  neither: { said: 'Not checked yet', kind: 'none' },
};

function lists(charter: string, number: string, ordered: boolean): Tokens.List[] {
  const section = sectionSource(charter, number) ?? '';
  return marked
    .lexer(section)
    .filter((t): t is Tokens.List => t.type === 'list' && t.ordered === ordered);
}

const spaced = (text: string): string => text.replace(/\s+/g, ' ').trim();

function bullets(charter: string): [lead: string, words: string][] {
  return (lists(charter, '2.11', false)[0]?.items ?? []).map(({ text }) => {
    const [, lead = '', rest = ''] = /^([^.]+)\.\s+([\s\S]+)$/.exec(text) ?? [];
    return [lead, spaced(rest)];
  });
}

export interface Quoted {
  sentence: string;
  // Whether the platform was measured against these words.
  measured: boolean;
}

// Nothing unless the shown charter lists exactly the six safeguards, in order.
export function safeguardSentences(
  shown: string,
  measuredAgainst: string,
): Record<SafeguardId, Quoted> | undefined {
  const listed = bullets(shown);
  const expected = SAFEGUARD_IDS.map((id) => LEADS[id]);
  if (listed.map(([lead]) => lead).join('; ') !== expected.join('; ')) return undefined;
  const then = new Map(bullets(measuredAgainst));
  return Object.fromEntries(
    SAFEGUARD_IDS.map((id, i) => {
      const [lead = '', words = ''] = listed[i] ?? [];
      return [id, { sentence: renderInline(words), measured: then.get(lead) === words }];
    }),
  ) as Record<SafeguardId, Quoted>;
}

// The floors by their numbers in the charter, or nothing when two share one.
function charterFloors(charter: string): Map<number, string> | undefined {
  const found = lists(charter, '1.2', true).flatMap((list) =>
    list.items.map(({ text }, i) => [Number(list.start) + i, spaced(text)] as const),
  );
  const floors = new Map(found);
  return floors.size === found.length ? floors : undefined;
}

// A sentence from the platform, with anything it marks as code set as code.
function plain(text: string): string {
  return escape(text).replace(/`([^`]+)`/g, '<code>$1</code>');
}

function badge(state: { said: string; kind: Outcome | 'none' }): string {
  return `<span class="status">${mark(state.kind)} ${state.said}</span>`;
}

function testHref(sources: Sources, ref: string): string {
  const line = testLine(ref, sources.platformFile);
  return `${PLATFORM}/blob/v${sources.platformVersion}/${ref.split('::')[0]}#L${line}`;
}

function sentenceList(items: string[], none: string): string {
  if (!items.length) return `<p>${none}</p>`;
  return `<ul>${items.map((item) => `<li>${plain(item)}</li>`).join('')}</ul>`;
}

function rules(
  sources: Sources,
  policies: Policy[],
  cases: Case[],
  isFlagged: (c: Case) => boolean,
): string {
  if (!policies.length && !cases.length)
    return '<p class="soft">No policy is filed under this safeguard.</p>';
  const held = new Set(policies.map((p) => `${p.id} ${p.source}`)).size;
  return `<details class="rules"><summary><span class="what">Policies and their cases <span class="soft">${count(held, 'policy', 'policies')}, ${count(cases.length, 'case', 'cases')}</span></span></summary>
        ${outcomeGroups(cases, isFlagged)}
        ${held ? policyRows(sources, policies) : ''}
      </details>`;
}

// What maps to no safeguard is still shown.
export function otherPolicies(
  sources: Sources,
  policies: Policy[],
  cases: Case[],
  isFlagged: (c: Case) => boolean,
  said: string,
): string {
  if (!policies.length && !cases.length) return '';
  return `<section class="clause" id="other-policies">
      <div class="text">
        <h2>Other policies</h2>
        <p>${said}</p>
      </div>
      <aside>
        ${rules(sources, policies, cases, isFlagged)}
      </aside>
    </section>`;
}

const UNMEASURED = 'The platform has not been measured against this wording yet.';

// What the platform's status says of a safeguard: how far it is held, and by which tests.
function findings(sources: Sources, safeguard: Safeguard): string {
  const { id } = safeguard;
  const shown = safeguard.cases.length
    ? folded(
        safeguard.cases.map((c, i) => {
          const said = `${id}-case-${i}`;
          return `<span id="${said}">${plain(c.says)}</span> <a id="${said}-test" href="${testHref(sources, c.test)}" aria-labelledby="${said}-test ${said}">the test</a>`;
        }),
        'shown',
      )
    : '<p>No test shows this yet.</p>';
  return `<h3>What the software does</h3>
        ${sentenceList(safeguard.does, 'Nothing yet.')}
        <h3>Shown by</h3>
        ${shown}
        <div class="missing">
          <h3>Not yet</h3>
          ${sentenceList(safeguard.missing, 'Nothing is listed as missing.')}
        </div>`;
}

function section(sources: Sources, safeguard: Safeguard, quoted: Quoted, filed: string): string {
  const { id } = safeguard;
  const state = quoted.measured ? `\n        <p>${badge(STATE[safeguard.status])}</p>` : '';
  return `<section class="clause safeguard" id="${id}">
      <div class="text">
        <h2>${LEADS[id]}</h2>${state}
        <blockquote><p>${quoted.sentence}</p></blockquote>
        <p class="read"><a href="/charter#2.11">Read section 2.11 in the charter</a></p>
        ${quoted.measured ? findings(sources, safeguard) : `<p class="notice">${UNMEASURED}</p>`}
      </div>
      <aside>
        ${quoted.measured ? '' : measuredAgainst(sources)}${filed}
      </aside>
    </section>`;
}

// Said where the page shows what was written against an older charter than the one it quotes.
function measuredAgainst({ charterVersion, shownCharterVersion }: Sources): string {
  return charterVersion === shownCharterVersion
    ? ''
    : `<p class="soft">Measured against charter ${charterVersion}.</p>`;
}

function tally({ cases, missing }: Safeguard): string {
  const tests = new Set(cases.map((c) => c.test)).size;
  const shown = tests ? count(tests, 'test', 'tests') : 'no tests yet';
  const left = missing.length
    ? `${count(missing.length, 'thing', 'things')} missing`
    : 'nothing missing';
  return `${shown} · ${left}`;
}

function summary(safeguards: Safeguard[], quoted: Record<SafeguardId, Quoted>): string {
  const rows = safeguards
    .map((s) => {
      const said = quoted[s.id].measured
        ? `${badge(STATE[s.status])} <span class="tally">${tally(s)}</span> <span class="line">${plain(s.summary)}</span>`
        : `${badge({ said: 'Not measured', kind: 'none' })} <span class="line">${UNMEASURED}</span>`;
      return `<li><a href="#${s.id}"><span class="name">${LEADS[s.id]}</span> ${said}</a></li>`;
    })
    .join('');
  return `<h2 id="safeguards">The six safeguards</h2>
      <ul class="safeguards">${rows}</ul>`;
}

function example(sources: Sources, { title, steps }: Status['example']): string {
  const path = callPath(sources.crates);
  const items = steps
    .map((step, i) => {
      const proof = step.test
        ? ` <a href="${testHref(sources, step.test)}" aria-label="the test for step ${i + 1}">the test</a>`
        : '';
      return `<li>${plain(step.says)}<span class="links"><a href="#${step.safeguard}">${LEADS[step.safeguard]}</a>${proof}</span></li>`;
    })
    .join('');
  const diagram = path
    ? `<aside><figure>${callSvg(path)}<figcaption>How the gateway handles a request. The steward is the person who answers for the organization.</figcaption></figure></aside>`
    : '';
  return `<section class="clause" id="example">
      <div class="text">
        <h2>One request, step by step</h2>
        <p class="case">${plain(title)}</p>
        <ol class="steps">${items}</ol>
      </div>
      ${diagram}
    </section>`;
}

// Each floor the charter lists, with what the platform says about the floor of that number.
function floorList(floors: Floor[], charter: string, measuredAgainst: string): string {
  const texts = [...(charterFloors(charter) ?? [])];
  const known = new Map(floors.map((f) => [f.number, f]));
  const then = charterFloors(measuredAgainst);
  if (!texts.some(([number]) => known.has(number)))
    return `<section class="clause" id="floors">
      <div class="text">
        <h2>The floors</h2>
        <p class="notice">This page cannot match the charter's floors to what the platform says about them, so it leaves them out. <a href="/charter">Read them in the charter</a>.</p>
      </div>
    </section>`;
  // A note is evidence only for the words it was written against, in a list of the same length.
  const same = texts.length === floors.length && then?.size === texts.length;
  const items = texts
    .map(([number, text]) => {
      const floor = same && then?.get(number) === text ? known.get(number) : undefined;
      const state = floor ? ` ${badge(CHECK[floor.status])}` : '';
      const note = floor
        ? plain(floor.note)
        : same
          ? "This floor's text has changed since the platform was last measured against it."
          : 'The list of floors has changed since the platform was last measured against it.';
      return `<li id="floor-${number}"><span class="number">Floor ${number}</span>${state}<p>${renderInline(text)}</p><p class="soft">${note}</p></li>`;
    })
    .join('');
  return `<section class="clause" id="floors">
      <div class="text">
        <h2>${texts.length === 10 ? 'The ten floors' : 'The floors'}</h2>
        <p>A floor is a rule that no other aim may override. Each is quoted from <a href="/charter#1.2">section 1.2 of the charter</a>.</p>
        <ul class="floors">${items}</ul>
      </div>
    </section>`;
}

function gapList(sources: Sources, gaps: string[]): string {
  return `<section class="clause" id="gaps">
      <div class="text">
        <h2>Where the policies and the charter differ</h2>
        ${measuredAgainst(sources)}
        <p>A policy is a rule written so that software can check it.</p>
        ${sentenceList(gaps, 'No difference is listed.')}
      </div>
    </section>`;
}

export function renderSafeguards(
  sources: Sources,
  status: Status,
  quoted: Record<SafeguardId, Quoted>,
): string {
  const groups = parseGroups(sources.policies.schema);
  const isFlagged = (c: Case): boolean => flagged(c.action, groups);
  const policies = [
    ...parsePolicies(sources.policies.permitted, 'permitted'),
    ...parsePolicies(sources.policies.autonomous, 'autonomous'),
  ].map((p) => ({ policy: p, homes: policyHomes(p, groups) }));
  const cases = parseCases(sources.policies.cases).map((c) => ({
    held: c,
    home: homeOf(c.action, groups, c.outcome === 'waits'),
  }));
  const under = (home: string): [Policy[], Case[]] => [
    policies.filter((p) => p.homes.some((h) => h === home)).map((p) => p.policy),
    cases.filter((c) => c.home === home).map((c) => c.held),
  ];
  const sections = status.safeguards.map((s) =>
    section(sources, s, quoted[s.id], rules(sources, ...under(s.id), isFlagged)),
  );

  const idle = running(sources.crates, 'No part of the platform runs as a program yet.');
  const shown = `<a href="${CHARTER}/tree/v${sources.shownCharterVersion}">charter ${sources.shownCharterVersion}</a>`;
  const platform = `<a href="${PLATFORM}/tree/v${sources.platformVersion}">platform ${sources.platformVersion}</a>`;
  const enforced =
    sources.charterVersion === sources.shownCharterVersion
      ? ''
      : ` The policies come from <a href="${CHARTER}/tree/v${sources.charterVersion}">charter ${sources.charterVersion}</a>, which this platform is built and measured against.`;

  return `<div class="intro">
      <h1>How the rules are enforced</h1>
      <p>Agents, the software that finds and shares out work, are meant to act only through a gateway, a program that checks each request. Here are the charter's six safeguards and what is known about whether software holds each one.</p>
      <p class="soft">Built from ${shown} and ${platform}.${idle && ` ${idle}`}</p>
    </div>
    ${summary(status.safeguards, quoted)}
    ${example(sources, status.example)}
    ${sections.join('\n')}
    ${otherPolicies(sources, ...under('other'), isFlagged, 'These are not yet filed under a safeguard.')}
    ${floorList(status.floors, sources.shownCharter, sources.charter)}
    ${gapList(sources, status.gaps)}
    ${unwritten(
      sources,
      policies.map((p) => p.policy),
    )}
    <p class="soft stamp">This page is built from ${shown} and ${platform}.${enforced} The policies are licensed under the <a href="${CHARTER}/blob/v${sources.charterVersion}/policies/LICENSE">GNU Affero General Public License v3.0</a>.</p>`;
}
