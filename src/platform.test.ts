import { describe, expect, it } from 'vitest';
import { callPath, callSvg, mapSvg, parts, type Crate } from './platform';

function crate(name: string, deps: string[], doc = `//! Does ${name} things. More detail.`): Crate {
  const lines = deps.map((d) =>
    d.startsWith('geekofio-') ? `${d} = { path = "../x", version = "0.1.0" }` : `${d} = "1"`,
  );
  return {
    name,
    manifest: `[package]\nname = "geekofio-${name}"\n\n[dependencies]\n${lines.join('\n')}\n\n[dev-dependencies]\ngeekofio-ghost = "1"\n`,
    lib: `${doc}\n\n#![forbid(unsafe_code)]\n`,
    program: false,
  };
}

const crates = [
  crate('gateway', ['cedar-policy']),
  crate('audit', ['geekofio-gateway']),
  crate('store', ['geekofio-audit', 'geekofio-gateway', 'sqlx']),
  crate('service', ['geekofio-audit', 'geekofio-gateway', 'geekofio-store', 'sqlx']),
  crate('fetch', ['hyper']),
];

describe('parts', () => {
  const list = parts(crates);
  const part = (name: string) => list.find((p) => p.name === name);

  it('ranks each library above what it builds on', () => {
    expect(list.map((p) => [p.name, p.rank])).toEqual([
      ['service', 3],
      ['store', 2],
      ['audit', 1],
      ['gateway', 0],
      ['fetch', 0],
    ]);
  });

  it('keeps only the arrows that another path does not already imply', () => {
    expect(part('service')?.direct).toEqual(['store']);
    expect(part('store')?.direct).toEqual(['audit']);
  });

  it('ignores development dependencies', () => {
    expect(list.every((p) => !p.uses.includes('ghost'))).toBe(true);
  });

  it('shows something outside once, on the lowest library that uses it', () => {
    expect(part('store')?.outside).toEqual(['PostgreSQL']);
    expect(part('service')?.outside).toEqual([]);
  });

  it('takes the first sentence of the library documentation', () => {
    expect(part('audit')?.summary).toBe('Does audit things.');
  });

  it('refuses a library that does not say what it is', () => {
    expect(() => parts([crate('mute', [], '#![forbid(unsafe_code)]')])).toThrow(/does not say/);
  });

  it('refuses a library that builds on one that is not there', () => {
    expect(() => parts([crate('lost', ['geekofio-nowhere'])])).toThrow(/unknown nowhere/);
  });
});

describe('mapSvg', () => {
  const svg = mapSvg(parts(crates));

  it('draws every library, every kept arrow and what sits outside', () => {
    for (const name of ['service', 'store', 'audit', 'gateway', 'fetch'])
      expect(svg).toContain(`>${name}</text>`);
    expect(svg.match(/class="line"/g)).toHaveLength(3);
    expect(svg).toContain('>PostgreSQL</text>');
    expect(svg).toContain('>public web pages</text>');
  });

  it('carries no inline style', () => {
    expect(svg).not.toContain('style=');
  });
});

describe('callPath', () => {
  const said =
    "//! The gateway's decision pipeline. Every call an agent makes is decided, logged, and then\n//! permitted, held for the steward or refused. Nothing is carried out here.";

  it('is absent while there is no service library', () => {
    expect(callPath(crates.filter((c) => c.name !== 'service'))).toBeUndefined();
  });

  it('reads the steps and the endings from the service library', () => {
    const path = callPath([crate('service', [], said)]);
    expect(path).toEqual({
      steps: ['decided', 'logged'],
      ends: ['permitted', 'held for the steward', 'refused'],
    });
    const svg = callSvg(path as NonNullable<typeof path>);
    expect(svg).toContain('>decided</text>');
    expect(svg).toContain('held for<tspan');
  });

  it('refuses a service library that no longer says how a call is handled', () => {
    expect(() => callPath(crates)).toThrow(/no longer says/);
  });
});
