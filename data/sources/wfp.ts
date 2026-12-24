import { goodFor } from '../goods.ts';
import { isCamp } from '../lib/camps.ts';
import { parseCsv } from '../lib/csv.ts';
import { fetchCached, fetchJson } from '../lib/http.ts';
import type { Observation } from '../lib/types.ts';
import { unitSize } from '../lib/units.ts';

export const DATASET = 'https://data.humdata.org/api/3/action/package_show?id=global-wfp-food-prices';
const GLOBAL_PAGE = 'https://data.humdata.org/dataset/global-wfp-food-prices';
const COUNTRY_DATASETS = 'https://data.humdata.org/api/3/action/package_search?q=name:wfp-food-prices-for*&fq=organization:wfp&rows=300';

/**
 * WFP also publishes one dataset per country, which is far easier to check than the yearly world file. Each is tagged
 * with its country code. If the list can't be read, prices link to the world dataset instead.
 */
export async function countryPages(): Promise<Map<string, string>> {
  try {
    const { result } = await fetchJson<{ result: { results: { name: string; groups?: { name: string }[] }[] } }>(COUNTRY_DATASETS, { maxAgeHours: 168 });
    return new Map(result.results.flatMap((p) => (p.groups?.length === 1 ? [[p.groups[0].name.toUpperCase(), `https://data.humdata.org/dataset/${p.name}`] as const] : [])));
  } catch {
    return new Map();
  }
}

/** World Food Programme retail market prices, from the yearly files on the Humanitarian Data Exchange. */
export async function loadWfp(since: string): Promise<Observation[]> {
  const { result } = await fetchJson<{ result: { resources: { name: string; url: string }[] } }>(DATASET);
  const pages = await countryPages();
  const observations: Observation[] = [];
  for (let year = Number(since.slice(0, 4)); year <= new Date().getUTCFullYear(); year++) {
    const file = result.resources.find((r) => r.name === `Global WFP food prices ${year}`);
    if (!file) continue;
    const text = (await fetchCached(file.url, { timeoutMs: 180_000 })).toString('utf8');
    for (const row of parseCsv(text)) {
      if (row.pricetype !== 'Retail' || row.date < since || isCamp(row.market, row.admin1)) continue;
      const good = goodFor(row.commodity);
      const size = good && unitSize(row.unit, good.unit, good.density);
      const price = Number(row.price);
      if (!size || !(price > 0)) continue;
      observations.push({
        good: good.id, iso3: row.countryiso3, date: row.date, price: price / size, quoted: price, unit: row.unit, currency: row.currency,
        publishedUsd: Number(row.usdprice) > 0 ? Number(row.usdprice) / size : undefined,
        source: 'wfp', origin: 'WFP', variety: row.commodity, market: row.market, url: pages.get(row.countryiso3) ?? GLOBAL_PAGE,
      });
    }
  }
  return observations;
}
