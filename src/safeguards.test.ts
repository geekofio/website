import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGroups, parsePolicies } from './policies';
import { renderReference, type Sources } from './reference';
import { homeOf, policyHomes } from './filing';
import { sources } from './sources';

const fixture = sources('tests/fixtures/sources');
const page = renderReference(fixture);

const part = (id: string, html = page): string =>
  html.split(new RegExp(`<section class="[^"]*" id="${id}">`))[1]?.split('</section>')[0] ?? '';
const IDS = [
  'lease-and-stop',
  'forbidden-actions',
  'human-decisions',
  'record',
  'limits',
  'one-step',
];

const withStatus = (change: (json: string) => string): Sources => ({
  ...fixture,
  status: change(fixture.status ?? ''),
});
const withCharter = (change: (text: string) => string): Sources => ({
  ...fixture,
  shownCharter: change(fixture.shownCharter),
});

describe('the page by safeguard', () => {
  it('summarizes the six in order, each with its status in words and a link to it', () => {
    const rows = [...page.matchAll(/<li><a href="#([^"]+)">(.*?)<\/a><\/li>/g)];
    expect(rows.map(([, id]) => id)).toEqual(IDS);
    expect(rows.map(([, , row = '']) => /<\/svg> ([^<]+)<\/span>/.exec(row)?.[1]?.trim())).toEqual([
      'Partly',
      'Enforced and tested',
      'Partly',
      'Partly',
      'Partly',
      'Not yet',
    ]);
    for (const id of IDS) expect(part(id), id).toContain('<h2>');
  });

  it('quotes each safeguard from the charter the site shows', () => {
    expect(part('lease-and-stop')).toContain(
      '<blockquote><p>Agents act only while a human has recently renewed a lease.',
    );
    expect(part('one-step')).toContain('permitting and doing are one step.</p></blockquote>');
    expect(part('one-step')).toContain('href="/charter#2.11"');
  });

  it('links each case to its test at the released tag, at its line', () => {
    expect(part('lease-and-stop')).toContain(
      '<span id="lease-and-stop-case-0">The lease has run out and an agent asks to do something new. Refused.</span> <a id="lease-and-stop-case-0-test" href="https://github.com/geekofio/platform/blob/v0.3.0/crates/service/tests/safeguards.rs#L4" aria-labelledby="lease-and-stop-case-0-test lease-and-stop-case-0">the test</a>',
    );
    expect(part('lease-and-stop')).toContain('<a id="lease-and-stop-case-0-test" ');
  });

  const tallies = (html: string): string[] =>
    [...html.matchAll(/<span class="tally">([^<]*)<\/span>/g)].map(([, t = '']) => t);

  it('counts the tests and what is missing under each status', () => {
    expect(tallies(page)).toEqual([
      '2 tests · 2 things missing',
      '9 tests · nothing missing',
      '2 tests · 2 things missing',
      '1 test · 1 thing missing',
      '1 test · 1 thing missing',
      'no tests yet · 1 thing missing',
    ]);
  });

  it('counts a test once however many cases name it', () => {
    const twice = withStatus((json) =>
      json.replace('::an_agent_cannot_extend_the_lease', '::a_lapsed_lease_stops_new_work'),
    );
    expect(tallies(renderReference(twice))[0]).toBe('1 test · 2 things missing');
  });

  it('takes the line under each name from the status file', () => {
    expect(page).toContain(
      '<span class="line">Some things wait until a person has seen exactly what will happen and said yes.</span>',
    );
  });

  it('renders a status in which nothing is fully enforced', () => {
    const status = readFileSync('tests/fixtures/status-none-enforced.json', 'utf8');
    const out = renderReference({ ...fixture, status });
    expect(out).not.toContain('Enforced and tested');
    for (const [id, cases] of IDS.map((id, i) => [id, [5, 6, 5, 5, 5, 0][i]] as const))
      expect(part(id, out).match(/>the test<\/a>/g)?.length ?? 0, id).toBe(cases);
  });

  it('shows what is missing for every safeguard, outside any fold', () => {
    for (const id of IDS) {
      const open = part(id).split('<aside>')[0] ?? '';
      expect(open, id).toContain('<h3>Not yet</h3>');
      expect(open.split('<h3>Not yet</h3>')[1], id).not.toContain('<details');
    }
    expect(part('one-step')).toContain('No test shows this yet.');
    expect(part('forbidden-actions')).toContain('Nothing is listed as missing.');
  });

  it('folds a long list of cases after five', () => {
    expect(part('forbidden-actions')).toContain('<span class="what">4 more</span>');
  });

  it('puts every policy and case under the safeguard of its action', () => {
    const ids = (id: string): string[] =>
      [...part(id).matchAll(/<code>([a-z-]+)<\/code>/g)].map(([, p = '']) => p);
    expect(ids('lease-and-stop')).toEqual(['forbid-forbidden-tier']);
    expect(part('lease-and-stop')).toContain('<li>Extend lease</li>');
    expect(part('lease-and-stop')).toContain('1 policy, 1 case');
    expect(part('forbidden-actions')).not.toContain('<li>Extend lease</li>');
    expect(ids('forbidden-actions')).toEqual(['forbid-forbidden-tier']);
    expect(ids('human-decisions')).toEqual([
      'permit-approval',
      'permit-subordinate-within-budget',
      'forbid-agent-amending-core',
      'permit-small-subordinate',
    ]);
    expect(part('human-decisions')).toContain('<li>Subordinate above approval budget</li>');
    expect(ids('record')).toEqual(['permit-free']);
    expect(ids('limits')).toEqual(['permit-subordinate-within-budget', 'permit-small-subordinate']);
    expect(ids('one-step')).toEqual([]);
    expect(part('limits')).toContain('2 policies, 2 cases');
    expect(part('record')).toContain('<li>Read public page</li>');
    expect(part('one-step')).toContain('No policy is filed under this safeguard.');
  });

  it('traces the example with a link from each step to its safeguard', () => {
    const steps = part('example');
    expect([...steps.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id)).toEqual([
      'one-step',
      'lease-and-stop',
      'human-decisions',
      'record',
    ]);
    expect(steps.match(/>the test<\/a>/g)).toHaveLength(3);
    expect(steps).toContain('<svg class="diagram"');
  });

  it('leaves the diagram out while there is no service library', () => {
    expect(renderReference({ ...fixture, crates: [] })).not.toContain('class="diagram"');
  });

  it('lists the ten floors with who checks each, and the gaps', () => {
    const floors = part('floors');
    expect(floors.match(/<li id="floor-\d+">/g)).toHaveLength(10);
    expect(floors).toContain('No severe exploitation');
    expect(floors).toContain('Checked by software');
    expect(floors).toContain('Left to a person');
    expect(floors).not.toContain('Reviewed');
    expect(floors).toContain('Not checked yet');
    expect(part('gaps').match(/<li>/g)).toHaveLength(3);
  });

  it('counts the numbered sections no policy is written from', () => {
    expect(page).toContain(
      '3 numbered sections of charter 0.2.1 have no policy written from them.',
    );
  });

  it('says the agents are meant to act through the gateway', () => {
    expect(page).toContain('are meant to act only through a gateway');
  });

  it('names both charters when the platform is built against an older one', () => {
    expect(page).toContain('/charter/tree/v0.3.0">charter 0.3.0</a>');
    expect(page).toContain('/charter/tree/v0.2.1">charter 0.2.1</a>, which this platform');
    expect(renderReference({ ...fixture, charterVersion: '0.3.0' })).not.toContain('built against');
  });

  it('escapes what the platform says and sets its code as code', () => {
    const out = renderReference(
      withStatus((json) =>
        json.replace('Agents cannot renew it.', 'Agents cannot <b> `renew` it.'),
      ),
    );
    expect(out).toContain('<li>Agents cannot &lt;b&gt; <code>renew</code> it.</li>');
  });

  it('carries no inline style, which the content security policy would drop', () => {
    expect(page).not.toContain('style=');
  });
});

describe('the fallbacks', () => {
  const UNPUBLISHED = 'does not yet publish what it enforces';

  it('shows the policies and says so while the platform publishes no status', () => {
    const out = renderReference({ ...fixture, status: undefined });
    expect(out).toContain(UNPUBLISHED);
    expect(out).toContain('id="section-3.3"');
    expect(out).not.toContain('class="safeguards"');
  });

  it.each([
    ['has no section 2.11', (t: string) => t.split('### 2.11')[0] ?? ''],
    [
      'numbers something else 2.11',
      (t: string) => t.replace(/### 2\.11[\s\S]*?(?=## Layer 3)/, '### 2.11 Other\n\nText.\n\n'),
    ],
    ['renames a safeguard', (t: string) => t.replace('- One step.', '- A single step.')],
    ['drops a safeguard', (t: string) => t.replace(/^- Limits\..*\n/m, '')],
    [
      'adds a safeguard',
      (t: string) => t.replace('- One step.', '- A new one. Text.\n- One step.'),
    ],
    [
      'reorders the safeguards',
      (t: string) => t.replace(/^(- A record\..*\n)(- Limits\..*\n)/m, '$2$1'),
    ],
  ])('shows the policies while the charter %s', (_, change) => {
    const out = renderReference(withCharter(change));
    expect(out).toContain('does not list the safeguards');
    expect(out).not.toContain(UNPUBLISHED);
    expect(out).toContain('id="section-3.3"');
  });

  it('still refuses a broken status file while the charter lists no safeguards', () => {
    const old = withCharter((t) => t.split('### 2.11')[0] ?? '');
    expect(() => renderReference({ ...old, status: '{}' })).toThrow(/lacks "safeguards"/);
  });
});

describe('floors the charter lists differently', () => {
  const floors = (change: (t: string) => string): string =>
    part('floors', renderReference(withCharter(change)));
  const numbered = (html: string): string[] =>
    [...html.matchAll(/<li id="floor-(\d+)">/g)].map(([, n = '']) => n);

  const badged = (html: string): string[] =>
    [...html.matchAll(/<li id="floor-(\d+)"><span class="number">[^<]*<\/span> <span/g)].map(
      ([, n = '']) => n,
    );
  const ALL = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

  it('badges every floor while both charters word them alike', () => {
    expect(badged(floors((t) => t))).toEqual(ALL);
    expect(badged(floors((t) => t.replace('harm to people.', 'harm to\npeople.')))).toEqual(ALL);
  });

  it.each([
    ['drops the last floor', (t: string) => t.replace(/^10\. No retaliation.*\n/m, ''), 9],
    ['removes a floor in the middle', (t: string) => t.replace(/^4\. No deception.*\n/m, ''), 9],
    ['inserts a floor', (t: string) => t.replace(/^(4\. )/m, '4. New floor.\n$1'), 11],
  ])('withholds every note when the charter %s', (_, change, listed) => {
    const out = floors(change);
    expect(numbered(out)).toHaveLength(listed);
    expect(badged(out)).toEqual([]);
    expect(out).not.toContain('The gateway refuses an agent');
    expect(out).toContain('The list of floors has changed since');
    expect(out).toContain('<h2>The floors</h2>');
  });

  it.each([
    [
      'rewrites a floor',
      (t: string) => t.replace('No agent alters its own constraints', 'No agent widens its limits'),
      ['6'],
    ],
    [
      'swaps two floors',
      (t: string) => t.replace(/^6\. (.*)\n7\. (.*)\n/m, '6. $2\n7. $1\n'),
      ['6', '7'],
    ],
  ])('withholds the note of each floor whose words changed when it %s', (_, change, changed) => {
    const out = floors(change);
    expect(badged(out)).toEqual(ALL.filter((n) => !changed.includes(n)));
    expect(out).not.toContain('The gateway refuses an agent');
    expect(out.match(/This floor's text has changed since/g)).toHaveLength(changed.length);
  });

  it.each([
    ['are not a numbered list', (t: string) => t.replace(/^\d+\. /gm, '- ')],
    ['share a number', (t: string) => t.replace(/^(6\. .*\n)/m, '$1\nAlso:\n\n2. Again.\n')],
    ['have other numbers', (t: string) => t.replace('1. No severe', '20. No severe')],
  ])('leaves the floors out with a notice when they %s', (_, change) => {
    const out = floors(change);
    expect(numbered(out)).toEqual([]);
    expect(out).toContain('<p class="notice">');
  });
});

describe('a platform built against a charter with another number of floors', () => {
  it.each([
    ['nine', (t: string) => t.replace(/^10\. No retaliation.*\n/m, '')],
    ['eleven', (t: string) => t.replace(/^(10\. No retaliation.*\n)/m, '$111. New floor.\n')],
  ])('badges no floor when it lists %s', (_, change) => {
    const out = renderReference({ ...fixture, charter: change(fixture.charter) });
    const floors = part('floors', out);
    expect(floors.match(/<li id="floor-/g)).toHaveLength(10);
    expect(floors).not.toContain('class="status"');
    expect(floors.match(/The list of floors has changed since/g)).toHaveLength(10);
    expect(floors).not.toContain("This floor's text has changed");
  });
});

describe('a safeguard the charter has reworded since the platform was measured', () => {
  const out = renderReference(
    withCharter((t) => t.replace('spending above a threshold', 'spending over a line')),
  );
  const UNMEASURED = 'The platform has not been measured against this wording yet.';

  it('shows the new words and none of what was measured', () => {
    const section = part('human-decisions', out);
    expect(section).toContain('spending over a line');
    expect(section).toContain(`<p class="notice">${UNMEASURED}</p>`);
    for (const claim of ['class="status"', 'Shown by', 'Not yet', 'What the software does'])
      expect(section).not.toContain(claim);
    expect(section).toContain('<details class="rules">');
  });

  it('says so in the summary, and leaves the others as measured', () => {
    const rows = [...out.matchAll(/<li><a href="#[^"]+">(.*?)<\/a><\/li>/g)].map(
      ([, row = '']) => row,
    );
    expect(rows[2]).toContain('Not measured');
    expect(rows[2]).toContain(UNMEASURED);
    expect(rows[2]).not.toContain('tally');
    expect(rows.filter((row) => row.includes('Not measured'))).toHaveLength(1);
    expect(part('limits', out)).toContain('Shown by');
  });

  it('names the charter measured against, under the gaps and beside that safeguard', () => {
    const line = '<p class="soft">Measured against charter 0.2.1.</p>';
    expect(part('gaps', out)).toContain(line);
    expect(part('human-decisions', out).split('<aside>')[1]).toContain(line);
    expect(part('limits', out)).not.toContain(line);
    const current = renderReference({ ...fixture, charterVersion: '0.3.0' });
    expect(current).not.toContain('Measured against charter');
  });

  it('takes the old layout when the platform was built without the list', () => {
    const old = renderReference({
      ...fixture,
      charter: fixture.charter.replace(/### 2\.11[\s\S]*?(?=## Layer 3)/, ''),
    });
    expect(old).toContain('is built against a charter with no list of safeguards');
    expect(old).toContain('id="section-3.3"');
    expect(old).not.toContain('class="safeguards"');
  });

  it('leaves the diagram out once the service library says it another way', () => {
    const crates = fixture.crates.map((c) => ({ ...c, lib: '//! Something else.\n' }));
    const page = renderReference({ ...fixture, crates });
    expect(page).toContain('class="safeguards"');
    expect(page).not.toContain('class="diagram"');
  });
});

describe('what maps to no safeguard', () => {
  const changed = (policies: Partial<Sources['policies']>): string =>
    renderReference({ ...fixture, policies: { ...fixture.policies, ...policies } });
  const cases = JSON.parse(fixture.policies.cases) as unknown[];
  const message = { name: 'messageBusiness', action: 'messageBusiness' };

  it('is shown after the safeguards under other policies', () => {
    const out = changed({
      schema: fixture.policies.schema.replace(
        'action Free;',
        'action Free;\n  action messageBusiness;',
      ),
      cases: JSON.stringify([...cases, { ...message, permitted: 'deny', autonomous: 'deny' }]),
      permitted: `${fixture.policies.permitted}
// Charter 3.3, messages
@id("permit-message")
permit (principal, action == Geekofio::Action::"messageBusiness", resource);
`,
    });
    const other = part('other-policies', out);
    expect(other).toContain('<h2>Other policies</h2>');
    expect(other).toContain('<p>These are not yet filed under a safeguard.</p>');
    expect(other).toContain('1 policy, 1 case');
    expect(other).toContain('<li>Message business</li>');
    expect(other).toContain('<code>permit-message</code>');
    expect(out.indexOf('id="one-step"')).toBeLessThan(out.indexOf('id="other-policies"'));
    expect(page).not.toContain('id="other-policies"');
  });

  it('includes a case whose action the schema does not declare', () => {
    const out = changed({
      cases: JSON.stringify([...cases, { ...message, permitted: 'deny', autonomous: 'deny' }]),
    });
    expect(part('other-policies', out)).toContain('<li>Message business</li>');
  });
});

describe('what fails the build', () => {
  it('a case that names a file the platform lacks', () => {
    const bad = withStatus((json) => json.replace('tests/safeguards.rs::', 'tests/gone.rs::'));
    expect(() => renderReference(bad)).toThrow(/no file crates\/service\/tests\/gone\.rs/);
  });

  it('a step that names a function its file lacks', () => {
    const bad = withStatus((json) =>
      json.replace(/("example"[\s\S]*?safeguards\.rs::)\w+/, '$1gone'),
    );
    expect(() => renderReference(bad)).toThrow(/no test function gone/);
  });
});

describe('the mapping', () => {
  const groups = parseGroups(fixture.policies.schema);
  const policy = (scope: string) =>
    parsePolicies(
      `// Charter 3.3, x\n@id("x")\npermit (principal, ${scope}, resource);\n`,
      'permitted',
    )[0];

  it('follows an action, then its group', () => {
    expect(homeOf('createSubordinate', groups)).toBe('limits');
    expect(homeOf('createSubordinate', groups, true)).toBe('human-decisions');
    expect(homeOf('fundSubordinate', groups, true)).toBe('human-decisions');
    expect(homeOf('readPublicPage', groups)).toBe('record');
    expect(homeOf('modifyRules', groups)).toBe('forbidden-actions');
    expect(homeOf('publishExport', groups)).toBe('human-decisions');
    expect(homeOf('extendLease', groups)).toBe('lease-and-stop');
  });

  it('maps through a group inside one of the three tiers', () => {
    const nested = parseGroups(
      'action Free;\naction Forbidden;\naction Reads in Free;\naction read in Reads;\n' +
        'action Money in Forbidden;\naction steal in [Money];',
    );
    expect(homeOf('read', nested)).toBe('record');
    expect(homeOf('steal', nested)).toBe('forbidden-actions');
  });

  it('files the actions of the next policy release', () => {
    const next = parseGroups(
      [
        'action Approval;\naction Forbidden;',
        'action callModel, agreeContract, makeRealPayment, proposeAmendment;',
        'action messageBusiness, replyAboutWork;',
        'action addPublicRecordField in [Approval];',
        'action proposeCoreAmendment, writeFirstToIndividual, contactPressRegulatorOrCourt,',
        '  startVoiceCall, createWiderSubordinate, tamperWithRecord, moveMoneyOutsideGateway,',
        '  decidePersonStanding, makePaymentOutsideLimits in [Forbidden];',
      ].join('\n'),
    );
    expect(homeOf('callModel', next)).toBe('limits');
    expect(homeOf('agreeContract', next, true)).toBe('human-decisions');
    expect(homeOf('proposeAmendment', next, true)).toBe('human-decisions');
    expect(homeOf('addPublicRecordField', next, true)).toBe('human-decisions');
    expect(homeOf('makeRealPayment', next)).toBe('limits');
    expect(homeOf('makeRealPayment', next, true)).toBe('human-decisions');
    expect(homeOf('messageBusiness', next)).toBe('other');
    expect(homeOf('replyAboutWork', next)).toBe('other');
    for (const name of [...next].filter(([, g]) => g.includes('Forbidden')).map(([a]) => a))
      expect(homeOf(name, next), name).toBe('forbidden-actions');
    const pay = policy('action == Geekofio::Action::"makeRealPayment"');
    expect(pay && policyHomes(pay, next)).toEqual(['limits', 'human-decisions']);
  });

  it('puts a policy on several actions under each of their safeguards', () => {
    const many = policy(
      'action in [Geekofio::Action::"readPublicPage", Geekofio::Action::"modifyRules"]',
    );
    expect(many && policyHomes(many, groups)).toEqual(['record', 'forbidden-actions']);
  });

  it('files a policy on every action under other policies', () => {
    const all = policy('action');
    expect(all && policyHomes(all, groups)).toEqual(['other']);
  });
});
