import { describe, expect, it } from 'vitest';
import { asOf, releaseDate } from './home.ts';

const minor = `# Changelog

## [0.3.0](https://github.com/octo-org/example/compare/v0.2.0...v0.3.0) (2027-01-05)

### Features

* something ([#1](https://github.com/octo-org/example/issues/1))

## [0.2.0](https://github.com/octo-org/example/compare/v0.1.0...v0.2.0) (2026-12-28)
`;
const first = '# Changelog\n\n## 0.1.0 (2026-12-09)\n';

describe('the date of the status statement', () => {
  it('is that of the latest release in a changelog', () => {
    expect(releaseDate(minor)).toBe('2027-01-05');
    expect(releaseDate(first)).toBe('2026-12-09');
    expect(releaseDate('### [0.2.1](https://example.com) (2026-12-29)\n')).toBe('2026-12-29');
  });

  it('is the newest across the sources, in either order', () => {
    const shown = '<time datetime="2027-01-05">5 January 2027</time>';
    expect(asOf([minor, first])).toBe(shown);
    expect(asOf([first, minor])).toBe(shown);
  });

  it('stops the build when a changelog gives none', () => {
    expect(() => releaseDate('# Changelog\n\nnothing yet (2026-12-29)\n')).toThrow('no dated');
    expect(() => asOf([minor, '# Changelog\n'])).toThrow('no dated');
    expect(() => asOf([])).toThrow('no changelog');
  });
});
