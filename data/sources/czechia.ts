import { GOODS } from '../goods.ts';
import { fetchJson } from '../lib/http.ts';
import { readJsonStat, type JsonStat2 } from '../lib/jsonstat.ts';
import type { GoodId, Observation } from '../lib/types.ts';
import { unitSize } from '../lib/units.ts';

/**
 * Average consumer prices of selected goods, Czech Statistical Office. Since 2026 they are worked out from supermarket
 * chains' till records ("scanner data"), the same data behind the consumer price index. The office calls them approximate.
 */
const TABLE = 'https://data.csu.gov.cz/api/dotaz/v1/data/vybery/CEN0101NT01';
/** The same table on the office's website, for people to check. */
export const CZSO_PAGE = 'https://data.csu.gov.cz/datastat/data/VYBER/CEN0101NT01';

/**
 * The office's code for each good, with an English name. Where it prices a good more than one way: boneless forequarter
 * beef (stewing beef, nearest to the minced beef others report; hindquarter is roasting cuts), whole chickens, and fresh
 * semi-skimmed milk (as the UK's ONS). The size of each price is read from the item's name, such as "[1 kg]".
 */
export const CZECHIA: Record<string, [GoodId, string]> = {
  '01111001': ['rice', 'Long-grain milled rice'],
  '01112001': ['wheat-flour', 'Plain wheat flour'],
  '01122102': ['beef', 'Beef forequarter, boneless'],
  '01122401': ['chicken', 'Whole chicken, dressed'],
  '01142001': ['milk', 'Semi-skimmed pasteurised milk'],
  '01148001': ['eggs', 'Fresh hen eggs'],
  '01151001': ['cooking-oil', 'Vegetable oil'],
  '01172001': ['tomatoes', 'Red round tomatoes'],
  '01174003': ['onions', 'Dry onions'],
  '01175001': ['potatoes', 'Potatoes'],
  '01181001': ['sugar', 'Granulated sugar'],
};

export function readCzechTable(data: JsonStat2, since: string): Observation[] {
  const [indicator, area, item, month] = data.id;
  const unit = Object.values(data.dimension[indicator]?.category.unit ?? {})[0];
  if (data.id.length !== 4 || month !== 'CasM' || unit?.symbol !== 'Kč') throw new Error('The Czech price table changed its layout');
  const found = new Set<string>();
  const observations: Observation[] = [];
  for (const { codes, labels, value } of readJsonStat(data)) {
    const known = CZECHIA[codes[item]];
    if (!known || codes[area] !== 'CZ' || `${codes[month]}-01` < since || !(value > 0)) continue;
    if (!/^\d{4}-\d\d$/.test(codes[month])) throw new Error(`Not a Czech month: ${codes[month]}`);
    const [good, variety] = known;
    const { unit: standard, density } = GOODS.find((g) => g.id === good)!;
    const quantity = labels[item].match(/\[([^\]]+)\]$/)?.[1].replace(',', '.');
    const size = quantity && unitSize(quantity, standard, density);
    if (!size) throw new Error(`Czech item ${codes[item]} has an unexpected quantity: ${labels[item]}`);
    found.add(codes[item]);
    observations.push({
      good, iso3: 'CZE', date: `${codes[month]}-01`, price: value / size, quoted: value, currency: 'CZK', source: 'czso',
      origin: 'Czech Statistical Office', variety, market: 'National average', url: CZSO_PAGE,
    });
  }
  const missing = Object.keys(CZECHIA).filter((code) => !found.has(code));
  if (missing.length) throw new Error(`The Czech price table no longer lists items ${missing.join(', ')}`);
  return observations;
}

/** Czech national average prices (CC BY 4.0; derived figures must be labelled as derived). */
export async function loadCzechia(since: string): Promise<Observation[]> {
  return readCzechTable(await fetchJson<JsonStat2>(TABLE), since);
}
