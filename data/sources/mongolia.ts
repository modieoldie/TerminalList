import { pxweb } from '../lib/pxweb.ts';
import type { GoodId, Observation } from '../lib/types.ts';

/** Average prices of main selected goods by province and month, National Statistics Office of Mongolia. */
const TABLE = 'https://data.1212.mn/api/v1/en/NSO/Economy,%20environment/Consumer%20Price%20Index/DT_NSO_0600_019V1.px';
/** The same table on the office's website, for people to check. */
export const NSO_MN_PAGE = 'https://data.1212.mn/pxweb/en/NSO/NSO__Economy,%20environment__Consumer%20Price%20Index/DT_NSO_0600_019V1.px/';

/**
 * The office's code for each good, a pattern its English name must match (so a renumbered list is noticed), and how many
 * standard units the price is for. Packed milk is used rather than loose milk, as elsewhere. Chicken is left out: the
 * table only has imported thigh meat, not whole birds.
 */
export const MONGOLIA: Record<string, [GoodId, RegExp, number]> = {
  0: ['rice', /^Rice, kg$/, 1],
  2: ['wheat-flour', /^Flour, first grade, packaged, kg/, 1],
  5: ['beef', /^Beef, with bones, kg$/, 1],
  12: ['milk', /^Milk, packed, carton box ?,1 litre/, 1],
  14: ['eggs', /^Egg, pieces/, 0.1],
  15: ['cooking-oil', /^Vegetable oil, 1 litre/, 1],
  20: ['tomatoes', /^Tomatoes, kg/, 1],
  23: ['onions', /^Onion, kg/, 1],
  25: ['potatoes', /^Potato, domestic, kg$/, 1],
  26: ['sugar', /^Sugar, plain, kg/, 1],
  37: ['petrol', /^Gasoline, AI-92, 1 litre$/, 1],
  38: ['diesel', /^Diesel fuel, 1 litre$/, 1],
};

/** The 21 provinces and the capital. The table also has five regional totals, which would count markets twice. */
const PROVINCES = ['181', '182', '183', '184', '185', '261', '262', '263', '264', '265', '267', '341', '342', '343', '344', '345', '346', '348', '421', '422', '423', '511'];

type Figures = Awaited<ReturnType<typeof pxweb>>;

/** Each province's price counts as one market, as FAO's and WFP's markets do. */
export function readMongolia(figures: Figures): Observation[] {
  return figures.flatMap(({ codes, labels, value }) => {
    const [region, item, month] = ['Бүс', 'Бараа, үйлчилгээ', 'Сар'];
    const known = MONGOLIA[codes[item]];
    if (!known || !(value > 0)) return [];
    const [good, name, size] = known;
    const variety = labels[item].trim();
    if (!name.test(variety)) throw new Error(`Mongolia's item ${codes[item]} is now "${variety}"`);
    if (!/^\d{4}-\d\d$/.test(labels[month])) throw new Error(`Not a Mongolian month: ${labels[month]}`);
    return [{
      good, iso3: 'MNG', date: `${labels[month]}-01`, price: value / size, quoted: value, currency: 'MNT', source: 'nso-mn',
      origin: 'National Statistics Office of Mongolia', variety, market: labels[region].trim(), url: NSO_MN_PAGE,
    } satisfies Observation];
  });
}

/** Mongolia's average prices (CC BY 4.0). Months are numbered newest first, so 0 to 5 are the latest six. */
export async function loadMongolia(): Promise<Observation[]> {
  const figures = await pxweb(TABLE, {
    'Бүс': { filter: 'item', values: PROVINCES },
    'Бараа, үйлчилгээ': { filter: 'item', values: Object.keys(MONGOLIA) },
    'Сар': { filter: 'item', values: ['0', '1', '2', '3', '4', '5'] },
  });
  const observations = readMongolia(figures);
  const goods = new Set(observations.map((o) => o.good));
  if (goods.size < Object.keys(MONGOLIA).length) throw new Error(`Mongolia's table returned only ${[...goods].join(', ')}`);
  return observations;
}
