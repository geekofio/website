import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { choose, releases, wanted, type Release } from './releases.ts';

export const REPOS = {
  charter: 'https://github.com/geekofio/charter.git',
  platform: 'https://github.com/geekofio/platform.git',
} as const;
type Name = keyof typeof REPOS;
const NAMES = Object.keys(REPOS) as Name[];

export interface Fetch {
  git(args: string[]): string;
  env: Record<string, string | undefined>;
  vendor: string;
  config: unknown;
  print: boolean;
  log(message: string): void;
}

function recorded(dir: string): string {
  const manifest = JSON.parse(
    readFileSync(`${dir}/.release-please-manifest.json`, 'utf8'),
  ) as Record<string, string>;
  return `v${manifest['.']}`;
}

// Returns the versions chosen, or nothing when it keeps what vendor/ already holds.
export function fetchSources(f: Fetch): Record<Name, string> | undefined {
  const head = (dir: string): string | undefined =>
    existsSync(`${dir}/.git`) ? f.git(['-C', dir, 'rev-parse', 'HEAD']) : undefined;
  const whole = (name: Name): boolean =>
    existsSync(`${f.vendor}/${name}/.git`) &&
    (name !== 'platform' || existsSync(`${f.vendor}/platform/charter/CHARTER.md`));
  const complete = NAMES.every(whole);
  if (f.env.SOURCES_FROZEN && complete && !f.print) return undefined;

  try {
    const listed = {} as Record<Name, Release[]>;
    const chosen = {} as Record<Name, Release>;
    for (const name of NAMES) {
      listed[name] = releases(f.git(['ls-remote', '--tags', REPOS[name]]));
      chosen[name] = choose(wanted(f.config, name), listed[name]);
    }
    const versions = Object.fromEntries(
      NAMES.map((name) => [name, chosen[name].tag.slice(1)]),
    ) as Record<Name, string>;
    if (f.print) return versions;

    for (const name of NAMES) {
      const dir = `${f.vendor}/${name}`;
      const { tag, commit } = chosen[name];
      if (whole(name) && head(dir) === commit) continue;
      const fresh = `${f.vendor}/.fetching-${name}`;
      rmSync(fresh, { recursive: true, force: true });
      mkdirSync(f.vendor, { recursive: true });
      try {
        f.git(['clone', '--quiet', '--depth', '1', '--branch', tag, REPOS[name], fresh]);
        if (head(fresh) !== commit) throw new Error(`${name} ${tag} moved while it was fetched`);
        if (recorded(fresh) !== tag)
          throw new Error(`${name} is at ${tag} and records ${recorded(fresh)}`);
        if (name === 'platform') {
          f.git([
            '-C',
            fresh,
            'submodule',
            'update',
            '--init',
            '--depth',
            '1',
            '--quiet',
            'charter',
          ]);
          const built = listed.charter.find((r) => r.commit === head(`${fresh}/charter`));
          if (!built || recorded(`${fresh}/charter`) !== built.tag)
            throw new Error('the platform is built against a charter that is not a release');
        }
      } catch (error) {
        rmSync(fresh, { recursive: true, force: true });
        throw error;
      }
      rmSync(dir, { recursive: true, force: true });
      renameSync(fresh, dir);
      f.log(`${name} ${tag}`);
    }
    return versions;
  } catch (error) {
    if (f.env.CI || !complete || f.print) throw error;
    f.log(`keeping the sources already in ${f.vendor}/: ${(error as Error).message}`);
    return undefined;
  }
}
