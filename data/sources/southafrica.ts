import { browserFetch, browserPage } from '../lib/browser.ts';
import type { GoodId, Observation } from '../lib/types.ts';
import { readSheet, type Row } from '../lib/xlsx.ts';
import { openZip } from '../lib/zip.ts';

/**
 * Statistics South Africa's average prices from the consumer price index (P0141), all urban areas, published monthly.
 * Free to use crediting Stats SA as the source of the basic data and saying the analysis is our own. Its website turns
 * away programs, so the page and file are fetched through a browser (lib/browser.ts) at the site owner's request.
 */
export const STATSSA_PAGE = 'https://www.statssa.gov.za/?page_id=1854&PPN=P0141';

/**
 * Items by description and pack, with how many standard units each price is for. Where FAO republishes an item, the
 * same pack is used, so the two can be compared: 1 kg rice, 2.5 kg bread flour, 750 ml sunflower oil, long-life milk,
 * eggs by the six, brisket. Onions, tomatoes, dried beans and diesel are not in FAO's copy. Maize meal is left out: the
 * site's maize is the grain.
 */
export const SOUTH_AFRICA: { good: GoodId; item: string; pack: string; size: number }[] = [
  { good: 'rice', item: 'White Rice', pack: '1 Kilogram', size: 1 },
  { good: 'wheat-flour', item: 'Bread flour', pack: '2.5 Kilogram', size: 2.5 },
  { good: 'sugar', item: 'White sugar', pack: '2.5 Kilogram', size: 2.5 },
  { good: 'cooking-oil', item: 'Sunflower-seed oil (cooking oil)', pack: '750 Millilitre', size: 0.75 },
  { good: 'milk', item: 'Full cream milk - longlife', pack: '1 Litre', size: 1 },
  { good: 'eggs', item: 'Eggs', pack: 'For 6', size: 0.6 },
  { good: 'potatoes', item: 'Potatoes - fresh', pack: 'Per Kilogram', size: 1 },
  { good: 'onions', item: 'Onions - fresh', pack: 'Per Kilogram', size: 1 },
  { good: 'tomatoes', item: 'Tomatoes - fresh', pack: 'Per Kilogram', size: 1 },
  { good: 'beans', item: 'Beans - dried', pack: '1 Kilogram', size: 1 },
  { good: 'chicken', item: 'Whole Chicken - Fresh', pack: 'Per Kilogram', size: 1 },
  { good: 'beef', item: 'Beef brisket', pack: 'Per Kilogram', size: 1 },
  { good: 'diesel', item: 'Diesel', pack: 'Per Litre', size: 1 },
];

const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** Reads the sheet: a heading row naming columns H01 to H08 and months like M202611, then one row per item and pack. */
export function readStatsSa(rows: Row[], since: string, url: string): Observation[] {
  const heading = rows[0] ?? {};
  const column = (name: string) => Object.keys(heading).find((c) => heading[c] === name);
  const [item, pack] = [column('H04'), column('H08')];
  if (!item || !pack) throw new Error('The Stats SA average prices sheet changed its layout');
  const months = Object.entries(heading).flatMap(([c, h]) => {
    const m = h.match(/^M(\d{4})(\d\d)$/);
    return m && `${m[1]}-${m[2]}-01` >= since ? [[c, `${m[1]}-${m[2]}-01`] as const] : [];
  });
  const observations: Observation[] = [];
  for (const want of SOUTH_AFRICA) {
    const row = rows.find((r) => clean(r[item]).toLowerCase() === want.item.toLowerCase() && clean(r[pack]) === want.pack);
    if (!row) throw new Error(`Stats SA no longer prices ${want.item} (${want.pack})`);
    for (const [c, date] of months) {
      const value = Number(row[c]);
      if (!(value > 0)) continue;
      observations.push({
        good: want.good, iso3: 'ZAF', date, price: value / want.size, quoted: value, unit: want.pack.replace(/^(Per|For) /, ''),
        currency: 'ZAR', source: 'statssa', origin: 'Statistics South Africa', variety: want.item, market: 'National average', url,
      });
    }
  }
  return observations;
}

export async function loadSouthAfrica(since: string): Promise<Observation[]> {
  const { html } = await browserPage(STATSSA_PAGE);
  const files = [...html.matchAll(/href="([^"]*P0141 - CPI Average Prices All urban \((\d{6})\)\.zip)"/g)].sort((a, b) => b[2].localeCompare(a[2]));
  if (!files.length) throw new Error('The Stats SA page no longer lists the average prices file');
  const url = encodeURI(new URL(files[0][1], STATSSA_PAGE).href.replace(/%20/g, ' '));
  const zip = openZip(await browserFetch(url, STATSSA_PAGE, 168));
  const workbook = zip.names.find((n) => /\.xlsx$/i.test(n));
  if (!workbook) throw new Error('The Stats SA file holds no workbook');
  return readStatsSa(readSheet(zip.read(workbook), 'Average prices'), since, url);
}
