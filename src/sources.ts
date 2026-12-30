import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { Sources } from './reference.ts';
import { wanted } from './releases.ts';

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

export function isProgram(dir: string, manifest: string): boolean {
  return (
    existsSync(`${dir}/src/main.rs`) ||
    existsSync(`${dir}/src/bin`) ||
    /^\[\[bin\]\]/m.test(manifest)
  );
}

export function isGateway(name: string, manifest: string): boolean {
  const needs = /^\[dependencies\]$([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(manifest)?.[1] ?? '';
  return (
    name === 'service' ||
    /\bgeekofio-service\b/.test(needs) ||
    /^\[dependencies\.geekofio-service\]/m.test(manifest)
  );
}

export function versions(vendor = 'vendor'): Record<string, string> {
  return {
    charter: version(`${vendor}/charter`),
    platform: version(`${vendor}/platform`),
  };
}

export function charterText(vendor = 'vendor'): string {
  return read(`${vendor}/charter/CHARTER.md`);
}

// sources.json says what was fetched into vendor/, and nothing about any other tree.
export function sources(
  vendor = 'vendor',
  config: unknown = vendor === 'vendor' ? JSON.parse(read('sources.json')) : undefined,
): Sources {
  const PLATFORM = `${vendor}/platform`;
  // The enforcement page shows the charter the pinned platform is built against.
  const ENFORCED = `${PLATFORM}/charter`;
  const crates = readdirSync(`${PLATFORM}/crates`, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => {
      const dir = `${PLATFORM}/crates/${name}`;
      const manifest = read(`${dir}/Cargo.toml`);
      const program = isProgram(dir, manifest);
      return {
        name,
        lib: existsSync(`${dir}/src/lib.rs`) ? read(`${dir}/src/lib.rs`) : undefined,
        program,
        serves: program && isGateway(name, manifest),
      };
    });
  const platformFile = (path: string): string | undefined =>
    existsSync(`${PLATFORM}/${path}`) ? read(`${PLATFORM}/${path}`) : undefined;
  return {
    charter: read(`${ENFORCED}/CHARTER.md`),
    shownCharter: charterText(vendor),
    charterVersion: version(ENFORCED),
    shownCharterVersion: version(`${vendor}/charter`),
    platformVersion: version(PLATFORM),
    platformHeld: config !== undefined && wanted(config, 'platform') !== 'latest',
    status: platformFile('conformance/status.json'),
    platformFile,
    policies: {
      permitted: read(`${ENFORCED}/policies/permitted.cedar`),
      autonomous: read(`${ENFORCED}/policies/autonomous.cedar`),
      schema: read(`${ENFORCED}/policies/schema.cedarschema`),
      cases: read(`${ENFORCED}/policies/tests/cases.json`),
    },
    crates,
  };
}
