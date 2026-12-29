import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { choose, releases, wanted, type Release } from '../src/releases.ts';

const REPOS = {
  charter: 'https://github.com/geekofio/charter.git',
  platform: 'https://github.com/geekofio/platform.git',
} as const;
type Name = keyof typeof REPOS;
const NAMES = Object.keys(REPOS) as Name[];

function git(args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function recorded(dir: string): string {
  const manifest = JSON.parse(
    readFileSync(`${dir}/.release-please-manifest.json`, 'utf8'),
  ) as Record<string, string>;
  return `v${manifest['.']}`;
}

function head(dir: string): string | undefined {
  return existsSync(`${dir}/.git`) ? git(['-C', dir, 'rev-parse', 'HEAD']) : undefined;
}

const fetched = NAMES.every((name) => existsSync(`vendor/${name}/.git`));
if (process.env.SOURCES_FROZEN && fetched) process.exit(0);

const config = JSON.parse(readFileSync('sources.json', 'utf8')) as unknown;
const listed = {} as Record<Name, Release[]>;
const chosen = {} as Record<Name, Release>;
try {
  for (const name of NAMES) {
    listed[name] = releases(git(['ls-remote', '--tags', REPOS[name]]));
    chosen[name] = choose(wanted(config, name), listed[name]);
  }
} catch (error) {
  if (process.env.CI || !fetched || process.argv.includes('--print')) throw error;
  console.warn(`keeping the sources already in vendor/: ${(error as Error).message}`);
  process.exit(0);
}

if (process.argv.includes('--print')) {
  const versions = NAMES.map((name) => [name, chosen[name].tag.slice(1)]);
  console.log(JSON.stringify(Object.fromEntries(versions)));
  process.exit(0);
}

for (const name of NAMES) {
  const dir = `vendor/${name}`;
  const { tag, commit } = chosen[name];
  if (head(dir) !== commit) {
    rmSync(dir, { recursive: true, force: true });
    git([
      '-c',
      'advice.detachedHead=false',
      'clone',
      '--quiet',
      '--depth',
      '1',
      '--branch',
      tag,
      REPOS[name],
      dir,
    ]);
  }
  if (head(dir) !== commit) throw new Error(`${name} ${tag} moved while it was being fetched`);
  if (recorded(dir) !== tag) throw new Error(`${name} is at ${tag} and records ${recorded(dir)}`);
  console.log(`${name} ${tag}`);
}

// The reference page shows the charter the platform is built against, which must be a release too.
const enforced = 'vendor/platform/charter';
git([
  '-C',
  'vendor/platform',
  'submodule',
  'update',
  '--init',
  '--depth',
  '1',
  '--quiet',
  'charter',
]);
const built = listed.charter.find((r) => r.commit === head(enforced));
if (!built || recorded(enforced) !== built.tag)
  throw new Error('the platform is built against a charter that is not a release');
console.log(`platform is built against charter ${built.tag}`);
