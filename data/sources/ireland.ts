import { fetchJson } from '../lib/http.ts';
import { readJsonStat, type JsonStat2 } from '../lib/jsonstat.ts';
import type { GoodId, Observation } from '../lib/types.ts';

/** National Average Prices, published by the Central Statistics Office with the consumer price index each month. */
const TABLE = 'https://ws.cso.ie/public/api.restful/PxStat.Data.Cube_API.ReadDataset/CPM12/JSON-stat/2.0/en';
/** The same table on the CSO's website, for people to check. */
export const CSO_PAGE = 'https://data.cso.ie/table/CPM12';

/**
 * Items by their name in table CPM12, with how many standard units each price is for. Where the CSO prices a good more
 * than one way, the one closest to what other countries report is used: white self-raising flour (as the UK's ONS),
 * sliced or diced beef (others report minced or stewing beef; the CSO's steaks and roasts cost about twice as much),
 * and the smallest bag of potatoes. Rice, cooking oil and dry beans are not in the table.
 */
export const IRELAND: Record<string, [GoodId, number]> = {
  'White, self raising flour per 2 kg': ['wheat-flour', 2],
  'Sliced / diced beef pieces per kg': ['beef', 1],
  'Uncooked chicken medium size 1.6kg': ['chicken', 1.6],
  'Full fat milk per 2 litre': ['milk', 2],
  'Large eggs per half dozen': ['eggs', 0.6],
  'Tomatoes per kg': ['tomatoes', 1],
  'Onions per kg': ['onions', 1],
  'Potatoes 2.5 kg': ['potatoes', 2.5],
  'White granulated sugar per 1 kg': ['sugar', 1],
  'Petrol - unleaded per litre': ['petrol', 1],
  'Diesel per litre': ['diesel', 1],
};

/** Reads table CPM12 (months written like 202611), keeping prices from `since` on. */
export function readCpm12(data: JsonStat2, since: string): Observation[] {
  const time = data.id.find((d) => d.startsWith('TLIST'));
  const item = data.id.find((d) => d !== 'STATISTIC' && d !== time);
  const unit = Object.values(data.dimension.STATISTIC?.category.unit ?? {})[0]?.label;
  if (!time || !item || data.id.length !== 3 || unit !== 'Euro') throw new Error('The CSO price table changed its layout');
  const found = new Set<string>();
  const observations: Observation[] = [];
  for (const { codes, labels, value } of readJsonStat(data)) {
    const known = IRELAND[labels[item]];
    const month = codes[time].match(/^(\d{4})(\d\d)$/);
    if (!month) throw new Error(`Not a CSO month: ${codes[time]}`);
    const date = `${month[1]}-${month[2]}-01`;
    if (!known || date < since || !(value > 0)) continue;
    found.add(labels[item]);
    observations.push({
      good: known[0], iso3: 'IRL', date, price: value / known[1], quoted: value, currency: 'EUR', source: 'cso-ie',
      origin: 'Central Statistics Office, Ireland', variety: labels[item], market: 'National average', url: CSO_PAGE,
    });
  }
  const missing = Object.keys(IRELAND).filter((name) => !found.has(name));
  if (missing.length) throw new Error(`The CSO price table no longer lists ${missing.join('; ')}`);
  return observations;
}

/** Ireland's national average prices (CC BY 4.0). */
export async function loadIreland(since: string): Promise<Observation[]> {
  return readCpm12(await fetchJson<JsonStat2>(TABLE), since);
}
