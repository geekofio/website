import { describe, expect, it } from 'vitest';
import { withoutComments } from './markdown';
import { sectionSource } from './parts';
import { renderReference, type Sources } from './reference';
import { safeguardSentences } from './safeguards';
import { sources } from './sources';

const fixture = sources('tests/fixtures/sources');
// A version no other part of the page can carry.
const older: Sources = { ...fixture, shownCharterVersion: '99.0.0' };
const level: Sources = {
  ...fixture,
  shownCharter: fixture.charter,
  shownCharterVersion: fixture.charterVersion,
};
const SENTENCE = /<p class="soft revised">[\s\S]*?<\/p>/;
const read = (html: string): string => html.replace(/<[^>]*>/g, '');
const named = (html: string): string[] => [
  ...new Set([...read(html).matchAll(/charter (\d+\.\d+\.\d+)/g)].map(([, v = '']) => v)),
];
const links = (html: string): string[] =>
  [...html.matchAll(/href="([^"]+)"/g)].map(([, href = '']) => href);

describe('one charter on the enforcement page', () => {
  it('names the platform and the charter it follows, and no other', () => {
    for (const given of [older, level]) {
      const out = renderReference(given);
      expect(read(out)).toContain(
        `Built from platform ${given.platformVersion}, which follows charter ${given.charterVersion}.`,
      );
      expect(named(out)).toEqual([given.charterVersion]);
    }
    expect(read(renderReference(older))).not.toContain(older.shownCharterVersion);
  });

  it('says the charter has been revised only while a later one is out', () => {
    const out = renderReference(older);
    const said = SENTENCE.exec(out)?.[0] ?? '';
    expect(links(said)).toEqual(['/charter']);
    expect(out.indexOf(said)).toBeLessThan(out.indexOf('</div>'));
    expect(renderReference(level)).not.toMatch(SENTENCE);
    const behind = { ...fixture, shownCharterVersion: '0.0.1' };
    expect(renderReference(behind)).not.toMatch(SENTENCE);
  });

  it('promises no change while sources.json holds the platform at a release', () => {
    const held = sources('tests/fixtures/sources', { platform: 'v0.3.0' });
    const latest = sources('tests/fixtures/sources', { platform: 'latest' });
    expect([held.platformHeld, latest.platformHeld, fixture.platformHeld]).toEqual([
      true,
      false,
      false,
    ]);
    const said = (given: Sources): string =>
      read(SENTENCE.exec(renderReference({ ...given, shownCharterVersion: '99.0.0' }))?.[0] ?? '');
    expect(said(held)).toBe(
      'The charter has been revised since. This version of the software follows the earlier text.',
    );
    expect(said(latest)).toContain('this page will change when it does');
    expect(renderReference({ ...level, platformHeld: true })).not.toMatch(SENTENCE);
  });

  it.each([
    ['publishes no status', { status: undefined }],
    ['follows a charter without the list', { charter: fixture.charter.replace(/^- One.*\n/m, '') }],
  ])('says the charter is revised while the platform %s', (_, change) => {
    const out = renderReference({ ...older, ...change });
    expect(out).not.toContain('class="safeguards"');
    expect(out).toMatch(SENTENCE);
    expect(read(out)).toContain(
      `Built from platform ${older.platformVersion}, which follows charter ${older.charterVersion}.`,
    );
    expect(renderReference({ ...level, ...change })).not.toMatch(SENTENCE);
  });

  it.each([
    ['trailing spaces', '   '],
    ['a closing sequence', ' ###'],
    ['a closing sequence and spaces', ' ###  '],
    ['a comment after it', ' <!-- note -->'],
  ])('anchors a heading with %s by its words alone', (_, tail) => {
    const charter = fixture.charter.replace('### 2.11 Safeguards', `### 2.11 Safeguards${tail}`);
    const out = renderReference({
      ...older,
      charter,
      shownCharter: charter.replace('A lease and a stop.', 'A lease, and a stop.'),
    });
    expect(links(out).filter((href) => href.includes('#211'))).toContain(
      `https://github.com/geekofio/charter/blob/v${older.charterVersion}/CHARTER.md#211-safeguards`,
    );
    expect(links(out).filter((href) => /CHARTER\.md#.*-$/.test(href))).toEqual([]);
  });

  it('compares versions by number, not as words', () => {
    const at = (charterVersion: string, shownCharterVersion: string): string =>
      renderReference({ ...fixture, charterVersion, shownCharterVersion });
    expect(at('0.9.0', '0.10.0')).toMatch(SENTENCE);
    expect(at('0.10.0', '0.9.0')).not.toMatch(SENTENCE);
  });

  it('changes nothing else when a newer charter rewords, drops or removes things', () => {
    const before = renderReference(older);
    const newer = {
      ...older,
      shownCharter: older.shownCharter
        .replace(/### 2\.11[\s\S]*?(?=## Layer 3)/, '')
        .replace(/^10\. .*\n/m, ''),
    };
    const after = renderReference(newer);
    const unlinked = (html: string): string => html.replace(/href="[^"]*"/g, '');
    expect(unlinked(after)).toBe(unlinked(before));
  });

  it('links to a charter section only where it reads as quoted', () => {
    const reworded = {
      ...older,
      shownCharter: older.shownCharter.replace('A lease and a stop.', 'A lease, and a stop.'),
    };
    for (const given of [older, level, reworded]) {
      const found = links(renderReference(given)).filter((href) => href.startsWith('/charter#'));
      for (const href of found) {
        const number = href.slice('/charter#'.length);
        expect(sectionSource(withoutComments(given.shownCharter), number), href).toBe(
          sectionSource(withoutComments(given.charter), number),
        );
      }
    }
    const out = renderReference(reworded);
    expect(links(out)).not.toContain('/charter#2.11');
    expect(links(out)).toContain(
      `https://github.com/geekofio/charter/blob/v${older.charterVersion}/CHARTER.md#211-safeguards`,
    );
    expect(links(renderReference(level))).toContain('/charter#2.11');
  });
});

describe('the fetched releases on the enforcement page', () => {
  const fetched = sources();
  const page = renderReference(fetched);
  const rebuilt = page.includes('class="safeguards"');

  it.runIf(rebuilt)('quote the charter the platform follows', () => {
    const sentences = safeguardSentences(withoutComments(fetched.charter));
    for (const sentence of Object.values(sentences ?? {}))
      expect(page).toContain(`<blockquote><p>${sentence}</p></blockquote>`);
    const { charterVersion: followed, shownCharterVersion: latest } = fetched;
    expect(SENTENCE.test(page)).toBe(latest.localeCompare(followed, 'en', { numeric: true }) > 0);
    const intro = page.split('<div class="intro">')[1]?.split('</div>')[0] ?? '';
    expect(named(intro)).toEqual([followed]);
  });
});
