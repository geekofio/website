export const SAFEGUARD_IDS = [
  'lease-and-stop',
  'forbidden-actions',
  'human-decisions',
  'record',
  'limits',
  'one-step',
] as const;
export type SafeguardId = (typeof SAFEGUARD_IDS)[number];

const STATES = ['enforced', 'partly', 'not-yet'] as const;
export type State = (typeof STATES)[number];

const CHECKS = ['software', 'human', 'neither'] as const;
export type Check = (typeof CHECKS)[number];

export interface Evidence {
  says: string;
  test: string;
}

export interface Safeguard {
  id: SafeguardId;
  status: State;
  does: string[];
  cases: Evidence[];
  missing: string[];
}

export interface Floor {
  number: number;
  status: Check;
  note: string;
}

export interface Step {
  says: string;
  safeguard: SafeguardId;
  test: string | null;
}

export interface Status {
  safeguards: Safeguard[];
  floors: Floor[];
  gaps: string[];
  example: { title: string; steps: Step[] };
}

function fail(where: string, what: string): never {
  throw new Error(`conformance/status.json: ${where} ${what}`);
}

function object(value: unknown, keys: string[], where: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    fail(where, 'is not an object');
  const found = value as Record<string, unknown>;
  for (const key of keys) if (!Object.hasOwn(found, key)) fail(where, `lacks "${key}"`);
  for (const key of Object.keys(found))
    if (!keys.includes(key)) fail(where, `has a key the format lacks, "${key}"`);
  return found;
}

function list<T>(value: unknown, where: string, item: (v: unknown, where: string) => T): T[] {
  if (!Array.isArray(value)) fail(where, 'is not a list');
  return value.map((v, i) => item(v, `${where}[${i}]`));
}

function text(value: unknown, where: string): string {
  if (typeof value !== 'string' || value.trim() === '') fail(where, 'is not a sentence');
  return value;
}

function one<T extends string>(value: unknown, allowed: readonly T[], where: string): T {
  if (!allowed.includes(value as T)) fail(where, `is not one of ${allowed.join(', ')}`);
  return value as T;
}

function test(value: unknown, where: string): string {
  const found = text(value, where);
  const [path = '', name = '', ...rest] = found.split('::');
  const inside = path.split('/').every((part) => /^[\w.-]+$/.test(part) && !/^\.+$/.test(part));
  if (!inside || !path.endsWith('.rs') || !/^\w+$/.test(name) || rest.length)
    fail(where, 'does not name a test as path::function');
  return found;
}

function safeguard(value: unknown, where: string): Safeguard {
  const row = object(value, ['id', 'status', 'does', 'cases', 'missing'], where);
  const found: Safeguard = {
    id: one(row.id, SAFEGUARD_IDS, `${where}.id`),
    status: one(row.status, STATES, `${where}.status`),
    does: list(row.does, `${where}.does`, text),
    cases: list(row.cases, `${where}.cases`, (v, at) => {
      const c = object(v, ['says', 'test'], at);
      return { says: text(c.says, `${at}.says`), test: test(c.test, `${at}.test`) };
    }),
    missing: list(row.missing, `${where}.missing`, text),
  };
  const { status, cases, missing } = found;
  if (status === 'enforced' && (!cases.length || missing.length))
    fail(where, 'is enforced, so it needs a case and nothing missing');
  if (status === 'partly' && (!cases.length || !missing.length))
    fail(where, 'is partly, so it needs a case and something missing');
  if (status === 'not-yet' && cases.length) fail(where, 'is not-yet, so it can have no case');
  return found;
}

export function parseStatus(json: string): Status {
  const root = object(JSON.parse(json), ['safeguards', 'floors', 'gaps', 'example'], 'the file');
  const safeguards = list(root.safeguards, 'safeguards', safeguard);
  if (safeguards.map((s) => s.id).join() !== SAFEGUARD_IDS.join())
    fail('safeguards', `must be ${SAFEGUARD_IDS.join(', ')}, in that order`);
  const floors = list(root.floors, 'floors', (v, at): Floor => {
    const row = object(v, ['number', 'status', 'note'], at);
    if (!Number.isInteger(row.number)) fail(`${at}.number`, 'is not a whole number');
    return {
      number: row.number as number,
      status: one(row.status, CHECKS, `${at}.status`),
      note: text(row.note, `${at}.note`),
    };
  }).sort((a, b) => a.number - b.number);
  if (floors.map((f) => f.number).join() !== '1,2,3,4,5,6,7,8,9,10')
    fail('floors', 'must number 1 to 10, once each');
  const example = object(root.example, ['title', 'steps'], 'example');
  const steps = list(example.steps, 'example.steps', (v, at): Step => {
    const row = object(v, ['says', 'safeguard', 'test'], at);
    return {
      says: text(row.says, `${at}.says`),
      safeguard: one(row.safeguard, SAFEGUARD_IDS, `${at}.safeguard`),
      test: row.test === null ? null : test(row.test, `${at}.test`),
    };
  });
  if (!steps.length) fail('example.steps', 'is empty');
  return {
    safeguards,
    floors,
    gaps: list(root.gaps, 'gaps', text),
    example: { title: text(example.title, 'example.title'), steps },
  };
}

const ARGUMENTS = String.raw`(?:\((?:[^()"]|"(?:[^"\\]|\\.)*"|\([^()]*\))*\))?`;
const ATTRIBUTE = String.raw`#\[(?:[^\[\]"]|"(?:[^"\\]|\\.)*"|\[[^\[\]]*\])*\]`;

function testAt(source: string, name: string): number | undefined {
  const found = new RegExp(
    String.raw`^[ \t]*#\[(?:test|tokio::test|sqlx::test)${ARGUMENTS}\]` +
      String.raw`(?:\s|//[^\n]*\n|${ATTRIBUTE})*?` +
      String.raw`(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+${name}\s*[(<]`,
    'm',
  ).exec(source);
  if (!found) return undefined;
  return source.slice(0, found.index + found[0].length).split('\n').length;
}

// The line of the function a case or step names, which must be a test in the platform.
export function testLine(ref: string, read: (path: string) => string | undefined): number {
  const [path = '', name = ''] = ref.split('::');
  const source = read(path);
  if (source === undefined) throw new Error(`the platform has no file ${path}, named by ${ref}`);
  const line = testAt(source, name);
  if (line === undefined) throw new Error(`${path} has no test function ${name}`);
  return line;
}
