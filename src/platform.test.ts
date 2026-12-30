import { describe, expect, it } from 'vitest';
import { callPath, callSvg, type Crate } from './platform';

function crate(name: string, doc = `//! Does ${name} things. More detail.`): Crate {
  return { name, lib: `${doc}\n\n#![forbid(unsafe_code)]\n`, program: false, serves: false };
}

const crates = [crate('gateway'), crate('audit'), crate('store'), crate('service'), crate('fetch')];

describe('callPath', () => {
  const said =
    "//! The gateway's decision pipeline. Every call an agent makes is decided, logged, and then\n//! permitted, held for the steward or refused. Nothing is carried out here.";

  it('is absent while there is no service library', () => {
    expect(callPath(crates.filter((c) => c.name !== 'service'))).toBeUndefined();
  });

  it('reads the steps and the endings from the service library', () => {
    const path = callPath([crate('service', said)]);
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
    expect(callPath([crate('service', doc)])?.ends).toEqual([
      'kept',
      'held &lt;here&gt;',
      'dropped',
    ]);
  });

  it('leaves the path out once the service library says it another way', () => {
    expect(callPath(crates)).toBeUndefined();
  });
});

describe('a crate with no library', () => {
  it('draws no path for a service that is only a program', () => {
    const bare = { ...crate('service'), lib: undefined, program: true };
    expect(callPath([bare])).toBeUndefined();
  });
});
