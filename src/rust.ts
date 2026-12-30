// Enough of Rust to tell whether a function is a test that runs.

// The start of anything whose contents must not be read as code.
const OPAQUE =
  /\/\/[^\n]*|\/\*|(?<!\w)b?r(#*)"[\s\S]*?"\1|"(?:[^"\\]|\\[\s\S])*"|'(?:\\[\s\S][^'\n]*|[^'\\\n])'/g;

function commentEnd(source: string, from: number): number {
  const marks = /\/\*|\*\//g;
  marks.lastIndex = from;
  for (let depth = 1, mark = marks.exec(source); mark; mark = marks.exec(source)) {
    depth += mark[0] === '/*' ? 1 : -1;
    if (depth === 0) return marks.lastIndex;
  }
  return source.length;
}

// The source with comments and literals blanked, every line and position kept.
function bare(source: string): string {
  const opaque = new RegExp(OPAQUE);
  let out = '';
  let at = 0;
  for (let found = opaque.exec(source); found; found = opaque.exec(source)) {
    if (found[0] === '/*') opaque.lastIndex = commentEnd(source, opaque.lastIndex);
    const hidden = source.slice(found.index, opaque.lastIndex).replace(/[^\n]/g, ' ');
    out += source.slice(at, found.index) + hidden;
    at = opaque.lastIndex;
  }
  return out + source.slice(at);
}

const TEST = /^\s*(?:test|tokio::test|sqlx::test)\s*(?:\([\s\S]*\))?\s*$/;

function stops(attribute: string): boolean {
  if (/^\s*ignore\b/.test(attribute)) return true;
  if (/^\s*cfg_attr\b[\s\S]*\bignore\b/.test(attribute)) return true;
  return /^\s*cfg\s*\(/.test(attribute) && !/^\s*cfg\s*\(\s*test\s*\)\s*$/.test(attribute);
}

function closing(code: string, from: number): number {
  let depth = 1;
  let at = from;
  for (; at < code.length && depth > 0; at++) {
    if (code[at] === '[') depth++;
    if (code[at] === ']') depth--;
  }
  return at;
}

// The line of the named test, unless it or a block around it is ignored or configured out.
export function testAt(source: string, name: string): number | undefined {
  const code = bare(source);
  const marks = /#(!?)\[|[{};]|\bfn\s+(\w+)/g;
  const off = [false];
  let pending: string[] = [];
  for (let mark = marks.exec(code); mark; mark = marks.exec(code)) {
    const [text, inner, fn] = mark;
    if (inner !== undefined) {
      const end = closing(code, marks.lastIndex);
      const attribute = code.slice(marks.lastIndex, end - 1);
      marks.lastIndex = end;
      if (!inner) pending.push(attribute);
      else if (stops(attribute)) off[off.length - 1] = true;
    } else if (fn !== undefined) {
      const runs = pending.some((a) => TEST.test(a)) && !pending.some(stops) && !off.includes(true);
      if (fn === name && runs) return code.slice(0, mark.index).split('\n').length;
    } else {
      if (text === '{') off.push(pending.some(stops));
      if (text === '}') off.pop();
      pending = [];
    }
  }
  return undefined;
}
