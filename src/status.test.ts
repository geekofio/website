import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseStatus, testLine, type Status } from './status';

const fixture = readFileSync('tests/fixtures/sources/platform/conformance/status.json', 'utf8');

function changed(change: (s: Status) => unknown): string {
  const status = JSON.parse(fixture) as Status;
  change(status);
  return JSON.stringify(status);
}

type Loose = Record<string, unknown>;

describe('parseStatus', () => {
  it('reads the fixture, which holds all three statuses', () => {
    const status = parseStatus(fixture);
    expect(new Set(status.safeguards.map((s) => s.status))).toEqual(
      new Set(['enforced', 'partly', 'not-yet']),
    );
    expect(status.floors.map((f) => f.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(status.example.steps[0]?.test).toBeNull();
  });

  it('puts floors in order whatever order the file has them in', () => {
    const status = parseStatus(changed((s) => s.floors.reverse()));
    expect(status.floors[0]?.number).toBe(1);
  });

  it.each<[string, (s: Status) => unknown, RegExp]>([
    ['a missing part', (s) => delete (s as Partial<Status>).gaps, /lacks "gaps"/],
    ['a key the format lacks', (s) => ((s as unknown as Loose).extra = 1), /"extra"/],
    [
      'a safeguard without a summary',
      (s) => delete (s.safeguards[0] as unknown as Loose).summary,
      /lacks "summary"/,
    ],
    ['a safeguard left out', (s) => s.safeguards.pop(), /in that order/],
    ['safeguards out of order', (s) => s.safeguards.reverse(), /in that order/],
    ['an unknown id', (s) => ((s.safeguards[0] as unknown as Loose).id = 'other'), /not one of/],
    ['an unknown status', (s) => ((s.safeguards[0] as unknown as Loose).status = 'yes'), /status/],
    ['an empty sentence', (s) => s.gaps.push(' '), /not a sentence/],
    ['a list that is not one', (s) => ((s as unknown as Loose).gaps = 'x'), /not a list/],
    [
      'enforced with something missing',
      (s) => s.safeguards[1]?.missing.push('x.'),
      /nothing missing/,
    ],
    ['enforced without a case', (s) => s.safeguards[1]?.cases.splice(0), /needs a case/],
    ['partly with nothing missing', (s) => s.safeguards[0]?.missing.splice(0), /something missing/],
    ['partly without a case', (s) => s.safeguards[0]?.cases.splice(0), /needs a case/],
    [
      'not-yet with a case',
      (s) => s.safeguards[5]?.cases.push({ says: 'x.', test: 'a.rs::b' }),
      /and no case/,
    ],
    [
      'not-yet with nothing missing',
      (s) => s.safeguards[5]?.missing.splice(0),
      /needs something missing/,
    ],
    ['a floor twice', (s) => Object.assign(s.floors[1] as object, { number: 1 }), /once each/],
    ['a floor left out', (s) => s.floors.pop(), /once each/],
    [
      'a floor status',
      (s) => Object.assign(s.floors[0] as object, { status: 'yes' }),
      /not one of/,
    ],
    [
      'a floor number',
      (s) => Object.assign(s.floors[0] as object, { number: '1' }),
      /whole number/,
    ],
    ['no steps', (s) => s.example.steps.splice(0), /is empty/],
    [
      'a step without a test key',
      (s) => delete (s.example.steps[0] as unknown as Loose).test,
      /lacks "test"/,
    ],
    [
      'a step on no safeguard',
      (s) => Object.assign(s.example.steps[0] as object, { safeguard: 'x' }),
      /not one of/,
    ],
  ])('refuses %s', (_, change, said) => {
    expect(() => parseStatus(changed(change))).toThrow(said);
  });

  it.each([
    'tests/a.rs',
    '../a.rs::b',
    '/etc/a.rs::b',
    'a//b.rs::c',
    'a.ts::b',
    'a.rs::b::c',
    'a.rs::b c',
  ])('refuses the test name %s', (name) => {
    const bad = changed((s) => Object.assign(s.safeguards[0]?.cases[0] as object, { test: name }));
    expect(() => parseStatus(bad)).toThrow(/path::function/);
  });

  it('refuses what is not an object', () => {
    expect(() => parseStatus('[]')).toThrow(/not an object/);
    expect(() => parseStatus('{')).toThrow();
  });
});

describe('testLine', () => {
  const read = (source: string) => (): string => source;

  it.each([
    '#[test]\nfn it_holds() {}',
    '#[tokio::test]\nasync fn it_holds() {}',
    '#[tokio::test(flavor = "multi_thread")]\nasync fn it_holds() {}',
    '#[sqlx::test(migrations = false)]\nasync fn it_holds(p: P) {}',
    '#[test]\n#[should_panic(expected = "a [b]")]\nfn it_holds() {}',
    '#[test]\n// why\npub(crate) fn it_holds() {}',
    '    #[test]\n    fn it_holds<T>() {}',
    '#[cfg(test)]\nmod tests {\n    #[test]\n    fn it_holds() {}\n}',
    '#![cfg_attr(not(test), deny(x))]\n#[test]\nfn it_holds() {}',
    '#[cfg(unix)]\nmod other {}\n#[test]\nfn it_holds() {}',
    '#[ignore]\n#[test]\nfn other() {}\n#[test]\nfn it_holds() {}',
    "const S: &str = \"/* {\";\nconst C: char = '{';\n#[test]\nfn it_holds<'a>() {}",
    'mod a {\n    #[cfg(unix)]\n    fn x() {}\n}\n#[test]\nfn it_holds() {}',
    "const P: [char; 2] = ['\\'', '{'];\n#[test]\nfn it_holds() {}",
    "const B: [u8; 2] = [b'\\'', b'\\\\'];\nconst U: char = '\\u{7B}';\n#[test]\nfn it_holds() {}",
  ])('finds the test in %j', (source) => {
    const line = source.split('\n').findLastIndex((l) => l.includes('fn it_holds')) + 1;
    expect(testLine('a.rs::it_holds', read(source))).toBe(line);
  });

  it.each([
    'fn it_holds() {}',
    '#[test]\nfn other() {}\nfn it_holds() {}',
    '#[test]\nfn it_holds_too() {}',
    '// #[test]\nfn it_holds() {}',
    '#[test]\n// fn it_holds() {}\nfn other() {}',
    '#[cfg(test)]\nfn it_holds() {}',
    '/* #[test]\nfn it_holds() {} */',
    '/* a /* nested */\n#[test]\nfn it_holds() {} */',
    'const S: &str = r#"\n#[test]\nfn it_holds() {}\n"#;',
    '#[test]\n#[ignore]\nfn it_holds() {}',
    '#[ignore = "slow"]\n#[test]\nfn it_holds() {}',
    '#[test]\n#[cfg_attr(miri, ignore)]\nfn it_holds() {}',
    '#[cfg(feature = "x")]\n#[test]\nfn it_holds() {}',
    '#[test]\n#[cfg(all(test, unix))]\nfn it_holds() {}',
    '#[cfg(unix)]\nmod tests {\n    mod inner {\n        #[test]\n        fn it_holds() {}\n    }\n}',
    '#![cfg(feature = "x")]\n#[test]\nfn it_holds() {}',
    "#[cfg(unix)]\nmod m {\n    const P: [char; 2] = ['\\'','}'];\n    #[test]\n    fn it_holds() {}\n}",
  ])('refuses %j', (source) => {
    expect(() => testLine('a.rs::it_holds', read(source))).toThrow(/no test function it_holds/);
  });

  it('refuses a file that is not there', () => {
    expect(() => testLine('a.rs::b', () => undefined)).toThrow(/no file a\.rs/);
  });
});
