const TAG = /^v(\d+)\.(\d+)\.(\d+)$/;

export interface Release {
  tag: string;
  commit: string;
}

// Reads `git ls-remote --tags`; an annotated tag's peeled line names the commit.
export function releases(listing: string): Release[] {
  const commits = new Map<string, string>();
  for (const line of listing.split('\n')) {
    const found = /^([0-9a-f]{40})\trefs\/tags\/(.+?)(\^\{\})?$/.exec(line.trim());
    if (!found) continue;
    const [, commit = '', tag = '', peeled] = found;
    if (TAG.test(tag) && (peeled || !commits.has(tag))) commits.set(tag, commit);
  }
  return [...commits].map(([tag, commit]) => ({ tag, commit }));
}

function parts(tag: string): number[] {
  return (TAG.exec(tag) ?? []).slice(1).map(Number);
}

export function newest(list: Release[]): Release {
  const sorted = [...list].sort((a, b) => {
    const [x, y] = [parts(a.tag), parts(b.tag)];
    return (y[0] ?? 0) - (x[0] ?? 0) || (y[1] ?? 0) - (x[1] ?? 0) || (y[2] ?? 0) - (x[2] ?? 0);
  });
  const first = sorted[0];
  if (!first) throw new Error('there is no release to show');
  return first;
}

export function wanted(config: unknown, name: string): string {
  const value = (config as Record<string, unknown> | null)?.[name];
  if (value === 'latest' || (typeof value === 'string' && TAG.test(value))) return value;
  throw new Error(`sources.json must give ${name} as "latest" or a release tag such as "v1.2.3"`);
}

export function choose(want: string, list: Release[]): Release {
  if (want === 'latest') return newest(list);
  const held = list.find((r) => r.tag === want);
  if (!held) throw new Error(`there is no release ${want}`);
  return held;
}
