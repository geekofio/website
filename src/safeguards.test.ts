import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGroups, parsePolicies } from './policies';
import { renderReference, type Sources } from './reference';
import { policyHomes, safeguardOf } from './safeguards';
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
      '<span id="lease-and-stop-case-0">The lease has run out and an agent asks to do something new. Refused.</span> <a href="https://github.com/geekofio/platform/blob/v0.3.0/crates/service/tests/safeguards.rs#L4" aria-describedby="lease-and-stop-case-0">the test</a>',
    );
  });

  const tallies = (html: string): string[] =>
    [...html.matchAll(/<span class="tally">([^<]*)<\/span>/g)].map(([, t = '']) => t);

  it('counts the tests and what is missing under each status', () => {
    expect(tallies(page)).toEqual([
      '2 tests · 2 not yet',
      '9 tests · nothing missing',
      '2 tests · 2 not yet',
      '1 test · 1 not yet',
      '1 test · 1 not yet',
      'no tests yet · 1 not yet',
    ]);
  });

  it('counts a test once however many cases name it', () => {
    const twice = withStatus((json) =>
      json.replace('::an_agent_cannot_extend_the_lease', '::a_lapsed_lease_stops_new_work'),
    );
    expect(tallies(renderReference(twice))[0]).toBe('1 test · 2 not yet');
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
    expect(ids('lease-and-stop')).toEqual([]);
    expect(ids('forbidden-actions')).toEqual(['forbid-forbidden-tier']);
    expect(ids('human-decisions')).toEqual(['permit-approval', 'forbid-agent-amending-core']);
    expect(ids('record')).toEqual(['permit-free']);
    expect(ids('limits')).toEqual(['permit-subordinate-within-budget', 'permit-small-subordinate']);
    expect(ids('one-step')).toEqual([]);
    expect(part('limits')).toContain('2 policies, 3 cases');
    expect(part('record')).toContain('<li>Read public page</li>');
    expect(part('one-step')).toContain('No policy bears on this safeguard.');
    expect(part('lease-and-stop')).not.toContain('<details class="rules">');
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
    expect(floors).toContain('Reviewed by a person');
    expect(floors).toContain('Not checked yet');
    expect(part('gaps').match(/<li>/g)).toHaveLength(3);
  });

  it('counts the sections neither a policy nor the status covers', () => {
    expect(page).toContain('The other 2 numbered sections of the charter are text.');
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
  ])('shows the policies while the charter %s', (_, change) => {
    const out = renderReference(withCharter(change));
    expect(out).toContain('does not yet list the safeguards');
    expect(out).not.toContain(UNPUBLISHED);
    expect(out).toContain('id="section-3.3"');
  });

  it('still refuses a broken status file while the charter lists no safeguards', () => {
    const old = withCharter((t) => t.split('### 2.11')[0] ?? '');
    expect(() => renderReference({ ...old, status: '{}' })).toThrow(/lacks "safeguards"/);
  });
});

describe('what fails the build', () => {
  it.each([
    ['renamed', (t: string) => t.replace('- One step.', '- A single step.')],
    ['dropped', (t: string) => t.replace(/^- Limits\..*\n/m, '')],
    ['added', (t: string) => t.replace('- One step.', '- A new one. Text.\n- One step.')],
    ['reordered', (t: string) => t.replace(/^(- A record\..*\n)(- Limits\..*\n)/m, '$2$1')],
  ])('a safeguard %s in the charter', (_, change) => {
    expect(() => renderReference(withCharter(change))).toThrow(/section 2\.11 lists/);
  });

  it('floors that are not ten', () => {
    expect(() =>
      renderReference(withCharter((t) => t.replace(/^10\. No retaliation.*\n/m, ''))),
    ).toThrow(/9 floors, not 10/);
  });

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

  it('a policy whose action falls under no safeguard', () => {
    const policies = {
      ...fixture.policies,
      schema: fixture.policies.schema.replace('action Free;', 'action Free;\n  action Other;'),
      permitted: `${fixture.policies.permitted}
// Charter 3.3, other
@id("permit-other")
permit (principal, action in Geekofio::Action::"Other", resource);
`,
    };
    expect(() => renderReference({ ...fixture, policies })).toThrow(/Other falls under no/);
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
    expect(safeguardOf('createSubordinate', groups)).toBe('limits');
    expect(safeguardOf('readPublicPage', groups)).toBe('record');
    expect(safeguardOf('extendLease', groups)).toBe('forbidden-actions');
    expect(safeguardOf('publishExport', groups)).toBe('human-decisions');
  });

  it('puts a policy on several actions under each of their safeguards', () => {
    const many = policy(
      'action in [Geekofio::Action::"readPublicPage", Geekofio::Action::"extendLease"]',
    );
    expect(many && policyHomes(many, groups)).toEqual(['record', 'forbidden-actions']);
  });

  it('refuses a policy on every action', () => {
    const all = policy('action');
    expect(() => all && policyHomes(all, groups)).toThrow(/x falls under no safeguard/);
  });
});
