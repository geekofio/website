import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { Sources } from './reference.ts';

const CHARTER = 'vendor/charter';
const PLATFORM = 'vendor/platform';
// The reference page shows the charter the pinned platform is built against.
const ENFORCED = `${PLATFORM}/charter`;

function read(path: string): string {
  return readFileSync(path, 'utf8');
}

function version(repo: string): string {
  const manifest = JSON.parse(read(`${repo}/.release-please-manifest.json`)) as Record<
    string,
    string
  >;
  const found = manifest['.'];
  if (!found) throw new Error(`${repo} does not record its version`);
  return found;
}

export function charterText(): string {
  return read(`${CHARTER}/CHARTER.md`);
}

export function sources(): Sources {
  const crates = readdirSync(`${PLATFORM}/crates`, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => {
      const dir = `${PLATFORM}/crates/${name}`;
      const manifest = read(`${dir}/Cargo.toml`);
      return {
        name,
        manifest,
        lib: read(`${dir}/src/lib.rs`),
        program: existsSync(`${dir}/src/main.rs`) || manifest.includes('[[bin]]'),
      };
    });
  return {
    charter: read(`${ENFORCED}/CHARTER.md`),
    charterVersion: version(ENFORCED),
    platformVersion: version(PLATFORM),
    policies: {
      permitted: read(`${ENFORCED}/policies/permitted.cedar`),
      autonomous: read(`${ENFORCED}/policies/autonomous.cedar`),
      schema: read(`${ENFORCED}/policies/schema.cedarschema`),
      cases: read(`${ENFORCED}/policies/tests/cases.json`),
    },
    crates,
  };
}
