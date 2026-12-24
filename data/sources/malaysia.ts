import { GOODS } from '../goods.ts';
import { withoutEntryErrors } from '../lib/analyse.ts';
import { parseCsv } from '../lib/csv.ts';
import { fetchCached } from '../lib/http.ts';
import type { GoodId, Observation } from '../lib/types.ts';
import { unitSize } from '../lib/units.ts';

const STORAGE = 'https://storage.data.gov.my';
/** A finished month's file does not change, and the shop prices file is about 50 MB. */
const MONTHLY = { maxAgeHours: 168, timeoutMs: 300_000 };

/**
 * Which PriceCatcher items count as each good, by their Malay names. Every ordinary variety and brand is included and
 * each shop's price counts once, so commonly stocked items weigh more.
 * Left out: glutinous, basmati, fragrant, brown and red rice; flavoured milk; soya beans; buffalo meat; and the
 * government's subsidised packet cooking oil (MINYAK MASAK PAKET), sold at a fixed RM 2.50 a kg in limited amounts.
 * Wheat flour is left out: the general-purpose flour (GP) has no recent prices, and we could not confirm what the
 * "NGP" flours, at 2.5 times its controlled price, are.
 */
export const PRICECATCHER_ITEMS: [GoodId, RegExp, RegExp?][] = [
  ['rice', /^BERAS\b/, /PULUT|BASMATH?I|WANGI|PERANG|MERAH/],
  ['sugar', /^GULA PUTIH BERTAPIS\b/],
  ['cooking-oil', /^MINYAK MASAK (SEBATIAN|TULEN)\b/],
  ['milk', /^SUSU (SEGAR|MARIGOLD HL)\b/, /KURMA|COKLAT|STRAWBERI|PERISA/],
  ['eggs', /^TELUR AYAM GRED [ABC]\b/],
  ['potatoes', /^UBI KENTANG\b/],
  ['onions', /^BAWANG BESAR\b/],
  ['tomatoes', /^TOMATO$/],
  ['beans', /^KACANG (MERAH|HIJAU)\b/],
  ['chicken', /^AYAM BERSIH\b/],
  ['beef', /^DAGING LEMBU\b/],
];

/** Shops only. Wholesale markets (Borong), restaurants and food courts are left out. */
const SHOPS = new Set(['Pasar Basah', 'Pasar Raya / Supermarket', 'Kedai Runcit', 'Pasar Mini', 'Hypermarket', 'Kedai Serbaneka']);

export function pricecatcherGood(item: string): GoodId | undefined {
  return PRICECATCHER_ITEMS.find(([, include, exclude]) => include.test(item.trim()) && !exclude?.test(item))?.[0];
}

const previousMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

/**
 * PriceCatcher: prices the Malaysian government collects every day in about 2,000 shops and markets, published by the
 * Department of Statistics (CC BY 4.0). Uses the newest complete month, as each shop's average price for each item.
 */
export async function loadPricecatcher(today: string): Promise<Observation[]> {
  const read = async (file: string) => [...parseCsv((await fetchCached(`${STORAGE}/pricecatcher/${file}`, MONTHLY)).toString('utf8'))];
  const [items, premises] = await Promise.all([read('lookup_item.csv'), read('lookup_premise.csv')]);
  const wanted = new Map<string, { good: GoodId; name: string; size: number }>();
  for (const row of items) {
    const good = pricecatcherGood(row.item);
    const definition = GOODS.find((g) => g.id === good);
    const size = definition && unitSize(row.unit, definition.unit, definition.density);
    if (good && size) wanted.set(row.item_code, { good, name: row.item.trim(), size });
  }
  const shops = new Map(premises.filter((p) => SHOPS.has(p.premise_type?.trim())).map((p) => [p.premise_code, p.premise.trim()]));

  let month = previousMonth(today.slice(0, 7));
  let rows: Record<string, string>[];
  try {
    rows = await read(`pricecatcher_${month}.csv`);
  } catch {
    month = previousMonth(month); // Early in a month, the previous month's file may not be up yet.
    rows = await read(`pricecatcher_${month}.csv`);
  }

  const totals = new Map<string, { sum: number; n: number }>();
  for (const row of rows) {
    if (!wanted.has(row.item_code) || !shops.has(row.premise_code) || !row.date.startsWith(month)) continue;
    const price = Number(row.price);
    if (!(price > 0)) continue;
    const key = `${row.premise_code}|${row.item_code}`;
    const total = totals.get(key) ?? { sum: 0, n: 0 };
    total.sum += price;
    total.n++;
    totals.set(key, total);
  }
  const observations = [...totals].map(([key, { sum, n }]) => {
    const [premise, code] = key.split('|');
    const { good, name, size } = wanted.get(code)!;
    return {
      good, iso3: 'MYS', date: `${month}-01`, price: sum / n / size, quoted: sum / n, currency: 'MYR',
      source: 'pricecatcher', origin: 'Malaysian Ministry of Domestic Trade and Cost of Living', variety: name, market: shops.get(premise)!,
      url: 'https://open.dosm.gov.my/data-catalogue/pricecatcher',
    } satisfies Observation;
  });
  return withoutEntryErrors(observations);
}

/**
 * Pump prices the Malaysian Ministry of Finance sets each week (CC BY 4.0). Uses the price anyone can buy at: RON95 and
 * Peninsular diesel. Citizens can also buy a monthly quota of RON95 at a subsidised price (BUDI95), which is not used.
 */
export async function loadMalaysiaFuel(): Promise<Observation[]> {
  const rows = [...parseCsv((await fetchCached(`${STORAGE}/commodities/fuelprice.csv`)).toString('utf8'))]
    .filter((r) => r.series_type === 'level');
  const latest = rows.reduce((a, b) => (b.date > a.date ? b : a));
  if (!('ron95' in latest) || !('diesel' in latest)) throw new Error('The Malaysian fuel price file changed its layout');
  const make = (good: GoodId, variety: string, price: number): Observation => ({
    good, iso3: 'MYS', date: latest.date, price, quoted: price, currency: 'MYR',
    source: 'mys-fuel', origin: 'Malaysian Ministry of Finance', variety, market: 'National average', url: 'https://data.gov.my/data-catalogue/fuelprice',
  });
  return [make('petrol', 'RON95, unsubsidised', Number(latest.ron95)), make('diesel', 'Diesel, Peninsular Malaysia', Number(latest.diesel))]
    .filter((o) => o.price > 0);
}
