import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { goodFor, type Good } from '../goods.ts';
import { isCamp } from '../lib/camps.ts';
import { CACHE_DIR, fetchJson, writeSafely } from '../lib/http.ts';
import type { Observation } from '../lib/types.ts';
import { unitSize } from '../lib/units.ts';

const API = 'https://fpma.fao.org/giews/v4/global/price_module/api/v1';
// FAO's server stalls on large or parallel requests, so ask for a few series at a time.
const BATCH = 10;
const PAUSE_MS = 500;

interface Series {
  uuid: string;
  iso3_country_code: string;
  market_name: string;
  commodity_name: string;
  source_name: string;
  price_type: string;
  currency: string;
  measure_unit_label: string;
  periodicity: { end_date: string }[] | null;
}

interface Prices { uuid: string; datapoints: { date: string; price_value: number | null; price_value_dollar: number | null }[] }

type Point = Prices['datapoints'][number];

/**
 * FAO Food Price Monitoring and Analysis: retail series with a price dated `since` or later. Wholesale series are not used.
 * Each series is stored with its newest date in the file name, so later runs only fetch series that changed.
 */
export async function loadFao(since: string): Promise<Observation[]> {
  // The list of series sometimes stalls for minutes, then answers in seconds: wait longer, and try again once.
  const list = () => fetchJson<{ results: Series[] }>(`${API}/FpmaSerieDomestic/`, { timeoutMs: 120_000 });
  const { results } = await list().catch(async () => { await sleep(15_000); return list(); });
  const wanted = new Map<string, { series: Series; good: Good; size: number; file: string }>();
  for (const series of results) {
    const good = series.price_type === 'RETAIL' && goodFor(series.commodity_name);
    if (!good || isCamp(series.market_name)) continue;
    const newest = (series.periodicity ?? []).reduce((d, p) => (p.end_date > d ? p.end_date : d), '');
    if (newest < since) continue;
    const size = unitSize(series.measure_unit_label, good.unit, good.density);
    if (size) wanted.set(series.uuid, { series, good, size, file: join(CACHE_DIR, 'fao', `${series.uuid}_${newest}.json`) });
  }

  const points = new Map<string, Point[]>();
  const missing: string[] = [];
  for (const [uuid, { file }] of wanted) {
    const saved = await readFile(file, 'utf8').catch(() => null);
    if (saved) points.set(uuid, JSON.parse(saved));
    else missing.push(uuid);
  }
  if (missing.length) console.log(`fao: fetching ${missing.length} of ${wanted.size} series`);
  for (let i = 0; i < missing.length; i += BATCH) {
    const url = `${API}/FpmaSeriePrice/?uuid__in=${missing.slice(i, i + BATCH).join(',')}`;
    const page = await download(url);
    for (const { uuid, datapoints } of page.results) {
      points.set(uuid, datapoints);
      await writeSafely(wanted.get(uuid)!.file, JSON.stringify(datapoints));
    }
    await sleep(PAUSE_MS);
  }

  const observations: Observation[] = [];
  for (const [uuid, datapoints] of points) {
    const { series, good, size } = wanted.get(uuid)!;
    for (const { date, price_value, price_value_dollar } of datapoints) {
      if (date < since || !price_value) continue;
      observations.push({
        good: good.id,
        iso3: series.iso3_country_code,
        date,
        price: price_value / size,
        quoted: price_value,
        unit: series.measure_unit_label,
        currency: series.currency,
        publishedUsd: price_value_dollar ? price_value_dollar / size : undefined,
        source: 'fao',
        origin: collector(series.source_name),
        variety: series.commodity_name,
        market: series.market_name,
        // FAO's own answer for this one series, so anyone can compare every month's figure with ours.
        url: `${API}/FpmaSeriePrice/?uuid__in=${uuid}`,
      });
    }
  }
  return observations;
}

/** Uses the same name as our other readers for collectors that reach us by two routes. */
function collector(name: string): string {
  if (/\bWFP\b/.test(name)) return 'WFP';
  if (/Office (of|for) National Statistics/i.test(name)) return 'UK Office for National Statistics';
  if (/Bureau of Labou?r Statistics/i.test(name)) return 'US Bureau of Labor Statistics';
  if (/Statistics Canada/i.test(name)) return 'Statistics Canada';
  return name;
}

/** Waits longer after each failure, so a struggling server gets room to recover. */
async function download(url: string): Promise<{ results: Prices[] }> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(45_000) });
      if (!response.ok) throw new Error(`FAO answered ${response.status}`);
      return (await response.json()) as { results: Prices[] };
    } catch (error) {
      if (attempt === 5) throw error;
      await sleep(attempt * 15_000);
    }
  }
}
