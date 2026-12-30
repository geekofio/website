import { withoutComments } from './markdown.ts';
import {
  CHARTER,
  PLATFORM,
  charterHref,
  count,
  outcomeGroups,
  policyRows,
  sectionSource,
  sectionText,
  unwritten,
  type Sources,
} from './parts.ts';
import { callPath, callSvg, running, type Crate } from './platform.ts';
import {
  flagged,
  parseCases,
  parseGroups,
  parsePolicies,
  sectionOf,
  type Case,
  type Policy,
} from './policies.ts';
import { otherPolicies, renderSafeguards, safeguardSentences } from './safeguards.ts';
import { parseStatus, testLine, type Status } from './status.ts';

export type { Sources };

const UNPUBLISHED =
  'This version of the platform does not yet publish what it enforces, so this page shows only the policies written from the charter.';
const UNLISTED =
  'The released charter does not list the safeguards as this page is organized, so this page shows only the policies written from the charter.';
const UNMEASURED =
  'This version of the platform is built against a charter with no list of safeguards, so this page shows only the policies written from it.';

function clause(
  sources: Sources,
  number: string,
  cases: Case[],
  policies: Policy[],
  isFlagged: (c: Case) => boolean,
): string {
  const { title, html } = sectionText(sources.charter, number);
  const href = charterHref(sources, number);
  return `<section class="clause" id="section-${number}">
      <div class="text">
        <h2><a class="num" href="${href}">${number}</a> ${title}</h2>
        ${html}
        <p class="read"><a href="${href}">Read section ${number} in the charter</a></p>
      </div>
      <aside>
        ${outcomeGroups(cases, isFlagged)}
        ${policyRows(sources, policies)}
      </aside>
    </section>`;
}

function libraries(crates: Crate[], version: string): string {
  const found = crates.filter((c) => c.lib !== undefined).length;
  if (found === 0) throw new Error('the platform has no libraries');
  const held = count(found, 'library', 'libraries');
  const idle = running(crates, 'None of them is a program that runs yet.');
  return `<p>Version ${version} of the platform is ${held}.${idle && ` ${idle}`}</p>`;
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

function renderPolicies(sources: Sources, notice: string): string {
  const cases = parseCases(sources.policies.cases);
  const groups = parseGroups(sources.policies.schema);
  const policies = [
    ...parsePolicies(sources.policies.permitted, 'permitted'),
    ...parsePolicies(sources.policies.autonomous, 'autonomous'),
  ];
  const home = (c: Case): string | undefined => sectionOf(c.action, policies, groups);
  const isFlagged = (c: Case): boolean => flagged(c.action, groups);
  const numbers = [
    ...new Set([
      ...policies.map((p) => p.sections[0] ?? ''),
      ...cases.map(home).filter((n) => n !== undefined),
    ]),
  ].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const clauses = numbers.map((n) =>
    clause(
      sources,
      n,
      cases.filter((c) => home(c) === n),
      policies.filter((p) => p.sections[0] === n),
      isFlagged,
    ),
  );
  const unfiled = cases.filter((c) => home(c) === undefined);
  if (unfiled.length)
    clauses.push(
      otherPolicies(sources, [], unfiled, isFlagged, 'No policy names the actions of these cases.'),
    );
  const written =
    numbers.length === 1
      ? '1 section of the charter is written as policies, so that software can check each thing an agent asks to do. It is shown here with the cases that test it.'
      : `${numbers.length} sections of the charter are written as policies, so that software can check each thing an agent asks to do. Each is shown here with the cases that test it.`;
  return `<div class="intro">
      <h1>How the rules are enforced</h1>
      <p class="notice">${notice}</p>
      <p>${written} The policies come in two sets: what may happen at all, and what may happen without a person.</p>
      ${libraries(sources.crates, sources.platformVersion)}
    </div>
    ${clauses.join('\n')}
    ${decision(sources.crates, sources.platformVersion)}
    ${unwritten(sources, policies)}
    <p class="soft stamp">This page is built from <a href="${CHARTER}/tree/v${sources.charterVersion}">charter ${sources.charterVersion}</a> and <a href="${PLATFORM}/tree/v${sources.platformVersion}">platform ${sources.platformVersion}</a>. The policies are licensed under the <a href="${CHARTER}/blob/v${sources.charterVersion}/policies/LICENSE">GNU Affero General Public License v3.0</a>.</p>`;
}

// A status file is checked whole even while the charter shown cannot yet organize the page.
function published(sources: Sources): Status | undefined {
  if (sources.status === undefined) return undefined;
  const status = parseStatus(sources.status);
  const named = [...status.safeguards.flatMap((s) => s.cases), ...status.example.steps];
  for (const { test } of named) if (test !== null) testLine(test, sources.platformFile);
  return status;
}

export function renderReference(given: Sources): string {
  const sources = {
    ...given,
    charter: withoutComments(given.charter),
    shownCharter: withoutComments(given.shownCharter),
  };
  const status = published(sources);
  if (!status) return renderPolicies(sources, UNPUBLISHED);
  const quoted = safeguardSentences(sources.shownCharter, sources.charter);
  if (!quoted) return renderPolicies(sources, UNLISTED);
  if (sectionSource(sources.charter, '2.11') === undefined)
    return renderPolicies(sources, UNMEASURED);
  return renderSafeguards(sources, status, quoted);
}
