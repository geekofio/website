export type Outcome = 'allowed' | 'waits' | 'refused';

export const OUTCOMES: readonly Outcome[] = ['allowed', 'waits', 'refused'];

export interface Case {
  name: string;
  action: string;
  outcome: Outcome;
}

export interface Policy {
  id: string;
  note: string;
  sections: string[];
  source: string;
  set: 'permitted' | 'autonomous';
}

export interface PolicyFiles {
  permitted: string;
  autonomous: string;
  schema: string;
  cases: string;
}

function decision(value: unknown, name: string): boolean {
  if (value === 'allow') return true;
  if (value === 'deny') return false;
  throw new Error(`case "${name}" has a decision that is neither allow nor deny`);
}

export function parseCases(json: string): Case[] {
  const rows = JSON.parse(json) as unknown;
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('the charter has no test cases');
  return rows.map((row: Record<string, unknown>) => {
    const { name, action } = row;
    if (typeof name !== 'string' || typeof action !== 'string')
      throw new Error('a test case lacks a name or an action');
    const permitted = decision(row.permitted, name);
    const autonomous = decision(row.autonomous, name);
    if (autonomous && !permitted)
      throw new Error(`case "${name}" may happen without a person yet may not happen at all`);
    return { name, action, outcome: !permitted ? 'refused' : autonomous ? 'allowed' : 'waits' };
  });
}

export function parsePolicies(text: string, set: Policy['set']): Policy[] {
  const found = [...text.matchAll(/^\/\/ (Charter [^\n]+)\n@id\("([^"]+)"\)\n([\s\S]*?;)$/gm)].map(
    ([, note = '', id = '', source = '']) => {
      const sections = note.match(/\d+\.\d+/g);
      if (!sections) throw new Error(`policy ${id} names no charter section`);
      const open = (source.match(/[({]/g) ?? []).length;
      if (open !== (source.match(/[)}]/g) ?? []).length)
        throw new Error(`policy ${id} could not be read to its end`);
      return { id, note, sections, source, set };
    },
  );
  const declared = text.match(/^\s*(?:@\w+\([^)]*\)\s*)*(?:permit|forbid)\b/gm)?.length ?? 0;
  if (found.length === 0 || found.length !== declared)
    throw new Error(`${declared - found.length} ${set} policies lack a charter comment`);
  return found;
}

export function parseGroups(schema: string): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const [, name = '', list] of schema.matchAll(/^\s*action (\w+)(?: in \[([^\]]*)\])?/gm))
    groups.set(name, list ? list.split(',').map((g) => g.trim()) : []);
  if (groups.size === 0) throw new Error('the schema declares no actions');
  return groups;
}

// The policy that names an action decides its section; failing that, one that names its group.
export function sectionOf(
  action: string,
  policies: Policy[],
  groups: Map<string, string[]>,
): string {
  const own = groups.get(action);
  if (!own) throw new Error(`action ${action} is not in the schema`);
  for (const name of [action, ...own]) {
    const policy = policies.find((p) => p.source.includes(`Action::"${name}"`));
    if (policy?.sections[0]) return policy.sections[0];
  }
  throw new Error(`no policy names action ${action}`);
}
