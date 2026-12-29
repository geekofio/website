import { describe, expect, it } from 'vitest';
import { parseCases, parsePolicies } from './policies';
import { renderReference } from './reference';
import { sources } from './sources';

const real = sources();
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
