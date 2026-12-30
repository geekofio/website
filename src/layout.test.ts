import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dated } from './layout';

describe('the date of the home page', () => {
  it('writes the day in UTC, in figures and in words', () => {
    expect(dated(new Date('2027-03-05T23:59:59-02:00'))).toBe(
      '<time datetime="2027-03-06">6 March 2027</time>',
    );
  });

  it('is left to the build', () => {
    const home = readFileSync('index.html', 'utf8');
    expect(home.split('<!--today-->')).toHaveLength(2);
    expect(home).not.toContain('<time');
  });
});
