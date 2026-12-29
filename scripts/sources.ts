import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fetchSources } from '../src/fetch.ts';

const print = process.argv.includes('--print');
const versions = fetchSources({
  git: (args) =>
    execFileSync('git', ['-c', 'advice.detachedHead=false', ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim(),
  env: process.env,
  vendor: 'vendor',
  config: JSON.parse(readFileSync('sources.json', 'utf8')) as unknown,
  print,
  log: (message) => console.error(message),
});
if (print) console.log(JSON.stringify(versions));
