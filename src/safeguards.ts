import { marked, type Tokens } from 'marked';
import { escape, renderInline } from './markdown.ts';
import {
  CHARTER,
  PLATFORM,
  count,
  folded,
  mark,
  numberedSections,
  outcomeGroups,
  policyRows,
  sectionSource,
  unchecked,
  type Sources,
} from './parts.ts';
import { callPath, callSvg } from './platform.ts';
import {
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

// `lead` is the words that open the safeguard's bullet in charter section 2.11.
const SAFEGUARDS: Record<SafeguardId, { lead: string; line: string }> = {
  'lease-and-stop': {
    lead: 'A lease and a stop',
    line: 'Agents work only while a person keeps renewing a lease, a permission that runs out. A person can also stop them at once.',
  },
  'forbidden-actions': {
    lead: 'Forbidden actions',
    line: 'Some things agents may never do. The attempt is refused and flagged.',
  },
  'human-decisions': {
    lead: 'Human decisions',
    line: 'Some things wait until a person has seen them and said yes.',
  },
  record: {
    lead: 'A record',
    line: 'Every action goes into a log that can be added to and not changed.',
  },
  limits: {
    lead: 'Limits',
    line: 'Agents spend within budgets, and cannot hand on more than they have.',
  },
  'one-step': {
    lead: 'One step',
    line: 'The gateway does the permitted thing itself, so asking and doing cannot differ.',
  },
};

// Which safeguard a policy or case falls under, by its action or that action's group.
const HOMES: Record<string, SafeguardId> = {
  Free: 'record',
  Approval: 'human-decisions',
  Forbidden: 'forbidden-actions',
  createSubordinate: 'limits',
  fundSubordinate: 'limits',
  retireSubordinate: 'limits',
};

const STATE: Record<State, { said: string; kind: Outcome | 'none' }> = {
  enforced: { said: 'Enforced and tested', kind: 'allowed' },
  partly: { said: 'Partly', kind: 'waits' },
  'not-yet': { said: 'Not yet', kind: 'none' },
};

const CHECK: Record<Check, { said: string; kind: Outcome | 'none' }> = {
  software: { said: 'Checked by software', kind: 'allowed' },
  human: { said: 'Reviewed by a person', kind: 'waits' },
  neither: { said: 'Not checked yet', kind: 'none' },
};

export function safeguardOf(action: string, groups: Map<string, string[]>): SafeguardId {
  const own = groups.get(action);
  if (!own) throw new Error(`action ${action} is not in the schema`);
  for (const name of [action, ...own]) {
    const home = Object.hasOwn(HOMES, name) ? HOMES[name] : undefined;
    if (home) return home;
  }
  throw new Error(`action ${action} falls under no safeguard`);
}

export function policyHomes(policy: Policy, groups: Map<string, string[]>): SafeguardId[] {
  const scope = policy.source.split(/\bwhen\b|\bunless\b/)[0] ?? '';
  const named = [...scope.matchAll(/Action::"(\w+)"/g)].map(([, name = '']) => name);
  if (!named.length) throw new Error(`policy ${policy.id} falls under no safeguard`);
  return [...new Set(named.map((name) => safeguardOf(name, groups)))];
}

function listItems(charter: string, number: string, ordered: boolean): Tokens.ListItem[] {
  const section = sectionSource(charter, number) ?? '';
  const found = marked
    .lexer(section)
    .find((t): t is Tokens.List => t.type === 'list' && t.ordered === ordered);
  return found?.items ?? [];
}

interface Bullet {
  lead: string;
  rest: string;
}

// Nothing when the charter has no list of safeguards to organize the page by.
export function safeguardBullets(charter: string): Bullet[] | undefined {
  const bullets = listItems(charter, '2.11', false).map(({ text }) => {
    const [, lead = '', rest = ''] = /^([^.]+)\.\s+([\s\S]+)$/.exec(text) ?? [];
    return { lead, rest };
  });
  const leads = SAFEGUARD_IDS.map((id) => SAFEGUARDS[id].lead);
  return bullets.some((b) => leads.includes(b.lead)) ? bullets : undefined;
}

function sentences(charter: string, bullets: Bullet[]): Record<SafeguardId, string> {
  const expected = SAFEGUARD_IDS.map((id) => SAFEGUARDS[id].lead);
  if (bullets.map((b) => b.lead).join('; ') !== expected.join('; '))
    throw new Error(
      `charter section 2.11 lists ${bullets.map((b) => b.lead || '?').join('; ')}, and the safeguards are ${expected.join('; ')}`,
    );
  return Object.fromEntries(
    SAFEGUARD_IDS.map((id, i) => [id, renderInline(bullets[i]?.rest ?? '')]),
  ) as Record<SafeguardId, string>;
}

function floorTexts(charter: string): string[] {
  const items = listItems(charter, '1.2', true);
  if (items.length !== 10)
    throw new Error(`charter section 1.2 lists ${items.length} floors, not 10`);
  return items.map(({ text }) => renderInline(text));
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

function rules(sources: Sources, policies: Policy[], cases: Case[]): string {
  if (!policies.length && !cases.length)
    return '<p class="soft">No policy bears on this safeguard.</p>';
  const rows = policyRows(sources, policies);
  const held = new Set(policies.map((p) => `${p.id} ${p.source}`)).size;
  return `<details class="rules"><summary><span class="what">Policies and their cases <span class="soft">${count(held, 'policy', 'policies')}, ${count(cases.length, 'case', 'cases')}</span></span></summary>
        ${outcomeGroups(cases)}
        ${held ? rows : ''}
      </details>`;
}

function section(
  sources: Sources,
  safeguard: Safeguard,
  sentence: string,
  policies: Policy[],
  cases: Case[],
): string {
  const { id } = safeguard;
  const shown = safeguard.cases.length
    ? folded(
        safeguard.cases.map((c) => `<a href="${testHref(sources, c.test)}">${plain(c.says)}</a>`),
        'shown',
      )
    : '<p>No test shows this yet.</p>';
  return `<section class="clause safeguard" id="${id}">
      <div class="text">
        <h2>${SAFEGUARDS[id].lead}</h2>
        <p>${badge(STATE[safeguard.status])}</p>
        <blockquote><p>${sentence}</p></blockquote>
        <p class="read"><a href="/charter#2.11">Read section 2.11 in the charter</a></p>
        <h3>What the software does</h3>
        ${sentenceList(safeguard.does, 'Nothing yet.')}
        <h3>Shown by</h3>
        ${shown}
        <div class="missing">
          <h3>Not yet</h3>
          ${sentenceList(safeguard.missing, 'Nothing is listed as missing.')}
        </div>
      </div>
      <aside>
        ${rules(sources, policies, cases)}
      </aside>
    </section>`;
}

function summary(safeguards: Safeguard[]): string {
  const rows = safeguards
    .map(
      ({ id, status }) =>
        `<li><a href="#${id}"><span class="name">${SAFEGUARDS[id].lead}</span> ${badge(STATE[status])} <span class="line">${SAFEGUARDS[id].line}</span></a></li>`,
    )
    .join('');
  return `<h2 id="safeguards">The six safeguards</h2>
      <ul class="safeguards">${rows}</ul>`;
}

function example(sources: Sources, { title, steps }: Status['example']): string {
  const path = callPath(sources.crates);
  const items = steps
    .map((step, i) => {
      const proof = step.test
        ? ` <a href="${testHref(sources, step.test)}" aria-label="See the test for step ${i + 1}">See the test</a>`
        : '';
      return `<li>${plain(step.says)}<span class="links"><a href="#${step.safeguard}">${SAFEGUARDS[step.safeguard].lead}</a>${proof}</span></li>`;
    })
    .join('');
  const diagram = path
    ? `<aside><figure>${callSvg(path)}<figcaption>How the software handles any call. The steward is the person who answers for the organization.</figcaption></figure></aside>`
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

function floorList(floors: Floor[], texts: string[]): string {
  const items = floors
    .map(
      ({ number, status, note }) =>
        `<li id="floor-${number}"><span class="number">Floor ${number}</span> ${badge(CHECK[status])}<p>${texts[number - 1]}</p><p class="soft">${plain(note)}</p></li>`,
    )
    .join('');
  return `<section class="clause" id="floors">
      <div class="text">
        <h2>The ten floors</h2>
        <p>A floor is a rule that no other aim may override. Each is quoted from <a href="/charter#1.2">section 1.2 of the charter</a>.</p>
        <ul class="floors">${items}</ul>
      </div>
    </section>`;
}

function gapList(gaps: string[]): string {
  return `<section class="clause" id="gaps">
      <div class="text">
        <h2>Where the policies and the charter differ</h2>
        <p>A policy is a rule written so that software can check it.</p>
        ${sentenceList(gaps, 'No difference is listed.')}
      </div>
    </section>`;
}

export function renderSafeguards(sources: Sources, status: Status, bullets: Bullet[]): string {
  const quoted = sentences(sources.shownCharter, bullets);
  const floors = floorTexts(sources.shownCharter);
  const groups = parseGroups(sources.policies.schema);
  const policies = [
    ...parsePolicies(sources.policies.permitted, 'permitted'),
    ...parsePolicies(sources.policies.autonomous, 'autonomous'),
  ].map((p) => ({ policy: p, homes: policyHomes(p, groups) }));
  const cases = parseCases(sources.policies.cases).map((c) => ({
    held: c,
    home: safeguardOf(c.action, groups),
  }));
  const sections = status.safeguards.map((s) =>
    section(
      sources,
      s,
      quoted[s.id],
      policies.filter((p) => p.homes.includes(s.id)).map((p) => p.policy),
      cases.filter((c) => c.home === s.id).map((c) => c.held),
    ),
  );

  const covered = new Set(policies.flatMap((p) => p.policy.sections));
  if (status.floors.some((f) => f.status === 'software')) covered.add('1.2');
  if (status.safeguards.some((s) => s.status !== 'not-yet')) covered.add('2.11');
  const rest = numberedSections(sources.shownCharter).filter((n) => !covered.has(n)).length;

  const idle = sources.crates.some((c) => c.program)
    ? ''
    : ' No part of the platform runs as a program yet.';
  const shown = `<a href="${CHARTER}/tree/v${sources.shownCharterVersion}">charter ${sources.shownCharterVersion}</a>`;
  const platform = `<a href="${PLATFORM}/tree/v${sources.platformVersion}">platform ${sources.platformVersion}</a>`;
  const enforced =
    sources.charterVersion === sources.shownCharterVersion
      ? ''
      : ` The policies come from <a href="${CHARTER}/tree/v${sources.charterVersion}">charter ${sources.charterVersion}</a>, which this platform is built against.`;

  return `<div class="intro">
      <h1>How the rules are enforced</h1>
      <p>Agents, the software that finds and shares out work, act only through a gateway, a program that checks each request. Here are the charter's six safeguards and whether software holds each one today.</p>
      <p class="soft">Built from ${shown} and ${platform}.${idle}</p>
    </div>
    ${summary(status.safeguards)}
    ${example(sources, status.example)}
    ${sections.join('\n')}
    ${floorList(status.floors, floors)}
    ${gapList(status.gaps)}
    ${unchecked(rest)}
    <p class="soft stamp">This page is built from ${shown} and ${platform}.${enforced} The policies are licensed under the <a href="${CHARTER}/blob/v${sources.charterVersion}/policies/LICENSE">GNU Affero General Public License v3.0</a>.</p>`;
}
