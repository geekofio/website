import { describe, expect, it } from 'vitest';
import { callPath, callSvg, type Crate } from './platform';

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

  it('reads endings joined with a comma before or, and escapes them', () => {
    const doc = '//! Every call an agent makes is checked, and then kept, held <here>, or dropped.';
    expect(callPath([crate('service', [], doc)])?.ends).toEqual([
      'kept',
      'held &lt;here&gt;',
      'dropped',
    ]);
  });

  it('refuses a service library that no longer says how a call is handled', () => {
    expect(() => callPath(crates)).toThrow(/no longer says/);
  });
});
