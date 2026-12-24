import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CountryPrice } from './decide.ts';
import { reasonsToRefuse, summarise, type Run } from './guard.ts';

/** One country's price from a market survey, shown or held back. `countries(n)` gives n shown prices, one per country. */
const price = (iso3: string, shown = true) =>
  ({ iso3, verdict: shown ? 'single-source' : 'disputed', unusual: false, headline: { source: 'wfp' } }) as unknown as CountryPrice;
const countries = (n: number, from = 0) => Array.from({ length: n }, (_, i) => price(`C${String(from + i).padStart(2, '0')}`));
const run = (goods: Record<string, CountryPrice[]>, extra: Partial<Run> = {}): Run => ({ checked: '2026-12-24', goods, ...extra });

test('a run is summarised by the prices it shows, not the ones held back', () => {
  const summary = summarise(run({ rice: [...countries(3), price('XXX', false)], eggs: countries(2) }));
  assert.deepEqual(summary, { prices: 5, countries: 3, byGood: { rice: 3, eggs: 2 } });
});

test('a run like the last one is published, and so is a first run', () => {
  const last = run({ rice: countries(40), eggs: countries(40) });
  assert.deepEqual(reasonsToRefuse(last, run({ rice: countries(39), eggs: countries(41) })), []);
  assert.deepEqual(reasonsToRefuse(null, last), []);
});

test('a run with nothing to show is refused, even the first', () => {
  assert.deepEqual(reasonsToRefuse(null, run({ rice: [] })), ['the run has no prices to show']);
});

test('a run that lost over a tenth of its prices or countries is refused', () => {
  const last = run({ rice: countries(50), eggs: countries(50) });
  assert.deepEqual(reasonsToRefuse(last, run({ rice: countries(44), eggs: countries(44) })), [
    'shown prices fell from 100 to 88', 'countries with a price fell from 50 to 44',
  ]);
});

test('a good that lost over a quarter of its prices is refused, unless it had only a few', () => {
  const last = run({ rice: countries(100), gas: countries(20), beans: countries(6) });
  assert.deepEqual(reasonsToRefuse(last, run({ rice: countries(100), gas: countries(14), beans: [] })), ['gas prices fell from 20 to 14']);
});

test('a run in which over a quarter of the sources failed is refused', () => {
  const failed = (n: number) => Array.from({ length: n }, (_, i) => `source-${i}: answered 503`);
  const last = run({ rice: countries(40) });
  assert.deepEqual(reasonsToRefuse(last, run({ rice: countries(40) }, { sources: 24, failed: failed(6) })), []);
  assert.deepEqual(reasonsToRefuse(last, run({ rice: countries(40) }, { sources: 24, failed: failed(7) })), ['7 of 24 sources failed']);
});
