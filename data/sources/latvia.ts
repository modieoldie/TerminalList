import { pxMonth, pxweb } from '../lib/pxweb.ts';
import type { GoodId, Observation } from '../lib/types.ts';

/** Average retail prices of selected goods, Central Statistical Bureau of Latvia (table PCC010m). */
const TABLE = 'https://data.stat.gov.lv/api/v1/en/OSP_PUB/START/VEK/PC/PCC/PCC010m';
/** The same table on the bureau's website, for people to check. */
const PAGE = 'https://data.stat.gov.lv/pxweb/en/OSP_PUB/START__VEK__PC__PCC/PCC010m';

/** The bureau's code for each good, with how many standard units its price is for. */
const LATVIA: Record<string, [GoodId, string, number]> = {
  '01.1.1.1.2.101': ['rice', 'Rice', 1],
  '01.1.1.2.1.205': ['wheat-flour', 'Wheat flour', 1],
  '01.1.8.1.2.101': ['sugar', 'Sugar', 1],
  '01.1.5.1.1.102': ['cooking-oil', 'Sunflower oil', 1],
  '01.1.5.1.9.401': ['cooking-oil', 'Rapeseed oil', 1],
  '01.1.4.2.0.203': ['milk', 'Milk', 1],
  '01.1.4.8.1.701': ['eggs', 'Eggs', 1],
  '01.1.7.5.1.403': ['potatoes', 'Potatoes', 1],
  '01.1.7.4.3.103': ['onions', 'Onions', 1],
  '01.1.7.2.4.104': ['tomatoes', 'Tomatoes', 1],
  '01.1.7.6.1.301': ['beans', 'Dried beans', 1],
  '01.1.2.2.4.401': ['chicken', 'Chicken', 1],
  '01.1.2.2.1.103': ['beef', 'Ground beef', 1],
  '07.2.2.2.0.201': ['petrol', 'Petrol 95', 10],
  '07.2.2.1.0.101': ['diesel', 'Diesel', 10],
};

/** Central Statistical Bureau of Latvia (CC0, credit requested). */
export async function loadLatvia(): Promise<Observation[]> {
  const figures = await pxweb(TABLE, {
    GOODS_SERVICES: { filter: 'item', values: Object.keys(LATVIA) },
    TIME: { filter: 'top', values: ['8'] },
  });
  return figures.map(({ codes, value }) => {
    const [good, variety, size] = LATVIA[codes.GOODS_SERVICES];
    return {
      good, iso3: 'LVA', date: pxMonth(codes.TIME), price: value / size, quoted: value, currency: 'EUR',
      source: 'csb-lv', origin: 'Central Statistical Bureau of Latvia', variety, market: 'National average', url: PAGE,
    } satisfies Observation;
  });
}
