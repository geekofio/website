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

const NAME = String.raw`(?:(?:\w+::)*(?:\w+|"[^"]*"))`;
const NAMES = `${NAME}(?:\\s*,\\s*${NAME})*`;
const DECLARED = new RegExp(
  String.raw`(?<=^|[;{}]\s*)action\s+(${NAMES})(?:\s+in\s+(\[[^\]]*\]|${NAME}))?`,
  'gm',
);

function names(list: string): string[] {
  return [...list.matchAll(new RegExp(NAME, 'g'))].map(([found]) =>
    (found.split('::').pop() ?? '').replaceAll('"', ''),
  );
}

export function parseGroups(schema: string): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const [, declared = '', within = ''] of schema.replace(/\/\/.*$/gm, '').matchAll(DECLARED))
    for (const name of names(declared)) groups.set(name, names(within));
  if (groups.size === 0) throw new Error('the schema declares no actions');
  return groups;
}

// An action followed by every group it is in, directly or through another group.
export function lineage(action: string, groups: Map<string, string[]>): string[] {
  const found = new Set([action]);
  for (const name of found) for (const group of groups.get(name) ?? []) found.add(group);
  return [...found];
}

export function flagged(action: string, groups: Map<string, string[]>): boolean {
  return lineage(action, groups).includes('Forbidden');
}

// The policy that names an action decides its section; failing that, one that names its group.
export function sectionOf(
  action: string,
  policies: Policy[],
  groups: Map<string, string[]>,
): string | undefined {
  for (const name of lineage(action, groups)) {
    const policy = policies.find((p) => p.source.includes(`Action::"${name}"`));
    if (policy?.sections[0]) return policy.sections[0];
  }
  return undefined;
}
