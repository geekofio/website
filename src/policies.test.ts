import { describe, expect, it } from 'vitest';
import { parseCases, parseGroups, parsePolicies, sectionOf } from './policies';

const row = (permitted: string, autonomous: string): string =>
  JSON.stringify([{ name: 'n', action: 'a', permitted, autonomous }]);

const policies = `// Charter 3.3, free tier
@id("permit-free")
permit (principal, action in Geekofio::Action::"Free", resource);

// Charter 3.2 and 3.3, subordinates
@id("permit-subordinate")
permit (principal, action == Geekofio::Action::"createSubordinate", resource);

// Charter 3.8, amendments
@id("forbid-amending")
forbid (principal, action == Geekofio::Action::"proposeAmendment", resource)
when { context.layer < 3 };
`;

const schema = `namespace Geekofio {
  action Free;
  action readPublicPage in [Free] appliesTo {
  action proposeAmendment in [Free] appliesTo {
  action createSubordinate appliesTo {
  action orphan appliesTo {
}`;

describe('parseCases', () => {
  it('turns the two decisions into one of three outcomes', () => {
    expect(parseCases(row('allow', 'allow'))[0]?.outcome).toBe('allowed');
    expect(parseCases(row('allow', 'deny'))[0]?.outcome).toBe('waits');
    expect(parseCases(row('deny', 'deny'))[0]?.outcome).toBe('refused');
  });

  it('refuses a case that may happen alone yet not at all', () => {
    expect(() => parseCases(row('deny', 'allow'))).toThrow(/without a person/);
  });

  it('refuses a decision it does not know', () => {
    expect(() => parseCases(row('allow', 'maybe'))).toThrow(/neither allow nor deny/);
  });

  it('refuses an empty list', () => {
    expect(() => parseCases('[]')).toThrow(/no test cases/);
  });
});

describe('parsePolicies', () => {
  it('reads each policy with the sections it cites', () => {
    const found = parsePolicies(policies, 'permitted');
    expect(found.map((p) => p.id)).toEqual([
      'permit-free',
      'permit-subordinate',
      'forbid-amending',
    ]);
    expect(found[1]?.sections).toEqual(['3.2', '3.3']);
    expect(found[2]?.source).toContain('when { context.layer < 3 };');
  });

  it('refuses a policy with neither a comment nor an id', () => {
    const bare = `${policies}\nforbid (principal, action, resource);\n`;
    expect(() => parsePolicies(bare, 'autonomous')).toThrow(/1 autonomous policies lack/);
  });

  it('refuses a policy cut short by a comment that ends in a semicolon', () => {
    const cut = policies.replace(
      'when { context.layer < 3 };',
      'when {\n  // not yet;\n  context.layer < 3\n};',
    );
    expect(() => parsePolicies(cut, 'permitted')).toThrow(/forbid-amending could not be read/);
  });

  it('refuses a policy with no charter comment', () => {
    const bare = `${policies}\n@id("stray")\npermit (principal, action, resource);\n`;
    expect(() => parsePolicies(bare, 'permitted')).toThrow(/1 permitted policies lack/);
  });
});

describe('sectionOf', () => {
  const found = parsePolicies(policies, 'permitted');
  const groups = parseGroups(schema);

  it('uses the policy that names the action', () => {
    expect(sectionOf('createSubordinate', found, groups)).toBe('3.2');
    expect(sectionOf('proposeAmendment', found, groups)).toBe('3.8');
  });

  it('falls back to the policy that names the group', () => {
    expect(sectionOf('readPublicPage', found, groups)).toBe('3.3');
  });

  it('refuses an action no policy covers or the schema lacks', () => {
    expect(() => sectionOf('orphan', found, groups)).toThrow(/no policy names/);
    expect(() => sectionOf('missing', found, groups)).toThrow(/not in the schema/);
  });
});
