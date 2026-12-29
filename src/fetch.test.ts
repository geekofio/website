import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { fetchSources, REPOS, type Fetch } from './fetch';

const sha = (c: string): string => c.repeat(40);

interface World {
  tags: Record<string, Record<string, string>>;
  manifest: Record<string, string>;
  builtAgainst: string;
  builtRecords: string;
  down: boolean;
  submoduleDown: boolean;
  cloneGives?: string;
}

let world: World;
let vendor: string;
let logged: string[];
let calls: string[];

function plant(dir: string, commit: string, version: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, '.git'), commit);
  writeFileSync(join(dir, '.release-please-manifest.json'), JSON.stringify({ '.': version }));
}

function git(args: string[]): string {
  calls.push(args.join(' '));
  if (args[0] === 'ls-remote') {
    if (world.down) throw new Error('could not resolve host');
    const name = args[2] === REPOS.charter ? 'charter' : 'platform';
    return Object.entries(world.tags[name] ?? {})
      .map(([tag, commit]) => `${commit}\trefs/tags/${tag}`)
      .join('\n');
  }
  if (args[0] === 'clone') {
    if (world.down) throw new Error('could not resolve host');
    const [tag = '', url, dir = ''] = args.slice(-3);
    const name = url === REPOS.charter ? 'charter' : 'platform';
    plant(dir, world.cloneGives ?? world.tags[name]?.[tag] ?? '', world.manifest[name] ?? '');
    return '';
  }
  if (args[2] === 'rev-parse') return readFileSync(join(args[1] ?? '', '.git'), 'utf8');
  if (args[2] === 'submodule') {
    if (world.submoduleDown) throw new Error('could not fetch the submodule');
    plant(join(args[1] ?? '', 'charter'), world.builtAgainst, world.builtRecords);
    writeFileSync(join(args[1] ?? '', 'charter/CHARTER.md'), '# charter');
    return '';
  }
  throw new Error(`unexpected git ${args.join(' ')}`);
}

function run(over: Partial<Fetch> = {}): ReturnType<typeof fetchSources> {
  return fetchSources({
    git,
    env: {},
    vendor,
    config: { charter: 'latest', platform: 'latest' },
    print: false,
    log: (m) => logged.push(m),
    ...over,
  });
}

const at = (name: string): string => readFileSync(join(vendor, name, '.git'), 'utf8');

beforeEach(() => {
  vendor = join(mkdtempSync(join(tmpdir(), 'fetch-')), 'vendor');
  logged = [];
  calls = [];
  world = {
    tags: {
      charter: { 'v0.1.0': sha('1'), 'v0.2.0': sha('2') },
      platform: { 'v0.1.0': sha('a'), 'v0.2.0': sha('b') },
    },
    manifest: { charter: '0.2.0', platform: '0.2.0' },
    builtAgainst: sha('2'),
    builtRecords: '0.2.0',
    down: false,
    submoduleDown: false,
  };
});

describe('fetchSources', () => {
  it('fetches the newest release of each and says which', () => {
    expect(run()).toEqual({ charter: '0.2.0', platform: '0.2.0' });
    expect([at('charter'), at('platform'), at('platform/charter')]).toEqual([
      sha('2'),
      sha('b'),
      sha('2'),
    ]);
    expect(logged).toEqual(['charter v0.2.0', 'platform v0.2.0']);
    expect(existsSync(join(vendor, '.fetching-platform'))).toBe(false);
  });

  it('does not fetch again what it already holds', () => {
    run();
    calls = [];
    run();
    expect(calls.filter((c) => c.startsWith('clone'))).toEqual([]);
  });

  it('moves to a newer release when one appears', () => {
    run();
    world.tags.platform = { ...world.tags.platform, 'v0.3.0': sha('c') };
    world.manifest.platform = '0.3.0';
    expect(run()).toEqual({ charter: '0.2.0', platform: '0.3.0' });
    expect(at('platform')).toBe(sha('c'));
  });

  it('holds a release back when sources.json names it', () => {
    world.manifest.platform = '0.1.0';
    expect(run({ config: { charter: 'latest', platform: 'v0.1.0' } })).toEqual({
      charter: '0.2.0',
      platform: '0.1.0',
    });
    expect(at('platform')).toBe(sha('a'));
  });

  it('only names the versions when asked to print, and fetches nothing', () => {
    expect(run({ print: true })).toEqual({ charter: '0.2.0', platform: '0.2.0' });
    expect(existsSync(vendor)).toBe(false);
  });

  it('does nothing once frozen, even when a newer release is out', () => {
    run();
    world.tags.platform = { ...world.tags.platform, 'v0.3.0': sha('c') };
    calls = [];
    expect(run({ env: { SOURCES_FROZEN: '1' } })).toBeUndefined();
    expect(calls).toEqual([]);
    expect(at('platform')).toBe(sha('b'));
  });

  it('still fetches when frozen but nothing is there yet', () => {
    expect(run({ env: { SOURCES_FROZEN: '1' } })).toEqual({ charter: '0.2.0', platform: '0.2.0' });
  });

  it('refuses a tag that moved while it was fetched', () => {
    world.cloneGives = sha('9');
    expect(() => run()).toThrow(/charter v0\.2\.0 moved/);
    expect(existsSync(join(vendor, 'charter'))).toBe(false);
    expect(existsSync(join(vendor, '.fetching-charter'))).toBe(false);
  });

  it('refuses a release whose recorded version is not its tag', () => {
    world.manifest.platform = '0.1.9';
    expect(() => run()).toThrow(/platform is at v0\.2\.0 and records v0\.1\.9/);
    expect(existsSync(join(vendor, 'platform'))).toBe(false);
  });

  it('refuses a platform built against a charter commit that is not a release', () => {
    world.builtAgainst = sha('7');
    expect(() => run()).toThrow(/not a release/);
    world.builtAgainst = sha('1');
    expect(() => run()).toThrow(/not a release/);
    expect(existsSync(join(vendor, 'platform'))).toBe(false);
  });

  it('keeps what it holds when the network fails outside CI', () => {
    run();
    world.down = true;
    expect(run()).toBeUndefined();
    expect(logged.at(-1)).toMatch(/keeping the sources already in .*could not resolve host/);
    expect(at('platform')).toBe(sha('b'));
  });

  it('keeps the old copy when a newer one cannot be fetched whole', () => {
    run();
    world.tags.platform = { ...world.tags.platform, 'v0.3.0': sha('c') };
    world.manifest.platform = '0.3.0';
    world.submoduleDown = true;
    expect(run()).toBeUndefined();
    expect([at('platform'), at('platform/charter')]).toEqual([sha('b'), sha('2')]);
    expect(existsSync(join(vendor, '.fetching-platform'))).toBe(false);
  });

  it('fails in CI, with nothing fetched yet, or when printing', () => {
    expect(() => run({ print: true, config: { charter: 'main', platform: 'latest' } })).toThrow(
      /sources\.json/,
    );
    world.down = true;
    expect(() => run()).toThrow(/could not resolve host/);
    world.down = false;
    run();
    world.down = true;
    expect(() => run({ env: { CI: 'true' } })).toThrow(/could not resolve host/);
    expect(() => run({ print: true })).toThrow(/could not resolve host/);
  });
});
