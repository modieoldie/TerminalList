import { GOODS } from '../goods.ts';
import { fetchJson } from '../lib/http.ts';
import type { GoodId, Observation } from '../lib/types.ts';

/**
 * Average Retail Prices Of Selected Consumer Items, Monthly: the Singapore Department of Statistics' own figures from its
 * consumer price survey, published on data.gov.sg (Singapore Open Data Licence 1.0).
 */
const DATASET = 'd_e9ef18f5c10191a1798c49b7ae88d37f';
const API = `https://data.gov.sg/api/action/datastore_search?resource_id=${DATASET}&limit=500`;
/** The same figures for people to check, and the statistics office's own table they are adapted from. */
export const SG_PAGE = `https://data.gov.sg/datasets/${DATASET}/view`;
export const SINGSTAT_TABLE = 'https://tablebuilder.singstat.gov.sg/table/TS/M213761';

const OIL_DENSITY = GOODS.find((g) => g.id === 'cooking-oil')!.density!;

/**
 * Series by their exact name, with how many standard units each price is for. Beef is frozen beef cubes, the stewing
 * beef nearest to what others report; chilled ribeye costs four times as much. "Small onions" are left out: in
 * Singapore the name usually means shallots, not the onions other countries price. Wheat flour, maize and dry beans
 * are not in the table.
 */
export const SINGAPORE: Record<string, [GoodId, number]> = {
  'Premium Thai Rice (Per 5 Kilogram)': ['rice', 5],
  'White Sugar (Per 2 Kilogram)': ['sugar', 2],
  'Cooking Oil (Per 2 Kilogram)': ['cooking-oil', 2 / OIL_DENSITY],
  'Fresh Milk (Per Litre)': ['milk', 1],
  'Hen Eggs (Per 10)': ['eggs', 1],
  'Potatoes (Per Kilogram)': ['potatoes', 1],
  'Tomatoes (Per Kilogram)': ['tomatoes', 1],
  'Whole Chicken, Chilled (Per Kilogram)': ['chicken', 1],
  'Beef Cube, Frozen (Per 500 Gram)': ['beef', 0.5],
  'Petrol, 95 Octane (Per Litre)': ['petrol', 1],
  'Diesel (Per Litre)': ['diesel', 1],
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Reads the datastore's rows: one per item, one column per month named like "2026Nov", "na" where there is no price. */
export function readSingapore(records: Record<string, string | number>[], since: string): Observation[] {
  const found = new Set<string>();
  const observations: Observation[] = [];
  for (const record of records) {
    const name = String(record.DataSeries ?? '').trim();
    const known = SINGAPORE[name];
    if (!known) continue;
    found.add(name);
    for (const [column, cell] of Object.entries(record)) {
      const month = column.match(/^(\d{4})([A-Z][a-z]{2})$/);
      if (!month) continue;
      const m = MONTHS.indexOf(month[2]);
      if (m < 0) throw new Error(`Not a data.gov.sg month: ${column}`);
      const date = `${month[1]}-${String(m + 1).padStart(2, '0')}-01`;
      const value = Number(cell);
      if (date < since || cell === 'na' || !(value > 0)) continue;
      observations.push({
        good: known[0], iso3: 'SGP', date, price: value / known[1], quoted: value, unit: name.match(/\(Per ([^)]+)\)/)?.[1] ?? undefined,
        currency: 'SGD', source: 'singstat', origin: 'Singapore Department of Statistics', variety: name, market: 'National average', url: SG_PAGE,
      });
    }
  }
  const missing = Object.keys(SINGAPORE).filter((name) => !found.has(name));
  if (missing.length) throw new Error(`Singapore's price table no longer lists ${missing.join('; ')}`);
  return observations;
}

export async function loadSingapore(since: string): Promise<Observation[]> {
  const { success, result } = await fetchJson<{ success: boolean; result: { records: Record<string, string | number>[] } }>(API);
  if (!success) throw new Error('data.gov.sg did not return Singapore\'s price table');
  return readSingapore(result.records, since);
}
