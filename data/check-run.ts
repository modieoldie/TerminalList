/**
 * Says whether the run in data/out/ may be published. It compares the run with the last published one, the one in the
 * last commit, and exits with an error if the run lost too much (see lib/guard.ts). The daily job runs it before it
 * commits or publishes anything, so a bad day leaves yesterday's prices in place.
 *
 *   node data/check-run.ts            refuse a bad run
 *   node data/check-run.ts --accept   report the same, but let it through: for a loss that is known and expected
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { reasonsToRefuse, summarise, type Run } from './lib/guard.ts';

const root = join(import.meta.dirname, '..');
const accept = process.argv.includes('--accept');
const run = JSON.parse(await readFile(join(root, 'data', 'out', 'latest.json'), 'utf8')) as Run;
let last: Run | null = null;
try {
  last = JSON.parse(execFileSync('git', ['show', 'HEAD:data/out/latest.json'], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 2 ** 20, stdio: ['ignore', 'pipe', 'ignore'] }));
} catch {
  // Nothing published yet.
}

// In GitHub Actions, failures and reasons also appear as warnings and errors on the run's page.
const inActions = process.env.GITHUB_ACTIONS === 'true';
const flag = (level: 'warning' | 'error', title: string, text: string) => {
  if (inActions) console.log(`::${level} title=${title}::${text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`);
};

const after = summarise(run);
const before = last && summarise(last);
const change = (was: number | undefined, now: number) => (was === undefined ? `${now}` : `${now} (last published: ${was})`);
console.log(`Shown prices: ${change(before?.prices, after.prices)}`);
console.log(`Countries with a price: ${change(before?.countries, after.countries)}`);
const failed = run.failed ?? [];
console.log(failed.length ? `Sources that failed (${failed.length} of ${run.sources ?? '?'}):` : 'No source failed.');
for (const problem of failed) {
  console.log(`- ${problem.replace(/\s+/g, ' ')}`);
  flag('warning', 'Source failed', problem);
}

const reasons = reasonsToRefuse(last, run);
if (!reasons.length) {
  console.log('Fit to publish.');
} else {
  console.log(accept ? 'Published anyway (--accept), although:' : 'Not publishing this run, because:');
  for (const reason of reasons) {
    console.log(`- ${reason}`);
    flag(accept ? 'warning' : 'error', accept ? 'Published anyway' : 'Not published', reason);
  }
  if (!accept) process.exitCode = 1;
}
