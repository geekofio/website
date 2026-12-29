import { describe, expect, it } from 'vitest';
import { choose, newest, releases, wanted } from './releases';

const a = 'a'.repeat(40);
const b = 'b'.repeat(40);
const c = 'c'.repeat(40);
const d = 'd'.repeat(40);
const listing = [
  `${a}\trefs/tags/v0.2.0`,
  `${b}\trefs/tags/v0.10.0`,
  `${c}\trefs/tags/v0.10.0^{}`,
  `${d}\trefs/tags/v0.9.9`,
  `${d}\trefs/tags/geekofio-website-v9.0.0`,
  `${d}\trefs/tags/v1.0.0-rc.1`,
  `${d}\trefs/heads/v2.0.0`,
].join('\n');

describe('releases', () => {
  it('keeps release tags only, with the commit an annotated tag points at', () => {
    expect(releases(listing)).toEqual([
      { tag: 'v0.2.0', commit: a },
      { tag: 'v0.10.0', commit: c },
      { tag: 'v0.9.9', commit: d },
    ]);
  });

  it('keeps the peeled commit whichever line comes first', () => {
    const swapped = `${c}\trefs/tags/v1.0.0^{}\n${b}\trefs/tags/v1.0.0`;
    expect(releases(swapped)).toEqual([{ tag: 'v1.0.0', commit: c }]);
  });
});

describe('newest', () => {
  it('compares versions as numbers', () => {
    expect(newest(releases(listing)).tag).toBe('v0.10.0');
    expect(
      newest(releases(`${a}\trefs/tags/v1.2.9\n${b}\trefs/tags/v1.10.0\n${c}\trefs/tags/v1.9.9`))
        .tag,
    ).toBe('v1.10.0');
    expect(newest(releases(`${a}\trefs/tags/v2.0.0\n${b}\trefs/tags/v10.0.0`)).tag).toBe('v10.0.0');
    expect(newest(releases(`${a}\trefs/tags/v1.0.2\n${b}\trefs/tags/v1.0.10`)).tag).toBe('v1.0.10');
  });

  it('refuses an empty list', () => {
    expect(() => newest([])).toThrow(/no release/);
  });
});

describe('wanted and choose', () => {
  it('accepts latest or a release tag and nothing else', () => {
    expect(wanted({ charter: 'latest' }, 'charter')).toBe('latest');
    expect(wanted({ charter: 'v0.2.0' }, 'charter')).toBe('v0.2.0');
    for (const bad of ['main', 'v1', '--upload-pack=x', '', 7, undefined])
      expect(() => wanted({ charter: bad }, 'charter')).toThrow(/sources\.json/);
    expect(() => wanted(null, 'charter')).toThrow(/sources\.json/);
  });

  it('holds a release back when one is named', () => {
    expect(choose('v0.2.0', releases(listing))).toEqual({ tag: 'v0.2.0', commit: a });
    expect(choose('latest', releases(listing)).tag).toBe('v0.10.0');
    expect(() => choose('v7.0.0', releases(listing))).toThrow(/no release v7\.0\.0/);
  });
});
