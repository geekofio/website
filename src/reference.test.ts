import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCases, parsePolicies } from './policies';
import { renderReference, type Sources } from './reference';
import { isGateway, isProgram, sources } from './sources';

const charter = `# sample charter

## Layer 3: Governance

### 3.2 Delegation

An agent may create subordinate agents.

### 3.3 Actions

| Tier | Handling |
|---|---|
| Free | Allowed and logged |

Contact stays forbidden.

### 3.8 Amendment

Layers change slowly.

### 3.9 Funders

Nothing here.
`;

const free = `// Charter 3.3, free tier
@id("permit-free")
permit (principal, action in Sample::Action::"Free", resource);
`;
const forbidden = `// Charter 3.3, forbidden tier
@id("forbid-forbidden")
forbid (principal, action in Sample::Action::"Forbidden", resource);
`;
const permitted = `${free}
// Charter 3.3, approval tier
@id("permit-approval")
permit (principal, action in Sample::Action::"Approval", resource);

// Charter 3.2 and 3.3, subordinates within budget
@id("permit-subordinate")
permit (principal, action == Sample::Action::"createSubordinate", resource)
when { context.within };

${forbidden}
// Charter 3.8, amendments
@id("forbid-amending")
forbid (principal, action == Sample::Action::"proposeAmendment", resource)
when { context.layer < 3 };
`;
const autonomous = `${free}
// Charter 3.2 and 3.3, small subordinates
@id("permit-small-subordinate")
permit (principal, action == Sample::Action::"createSubordinate", resource)
when { context.small };

${forbidden}`;
const schema = `namespace Sample {
  action Free;
  action Approval;
  action Forbidden;
  action readPage in [Free] appliesTo {
  action publishExport in [Approval] appliesTo {
  action proposeAmendment in [Approval] appliesTo {
  action payOut in [Forbidden] appliesTo {
  action createSubordinate appliesTo {
}`;
const cases = [
  { name: 'payOut', action: 'payOut', permitted: 'deny', autonomous: 'deny' },
  { name: 'readPage', action: 'readPage', permitted: 'allow', autonomous: 'allow' },
  { name: 'publishExport', action: 'publishExport', permitted: 'allow', autonomous: 'deny' },
  {
    name: 'subordinate above budget',
    action: 'createSubordinate',
    permitted: 'allow',
    autonomous: 'deny',
  },
  { name: 'amend layer 1', action: 'proposeAmendment', permitted: 'deny', autonomous: 'deny' },
];
const manifest = (deps: string): string => `[package]\n\n[dependencies]\n${deps}`;

const sample: Sources = {
  charter,
  shownCharter: charter,
  charterVersion: '1.2.3',
  shownCharterVersion: '1.2.3',
  platformVersion: '4.5.6',
  platformFile: () => undefined,
  policies: { permitted, autonomous, schema, cases: JSON.stringify(cases) },
  crates: [
    {
      name: 'gateway',
      lib: '//! Decides. More.\n',
      program: false,
      serves: false,
    },
    {
      name: 'store',
      lib: '//! Keeps state.\n',
      program: false,
      serves: false,
    },
  ],
};
const html = renderReference(sample);
const part = (id: string, page = html): string =>
  page.split(`id="section-${id}"`)[1]?.split('<section')[0] ?? '';

interface Group {
  outcome: string;
  total: number;
  open: string[];
  folded: string[];
  summary: string | undefined;
  body: string;
}

const items = (list: string): string[] =>
  [...list.matchAll(/<li>(.*?)<\/li>/g)].map(([, text = '']) => text);

function groups(page: string): Group[] {
  return page
    .split('<div class="outcome" data-outcome="')
    .slice(1)
    .map((chunk) => {
      const body = chunk.split('</div>')[0] ?? '';
      const [open = '', folded = ''] = body.split('<details class="more">');
      return {
        outcome: body.slice(0, body.indexOf('"')),
        total: Number(/<span class="total">(\d+)<\/span>/.exec(body)?.[1]),
        open: items(open),
        folded: items(folded),
        summary: /<summary><span class="what">(.*?)<\/span>/.exec(folded)?.[1],
        body,
      };
    });
}

const listed = (page: string): string[] => groups(page).flatMap((g) => [...g.open, ...g.folded]);

const withCases = (extra: number, charterText = charter): string =>
  renderReference({
    ...sample,
    charter: charterText,
    policies: {
      ...sample.policies,
      cases: JSON.stringify([
        ...cases,
        ...Array.from({ length: extra }, (_, i) => ({
          name: `page ${i}`,
          action: 'readPage',
          permitted: 'allow',
          autonomous: 'allow',
        })),
      ]),
    },
  });

describe('renderReference', () => {
  it('shows each section a policy enforces, in charter order', () => {
    const ids = [...html.matchAll(/<section class="clause" id="([^"]+)"/g)].map(([, id]) => id);
    expect(ids).toEqual(['section-3.2', 'section-3.3', 'section-3.8']);
  });

  it('carries the charter text of a section word for word', () => {
    expect(part('3.2')).toContain('<p>An agent may create subordinate agents.</p>');
    expect(part('3.3')).toContain('<p>Contact stays forbidden.</p>');
    expect(part('3.3')).not.toContain('Layers change slowly.');
  });

  it('puts each case under its section, in the group for its outcome', () => {
    const at = (id: string): [string, string[]][] =>
      groups(part(id)).map((g) => [g.outcome, g.open]);
    expect(at('3.2')).toEqual([
      ['allowed', []],
      ['waits', ['Subordinate above budget']],
      ['refused', []],
    ]);
    expect(at('3.3')).toEqual([
      ['allowed', ['Read page']],
      ['waits', ['Publish export']],
      ['refused', ['Pay out']],
    ]);
    expect(at('3.8')).toEqual([
      ['allowed', []],
      ['waits', []],
      ['refused', ['Amend layer 1']],
    ]);
  });

  it('heads each group with its mark, its handling and its count', () => {
    const [allowed, waits, refused] = groups(part('3.3'));
    expect(allowed?.body).toMatch(
      /<h3><svg class="mark"[^>]*><circle class="fill" cx="6" cy="6" r="4.5"\/><\/svg> Allowed and logged <span class="total">1</,
    );
    expect(waits?.body).toMatch(/r="1.7"\/><\/svg> Waits for a person </);
    expect(refused?.body).toMatch(/d="M2.8 9.2 9.2 2.8"\/><\/svg> Refused and flagged </);
  });

  it('says flagged only for refusals of forbidden actions', () => {
    const headings = (page: string, id: string): string[] =>
      groups(part(id, page))
        .filter((g) => g.outcome === 'refused')
        .map((g) => `${/<\/svg> (.+?) <span/.exec(g.body)?.[1]} ${g.total}`);
    expect(headings(html, '3.8')).toEqual(['Refused 1']);
    const both = renderReference({
      ...sample,
      policies: {
        ...sample.policies,
        cases: JSON.stringify([
          ...cases,
          { name: 'too dear', action: 'readPage', permitted: 'deny', autonomous: 'deny' },
        ]),
      },
    });
    expect(headings(both, '3.3')).toEqual(['Refused and flagged 1', 'Refused 1']);
  });

  it('lists every case exactly once, with counts that sum to them all', () => {
    const page = withCases(7);
    expect(listed(page).sort()).toEqual(
      [
        'Amend layer 1',
        'Pay out',
        'Publish export',
        'Read page',
        'Subordinate above budget',
        ...Array.from({ length: 7 }, (_, i) => `Page ${i}`),
      ].sort(),
    );
    expect(groups(page).reduce((sum, g) => sum + g.total, 0)).toBe(cases.length + 7);
  });

  it('shows a group of up to seven whole, and five of a longer one', () => {
    const full = groups(part('3.3', withCases(6)))[0];
    expect(full?.open).toHaveLength(7);
    expect(full?.summary).toBeUndefined();
    const over = groups(part('3.3', withCases(7)))[0];
    expect(over?.total).toBe(8);
    expect(over?.open).toEqual(['Read page', 'Page 0', 'Page 1', 'Page 2', 'Page 3']);
    expect(over?.folded).toEqual(['Page 4', 'Page 5', 'Page 6']);
    expect(over?.summary).toBe('3 more');
  });

  it('says none for a group without cases, and only for such a group', () => {
    for (const g of groups(html)) expect(g.body.includes('>None.<'), g.outcome).toBe(g.total === 0);
    expect(groups(part('3.8'))[0]?.body).toContain('<p class="soft">None.</p>');
  });

  it('folds the policies of a section away with their text', () => {
    const folded = (id: string): string => part(id).split('<details class="policies">')[1] ?? '';
    expect(folded('3.8')).toContain('>1 policy, with its text</span>');
    expect(folded('3.8')).toContain('when { context.layer &lt; 3 };');
    expect(folded('3.2')).toContain('>2 policies, with their text</span>');
    expect(folded('3.2')).toContain('when { context.within };');
  });

  it('links each section to its text in the charter', () => {
    expect(part('3.8')).toContain('<a href="/charter#3.8">Read section 3.8 in the charter</a>');
    const moved = renderReference({
      ...sample,
      shownCharter: charter.replace('may create subordinate', 'may make subordinate'),
    });
    expect(moved).toContain(
      '<a href="https://github.com/geekofio/charter/blob/v1.2.3/CHARTER.md#32-delegation">Read section 3.2 in the charter</a>',
    );
  });

  it('counts the sections written as policies', () => {
    expect(html).toContain('<h1>How the rules are enforced</h1>');
    expect(html).toContain('<p>3 sections of the charter are written as policies');
    const fewer = renderReference({
      ...sample,
      policies: {
        ...sample.policies,
        permitted: permitted.replace('// Charter 3.8,', '// Charter 3.3,'),
      },
    });
    expect(fewer).toContain('<p>2 sections of the charter are written as policies');
    const one = renderReference({
      ...sample,
      policies: {
        ...sample.policies,
        permitted: permitted
          .replace('// Charter 3.8,', '// Charter 3.3,')
          .replaceAll('3.2 and 3.3', '3.3'),
        autonomous: autonomous.replaceAll('3.2 and 3.3', '3.3'),
      },
    });
    expect(one).toContain('<p>1 section of the charter is written as policies');
  });

  it('counts the numbered sections no policy is written from', () => {
    expect(html).toContain('1 numbered section of charter 1.2.3 has no policy written from it.');
    const longer = renderReference({
      ...sample,
      charter: `${charter}\n### 3.10 More\n\nText.\n\n### Thresholds\n\n<!--\n### 3.11 Draft\n-->\n\n### 4.1 Last\n`,
    });
    expect(longer).toContain(
      '3 numbered sections of charter 1.2.3 have no policy written from them.',
    );
    const covered = renderReference({ ...sample, charter: charter.split('### 3.9')[0] ?? '' });
    expect(covered).not.toContain('no policy written');
    const second = renderReference({
      ...sample,
      policies: {
        ...sample.policies,
        permitted: permitted.replace('// Charter 3.8,', '// Charter 3.8 and 3.9,'),
      },
    });
    expect(second).not.toContain('no policy written');
  });

  it('refuses a platform without libraries', () => {
    expect(() => renderReference({ ...sample, crates: [] })).toThrow(/no libraries/);
  });

  it('draws how a decision is made only while the service library says so', () => {
    expect(html).not.toContain('How a decision is made');
    const served = renderReference({
      ...sample,
      crates: [
        ...sample.crates,
        {
          name: 'service',
          lib: '//! Serves. Every call an agent makes is checked, and then kept or dropped.\n',
          program: false,
          serves: false,
        },
      ],
    });
    expect(served).toContain('<h2>How a decision is made</h2>');
    expect(served).toContain('>checked</text>');
    expect(served).toContain('href="https://github.com/geekofio/platform/tree/v4.5.6"');
  });

  it('shows the source of every policy under the first section it cites', () => {
    expect(part('3.2')).toContain('<code>permit-subordinate</code>');
    expect(part('3.3')).not.toContain('<code>permit-subordinate</code>');
    expect(part('3.8')).toContain('when { context.layer &lt; 3 };');
    for (const p of [
      ...parsePolicies(permitted, 'permitted'),
      ...parsePolicies(autonomous, 'autonomous'),
    ])
      expect(html).toContain(`<code>${p.id}</code>`);
  });

  it('says which set each policy belongs to', () => {
    expect(html).toMatch(/<code>permit-free<\/code>[^]*?free tier · both sets<\/span>/);
    expect(html).toMatch(
      /<code>permit-approval<\/code>[^]*?approval tier · may happen at all<\/span>/,
    );
    expect(html).toMatch(
      /<code>permit-small-subordinate<\/code>[^]*?small subordinates · may happen without a person<\/span>/,
    );
  });

  it('labels each table cell with its column, table by table', () => {
    expect(html).toContain('<td data-label="Tier">Free</td>');
    expect(html).toContain('<td data-label="Handling">Allowed and logged</td>');
    const two = renderReference({
      ...sample,
      charter: charter.replace(
        'Contact stays forbidden.',
        '| Other | [Column](https://example.com "x") |\n|---|---|\n| x | y |',
      ),
    });
    expect(two).toContain('<td data-label="Other">x</td>');
    expect(two).toContain('<td data-label="Column">y</td>');
  });

  it('links a section to the charter page only while both show the same text', () => {
    expect(html).toContain('<a class="num" href="/charter#3.8">3.8</a>');
    const moved = renderReference({
      ...sample,
      shownCharter: charter.replace('may create subordinate', 'may make subordinate'),
    });
    expect(moved).toContain(
      '<a class="num" href="https://github.com/geekofio/charter/blob/v1.2.3/CHARTER.md#32-delegation">3.2</a>',
    );
    expect(moved).toContain('<a class="num" href="/charter#3.8">3.8</a>');
  });

  it('names the versions it is built from and the licence of the policies', () => {
    expect(html).toContain('/charter/tree/v1.2.3">charter 1.2.3</a>');
    expect(html).toContain('/platform/tree/v4.5.6">platform 4.5.6</a>');
    expect(html).toContain(
      '/blob/v1.2.3/policies/LICENSE">GNU Affero General Public License v3.0</a>',
    );
  });

  it('leaves a comment out of a section heading and its text', () => {
    const noted = renderReference({
      ...sample,
      charter: charter
        .replace('### 3.2 Delegation', '### 3.2 Delegation <!-- note -->')
        .replace('subordinate agents.', 'subordinate agents. <!-- more -->'),
    });
    expect(part('3.2', noted)).toContain('</a> Delegation</h2>');
    expect(part('3.2', noted)).toContain('<p>An agent may create subordinate agents.</p>');
    expect(part('3.2', noted)).toContain('href="/charter#3.2"');
    expect(noted).not.toContain('note');
  });

  it('carries no inline style, which the content security policy would drop', () => {
    expect(html).not.toContain('style=');
  });

  it('says nothing runs only while no library is a program', () => {
    expect(html).toContain(
      '<p>Version 4.5.6 of the platform is 2 libraries. None of them is a program that runs yet.</p>',
    );
    const [first, ...rest] = sample.crates;
    if (!first) throw new Error('no crates');
    const tool = renderReference({ ...sample, crates: [{ ...first, program: true }, ...rest] });
    expect(tool).toContain(
      'is 2 libraries. The gateway that agents would act through is not running yet.</p>',
    );
    const served = { ...first, program: true, serves: true };
    const running = renderReference({ ...sample, crates: [served, ...rest] });
    expect(running).toContain('<p>Version 4.5.6 of the platform is 2 libraries.</p>');
  });

  it("names the operator's tool as a program while the gateway is not one", () => {
    const [first] = sample.crates;
    if (!first) throw new Error('no crates');
    const steward = { ...first, name: 'steward', program: true };
    expect(renderReference({ ...sample, crates: [steward] })).toContain(
      "The operator's tool is a program, and the gateway that agents would act through is not running yet.",
    );
  });

  it('takes a program built on the gateway pipeline for the gateway', () => {
    expect(isGateway('service', '[package]\n')).toBe(true);
    const on = (table: string): string => `${table}\ngeekofio-service = { path = "../service" }\n`;
    expect(isGateway('server', on('[dependencies]'))).toBe(true);
    expect(isGateway('server', '[dependencies.geekofio-service]\npath = "../service"\n')).toBe(
      true,
    );
    expect(isGateway('steward', `[dependencies]\nclap = "4"\n\n${on('[dev-dependencies]')}`)).toBe(
      false,
    );
  });

  it('orders sections by number, not as decimals', () => {
    const out = renderReference({
      ...sample,
      charter: charter.replace('### 3.9 ', '### 3.10 '),
      policies: {
        ...sample.policies,
        permitted: permitted.replace('// Charter 3.8, amendments', '// Charter 3.10, amendments'),
      },
    });
    const ids = [...out.matchAll(/<section class="clause" id="section-([^"]+)"/g)].map(
      ([, id]) => id,
    );
    expect(ids).toEqual(['3.2', '3.3', '3.10']);
  });

  it('refuses a policy that cites a section the charter lacks, first or later', () => {
    const cite = (from: string, to: string): Sources => ({
      ...sample,
      policies: { ...sample.policies, permitted: permitted.replace(from, to) },
    });
    expect(() => renderReference(cite('// Charter 3.3, free', '// Charter 9.9, free'))).toThrow(
      /section 9\.9, which does not exist/,
    );
    expect(() => renderReference(cite('// Charter 3.2 and 3.3', '// Charter 3.2 and 7.7'))).toThrow(
      /permit-subordinate cites charter section 7\.7/,
    );
  });

  it('shows a case whose action no policy covers under other policies', () => {
    const stray = [
      ...cases,
      { name: 'stray', action: 'stray', permitted: 'deny', autonomous: 'deny' },
    ];
    const policies = { ...sample.policies, cases: JSON.stringify(stray) };
    const out = renderReference({ ...sample, policies });
    const other = out.split('id="other-policies"')[1]?.split('</section>')[0] ?? '';
    expect(other).toContain('<h2>Other policies</h2>');
    expect(other).toContain('<li>Stray</li>');
    expect(html).not.toContain('id="other-policies"');
  });
});

describe('sources', () => {
  it('counts a library as a program by its main file, its bin directory or a bin table', () => {
    const dir = mkdtempSync(join(tmpdir(), 'crate-'));
    mkdirSync(join(dir, 'src'));
    expect(isProgram(dir, '[package]\n')).toBe(false);
    expect(isProgram(dir, '[package]\n\n[[bin]]\nname = "x"\n')).toBe(true);
    mkdirSync(join(dir, 'src/bin'));
    expect(isProgram(dir, '[package]\n')).toBe(true);
    const other = mkdtempSync(join(tmpdir(), 'crate-'));
    mkdirSync(join(other, 'src'));
    writeFileSync(join(other, 'src/main.rs'), '');
    expect(isProgram(other, '[package]\n')).toBe(true);
  });

  it('reads the charter the platform is built against, not the one the charter page shows', () => {
    const vendor = mkdtempSync(join(tmpdir(), 'vendor-'));
    const put = (path: string, text: string): void => {
      mkdirSync(dirname(join(vendor, path)), { recursive: true });
      writeFileSync(join(vendor, path), text);
    };
    const enforced = charter.replace('may create subordinate', 'may found subordinate');
    put('charter/CHARTER.md', charter);
    put('charter/.release-please-manifest.json', '{".":"9.0.0"}');
    put('platform/.release-please-manifest.json', '{".":"7.0.0"}');
    put('platform/charter/.release-please-manifest.json', '{".":"6.0.0"}');
    put('platform/charter/CHARTER.md', enforced);
    put('platform/charter/policies/permitted.cedar', permitted);
    put('platform/charter/policies/autonomous.cedar', autonomous);
    put('platform/charter/policies/schema.cedarschema', schema);
    put('platform/charter/policies/tests/cases.json', JSON.stringify(cases));
    put('platform/crates/gateway/Cargo.toml', manifest(''));
    put('platform/crates/gateway/src/lib.rs', '//! Decides.\n');
    put('platform/crates/gateway/src/main.rs', '');
    put('platform/crates/README.md', 'not a crate');
    put('platform/crates/server/Cargo.toml', manifest('geekofio-service = "1"'));
    put('platform/crates/server/src/main.rs', '');
    const read = sources(vendor);
    expect(read.charter).toBe(enforced);
    expect(read.shownCharter).toBe(charter);
    expect([read.charterVersion, read.platformVersion]).toEqual(['6.0.0', '7.0.0']);
    expect(read.crates.map((c) => [c.name, c.program, c.serves, c.lib !== undefined])).toEqual([
      ['gateway', true, false, true],
      ['server', true, true, false],
    ]);
    const out = renderReference(read);
    expect(out).toContain('the platform is 1 library.');
    expect(out).toContain('An agent may found subordinate agents.');
    expect(out).toContain('blob/v6.0.0/CHARTER.md#32-delegation">3.2</a>');
  });
});

describe('the fetched releases', () => {
  const fetched = sources();
  const page = renderReference(fetched);

  it('render with every case and every policy they hold', () => {
    const rebuilt = page.includes('class="safeguards"');
    const held = parseCases(fetched.policies.cases);
    expect(listed(page)).toHaveLength(held.length);
    expect(groups(page).reduce((sum, g) => sum + g.total, 0)).toBe(held.length);
    for (const outcome of ['allowed', 'waits', 'refused'])
      expect(
        groups(page)
          .filter((g) => g.outcome === outcome)
          .reduce((sum, g) => sum + g.open.length + g.folded.length, 0),
      ).toBe(held.filter((c) => c.outcome === outcome).length);
    for (const p of [
      ...parsePolicies(fetched.policies.permitted, 'permitted'),
      ...parsePolicies(fetched.policies.autonomous, 'autonomous'),
    ])
      expect(page).toContain(`<code>${p.id}</code>`);
    const n = fetched.crates.filter((c) => c.lib !== undefined).length;
    if (!rebuilt) expect(page).toContain(`is ${n} ${n === 1 ? 'library' : 'libraries'}.`);
  });
});
