import { describe, expect, it } from 'vitest';
import { parseCases, parsePolicies } from './policies';
import { renderReference } from './reference';
import { isProgram, sources } from './sources';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const pinned = sources();
// The two charter pins may differ; these tests fix them equal and vary them on purpose.
const real = { ...pinned, shownCharter: pinned.charter };
const html = renderReference(real);

describe('renderReference, from the pinned charter and platform', () => {
  it('shows each section a policy enforces, in charter order', () => {
    const ids = [...html.matchAll(/<section class="clause" id="([^"]+)"/g)].map(([, id]) => id);
    expect(ids).toEqual(['section-3.2', 'section-3.3', 'section-3.8', 'built']);
  });

  it('carries the charter text of a section word for word', () => {
    expect(html).toContain(
      'An agent may create, fund and retire subordinate agents. Each agent has a parent, a budget, a scope and an expiry.',
    );
  });

  it('lists every test case once', () => {
    const cases = parseCases(real.policies.cases);
    expect(
      html
        .match(/<ul class="cases">[\s\S]*?<\/ul>/g)
        ?.join('')
        .match(/<li>/g),
    ).toHaveLength(cases.length);
  });

  it('shows the source of every policy', () => {
    const all = [
      ...parsePolicies(real.policies.permitted, 'permitted'),
      ...parsePolicies(real.policies.autonomous, 'autonomous'),
    ];
    for (const p of all) {
      expect(html).toContain(`<code>${p.id}</code>`);
      expect(html).toContain(
        p.source.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
      );
    }
  });

  it('labels each table cell with its column for narrow screens', () => {
    expect(html).toContain('<td data-label="Tier">Free</td>');
    expect(html).toContain('<td data-label="Handling">Refused and flagged</td>');
  });

  it('puts each case under its section with the mark for its outcome', () => {
    const part = (id: string): string =>
      html.split(`id="section-${id}"`)[1]?.split('<section')[0] ?? '';
    const allowed = '<circle class="fill" cx="6" cy="6" r="4.5"/></svg> ';
    const waits = '<circle class="fill" cx="6" cy="6" r="1.7"/></svg> ';
    const refused = '<path class="ring" d="M2.8 9.2 9.2 2.8"/></svg> ';
    expect(part('3.3')).toContain(`${allowed}Read public page</li>`);
    expect(part('3.3')).toContain(`${waits}Publish export</li>`);
    expect(part('3.3')).toContain(`${refused}Make real payment</li>`);
    expect(part('3.2')).toContain(`${waits}Subordinate above approval budget</li>`);
    expect(part('3.8')).toContain(`${refused}Amend layer 1 as orchestrator</li>`);
    expect(part('3.3')).toContain('7 allowed · 2 wait for a person · 6 refused');
    expect(part('3.3')).not.toContain('Amend layer');
  });

  it('says which set each policy belongs to', () => {
    expect(html).toMatch(/<code>permit-free<\/code>[^]*?free tier · both sets<\/span>/);
    expect(html).toMatch(
      /<code>permit-approval<\/code>[^]*?approval tier · may happen at all<\/span>/,
    );
    expect(html).toMatch(
      /<code>permit-small-funding<\/code>[^]*?both budgets · may happen without a person<\/span>/,
    );
  });

  it('links a section to the charter page while both show the same text', () => {
    expect(html).toContain('<a class="num" href="/charter#3.8">3.8</a>');
    const moved = renderReference({
      ...real,
      shownCharter: real.shownCharter.replace(
        'An agent may create, fund',
        'An agent may make, fund',
      ),
    });
    expect(moved).toContain(
      `<a class="num" href="https://github.com/geekofio/charter/blob/v${real.charterVersion}/CHARTER.md">3.2</a>`,
    );
    expect(moved).toContain('<a class="num" href="/charter#3.8">3.8</a>');
  });

  it('labels a second table in a section with its own headings', () => {
    const charter = real.charter.replace(
      'Contact with outside parties stays forbidden',
      '| Other | Column |\n|---|---|\n| x | y |\n\nContact with outside parties stays forbidden',
    );
    const two = renderReference({ ...real, charter });
    expect(two).toContain('<td data-label="Other">x</td>');
    expect(two).toContain('<td data-label="Column">y</td>');
  });

  it('names the versions it is built from', () => {
    expect(html).toContain(`charter ${real.charterVersion}</a>`);
    expect(html).toContain(`platform ${real.platformVersion}</a>`);
    expect(html).toContain(`/tree/v${real.platformVersion}/crates/gateway"`);
  });

  it('carries no inline style, which the content security policy would drop', () => {
    expect(html).not.toContain('style=');
  });
});

describe('renderReference, when its sources change', () => {
  it('says nothing runs only while no library is a program', () => {
    expect(html).toContain('None of them is a program that runs yet.');
    const first = real.crates[0];
    if (!first) throw new Error('no crates');
    const running = renderReference({
      ...real,
      crates: [{ ...first, program: true }, ...real.crates.slice(1)],
    });
    expect(running).not.toContain('None of them is a program');
  });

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
    cpSync('vendor/charter/CHARTER.md', join(vendor, 'charter/CHARTER.md'), { recursive: true });
    cpSync('vendor/platform/crates', join(vendor, 'platform/crates'), { recursive: true });
    cpSync('vendor/platform/charter/policies', join(vendor, 'platform/charter/policies'), {
      recursive: true,
    });
    writeFileSync(join(vendor, 'platform/.release-please-manifest.json'), '{".":"7.0.0"}');
    writeFileSync(join(vendor, 'platform/charter/.release-please-manifest.json'), '{".":"6.0.0"}');
    const enforced = readFileSync('vendor/platform/charter/CHARTER.md', 'utf8').replace(
      'An agent may create, fund',
      'An agent may found, fund',
    );
    writeFileSync(join(vendor, 'platform/charter/CHARTER.md'), enforced);
    const read = sources(vendor);
    expect(read.charter).toBe(enforced);
    expect(read.shownCharter).not.toBe(enforced);
    expect([read.charterVersion, read.platformVersion]).toEqual(['6.0.0', '7.0.0']);
    const out = renderReference(read);
    expect(out).toContain('An agent may found, fund');
    expect(out).toContain('blob/v6.0.0/CHARTER.md">3.2</a>');
  });

  it('strips markup from a table heading used as a label', () => {
    const charter = real.charter.replace(
      '| Tier | Actions |',
      '| Tier | [Actions](https://example.com "x") |',
    );
    const out = renderReference({ ...real, charter });
    expect(out).toContain('<td data-label="Actions">Reading public pages');
  });

  it('refuses a policy whose second cited section the charter lacks', () => {
    const permitted = real.policies.permitted.replace(
      '// Charter 3.2 and 3.3, subordinates',
      '// Charter 3.2 and 7.7, subordinates',
    );
    expect(() => renderReference({ ...real, policies: { ...real.policies, permitted } })).toThrow(
      /permit-subordinate-within-budget cites charter section 7\.7/,
    );
  });

  it('names the licence of the policies it shows', () => {
    expect(html).toContain(
      `/blob/v${real.charterVersion}/policies/LICENSE">GNU Affero General Public License v3.0</a>`,
    );
  });

  it('orders sections by number, not as decimals', () => {
    const charter = real.charter.replace('### 3.9 ', '### 3.10 ');
    const permitted = real.policies.permitted.replace(
      '// Charter 3.8, layers 1',
      '// Charter 3.10, layers 1',
    );
    const out = renderReference({ ...real, charter, policies: { ...real.policies, permitted } });
    const ids = [...out.matchAll(/<section class="clause" id="section-([^"]+)"/g)].map(
      ([, id]) => id,
    );
    expect(ids).toEqual(['3.2', '3.3', '3.8', '3.10']);
  });

  it('refuses a policy that cites a section the charter lacks', () => {
    const policies = {
      ...real.policies,
      permitted: real.policies.permitted.replace(
        '// Charter 3.3, free tier',
        '// Charter 9.9, free tier',
      ),
    };
    expect(() => renderReference({ ...real, policies })).toThrow(
      /section 9\.9, which does not exist/,
    );
  });

  it('refuses a case whose action no policy covers', () => {
    const cases = JSON.parse(real.policies.cases) as Record<string, unknown>[];
    cases.push({ name: 'stray', action: 'stray', permitted: 'deny', autonomous: 'deny' });
    const policies = { ...real.policies, cases: JSON.stringify(cases) };
    expect(() => renderReference({ ...real, policies })).toThrow(/stray is not in the schema/);
  });
});
