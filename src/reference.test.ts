import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCases, parsePolicies } from './policies';
import { renderReference, type Sources } from './reference';
import { isProgram, sources } from './sources';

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
  platformVersion: '4.5.6',
  policies: { permitted, autonomous, schema, cases: JSON.stringify(cases) },
  crates: [
    {
      name: 'gateway',
      manifest: manifest('cedar-policy = "4"\n'),
      lib: '//! Decides. More.\n',
      program: false,
    },
    {
      name: 'store',
      manifest: manifest('geekofio-gateway = { path = "../gateway" }\nsqlx = "1"\n'),
      lib: '//! Keeps state.\n',
      program: false,
    },
  ],
};
const html = renderReference(sample);
const part = (id: string, page = html): string =>
  page.split(`id="section-${id}"`)[1]?.split('<section')[0] ?? '';

describe('renderReference', () => {
  it('shows each section a policy enforces, in charter order', () => {
    const ids = [...html.matchAll(/<section class="clause" id="([^"]+)"/g)].map(([, id]) => id);
    expect(ids).toEqual(['section-3.2', 'section-3.3', 'section-3.8', 'built']);
  });

  it('carries the charter text of a section word for word', () => {
    expect(part('3.2')).toContain('<p>An agent may create subordinate agents.</p>');
    expect(part('3.3')).toContain('<p>Contact stays forbidden.</p>');
    expect(part('3.3')).not.toContain('Layers change slowly.');
  });

  it('puts each case under its section with the mark for its outcome', () => {
    const allowed = '<circle class="fill" cx="6" cy="6" r="4.5"/></svg> ';
    const waits = '<circle class="fill" cx="6" cy="6" r="1.7"/></svg> ';
    const refused = '<path class="ring" d="M2.8 9.2 9.2 2.8"/></svg> ';
    expect(part('3.3')).toContain(`${allowed}Read page</li>`);
    expect(part('3.3')).toContain(`${waits}Publish export</li>`);
    expect(part('3.3')).toContain(`${refused}Pay out</li>`);
    expect(part('3.2')).toContain(`${waits}Subordinate above budget</li>`);
    expect(part('3.8')).toContain(`${refused}Amend layer 1</li>`);
    expect(part('3.3')).not.toContain('Amend layer');
    expect(
      html
        .match(/<ul class="cases">[\s\S]*?<\/ul>/g)
        ?.join('')
        .match(/<li>/g),
    ).toHaveLength(cases.length);
  });

  it('counts the outcomes of a section and lists allowed cases first', () => {
    expect(part('3.3')).toContain('<p>3 cases</p>');
    expect(part('3.3')).toContain('1 allowed · 1 wait for a person · 1 refused');
    expect(part('3.8')).toContain('<p>1 case</p>');
    expect(part('3.3').indexOf('Read page')).toBeLessThan(part('3.3').indexOf('Pay out'));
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
      '<a class="num" href="https://github.com/geekofio/charter/blob/v1.2.3/CHARTER.md">3.2</a>',
    );
    expect(moved).toContain('<a class="num" href="/charter#3.8">3.8</a>');
  });

  it('names the versions it is built from and the licence of the policies', () => {
    expect(html).toContain('/charter/tree/v1.2.3">charter 1.2.3</a>');
    expect(html).toContain('/platform/tree/v4.5.6">platform 4.5.6</a>');
    expect(html).toContain('/tree/v4.5.6/crates/gateway"');
    expect(html).toContain('from the charter that platform 4.5.6 is built against');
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
    expect(html).toContain('is 2 libraries. None of them is a program that runs yet.');
    const [first, ...rest] = sample.crates;
    if (!first) throw new Error('no crates');
    const running = renderReference({ ...sample, crates: [{ ...first, program: true }, ...rest] });
    expect(running).not.toContain('None of them is a program');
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

  it('refuses a case whose action no policy covers', () => {
    const stray = [
      ...cases,
      { name: 'stray', action: 'stray', permitted: 'deny', autonomous: 'deny' },
    ];
    const policies = { ...sample.policies, cases: JSON.stringify(stray) };
    expect(() => renderReference({ ...sample, policies })).toThrow(/stray is not in the schema/);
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
    const read = sources(vendor);
    expect(read.charter).toBe(enforced);
    expect(read.shownCharter).toBe(charter);
    expect([read.charterVersion, read.platformVersion]).toEqual(['6.0.0', '7.0.0']);
    expect(read.crates.map((c) => [c.name, c.program])).toEqual([['gateway', true]]);
    const out = renderReference(read);
    expect(out).toContain('An agent may found subordinate agents.');
    expect(out).toContain('blob/v6.0.0/CHARTER.md">3.2</a>');
  });
});

describe('the fetched releases', () => {
  const fetched = sources();
  const page = renderReference(fetched);

  it('render with every case and every policy they hold', () => {
    const held = parseCases(fetched.policies.cases);
    expect(
      page
        .match(/<ul class="cases">[\s\S]*?<\/ul>/g)
        ?.join('')
        .match(/<li>/g),
    ).toHaveLength(held.length);
    for (const p of [
      ...parsePolicies(fetched.policies.permitted, 'permitted'),
      ...parsePolicies(fetched.policies.autonomous, 'autonomous'),
    ])
      expect(page).toContain(`<code>${p.id}</code>`);
    for (const crate of fetched.crates) expect(page).toContain(`>${crate.name}</text>`);
  });
});
