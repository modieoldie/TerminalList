import { GOODS } from '../goods.ts';
import { supplyMissingCertificates } from '../lib/certificates.ts';
import { fetchCached, fetchJson } from '../lib/http.ts';
import { pdfLines } from '../lib/pdf.ts';
import type { GoodId, Observation } from '../lib/types.ts';
import { unitSize } from '../lib/units.ts';

// -------------------------------------------------- Kenya National Bureau of Statistics

const LIBRARY = 'https://www.knbs.or.ke/wp-json/wp/v2/media?search=consumer+price&per_page=30&_fields=date,source_url,mime_type';
/** Each month's table lists only some goods (cooking oil was in October 2026 but not November), so read several. */
const RELEASES = 4;

/** Goods by their name in the bureau's table. Electricity uses the 200 kWh a month bill, close to Eurostat's household. */
const ITEMS: Record<string, GoodId> = {
  'Sugar': 'sugar', 'Wheat Flour-White': 'wheat-flour', 'Maize Grain - Loose': 'maize', 'Cooking Oil (Salad)': 'cooking-oil',
  'Potatoes (Irish)': 'potatoes', 'Onion -Leeks and Bulbs': 'onions', 'Tomatoes': 'tomatoes', 'Beans': 'beans',
  'Beef - With Bones': 'beef', 'Fresh packeted cow milk': 'milk', 'Petrol': 'petrol', 'Diesel': 'diesel', 'Electricity': 'electricity',
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NUMBER = String.raw`(-?[\d,]+(?:\.\d+)?)`;
const ROW = new RegExp(String.raw`^(.+?) (\d+) (Kg|Litre|Millilitre|kWh) ${NUMBER} ${NUMBER} ${NUMBER} ${NUMBER} ${NUMBER}$`);

/**
 * Reads the "National Average Retail Prices" table. Every row prints its own percentage changes, so each price is checked
 * against them: a row whose numbers don't fit together has been misread, and stops the whole source.
 */
export function readKnbsTable(lines: string[], month: string, url: string): Observation[] {
  const observations: Observation[] = [];
  for (const line of lines) {
    const match = line.match(ROW);
    const good = match && ITEMS[match[1]];
    if (!good) continue;
    const [yearAgo, before, price, monthly, yearly] = match.slice(4).map((n) => Number(n.replace(/,/g, '')));
    const fits = (from: number, percent: number) => Math.abs((price / from - 1) * 100 - percent) <= 0.06;
    if (!fits(before, monthly) || !fits(yearAgo, yearly)) throw new Error(`KNBS ${month}: "${line}" does not add up`);
    const quantity = Number(match[2]);
    if (good === 'electricity' && quantity !== 200) continue;
    const { unit, density } = GOODS.find((g) => g.id === good)!;
    const size = match[3] === 'Millilitre' ? quantity / 1000 : unitSize(`${quantity} ${match[3]}`, unit, density);
    if (!size) throw new Error(`KNBS ${month}: "${line}" has an unexpected unit`);
    observations.push({
      good, iso3: 'KEN', date: `${month}-01`, price: price / size, quoted: price, currency: 'KES',
      source: 'knbs', origin: 'Kenya National Bureau of Statistics (KNBS)', variety: match[1], market: 'National average', url,
    });
  }
  return observations;
}

/** National average prices from the bureau's monthly inflation releases, which are PDFs. */
export async function loadKnbs(): Promise<Observation[]> {
  supplyMissingCertificates();
  const files = await fetchJson<{ date: string; source_url: string }[]>(LIBRARY);
  const releases = new Map<string, string>();
  for (const { source_url } of files.sort((a, b) => b.date.localeCompare(a.date))) {
    const [, name, year] = source_url.match(/Kenya-Consumer-Price-Indices-and-Inflation-Rates-([A-Z][a-z]+)-(\d{4})(?:_\d+)?\.pdf$/) ?? [];
    const number = MONTHS.indexOf(name) + 1;
    // A corrected release is uploaded later under the same name, so the newest upload for a month wins.
    if (number && !releases.has(`${year}-${String(number).padStart(2, '0')}`)) releases.set(`${year}-${String(number).padStart(2, '0')}`, source_url);
  }
  const newest = [...releases].sort((a, b) => b[0].localeCompare(a[0])).slice(0, RELEASES);
  const found = await Promise.all(newest.map(async ([month, url]) => {
    const pages = await pdfLines(await fetchCached(url, { maxAgeHours: 8760 }));
    const prices = readKnbsTable(pages.flat(), month, url);
    if (prices.length < 5) throw new Error(`KNBS ${month}: only ${prices.length} prices found, the table may have changed`);
    return prices;
  }));
  return found.flat();
}

// -------------------------------------------------- Energy and Petroleum Regulatory Authority

const PUMP_PRICES = 'https://www.epra.go.ke/pump-prices';
const day = (text: string) => text.replace(/^(\d\d)-(\d\d)-(\d{4})$/, '$3-$2-$1');

/** The highest price stations may charge in each town, for the period in force today. */
export function readPumpPrices(html: string, today: string): Observation[] {
  const rows = [...html.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)]
    .map(([, row]) => [...row.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs)].map((c) => c[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()));
  if (rows[0]?.join('|') !== 'From|To|Town|Super (PMS)|Diesel (AGO)|Kerosene (IK)') throw new Error("EPRA's pump price table changed its layout");
  return rows.slice(1).flatMap(([from, to, town, petrol, diesel]) => {
    if (!(day(from) <= today && today <= day(to))) return [];
    const make = (good: GoodId, variety: string, price: number): Observation => ({
      good, iso3: 'KEN', date: day(from), price, quoted: price, currency: 'KES',
      source: 'epra', origin: 'Energy and Petroleum Regulatory Authority, Kenya', variety, market: town, url: PUMP_PRICES,
    });
    return [make('petrol', 'Super petrol, highest allowed price', Number(petrol)), make('diesel', 'Diesel, highest allowed price', Number(diesel))];
  }).filter((o) => o.price > 0);
}

/** Kenya's maximum pump prices, set for about 230 towns on the 15th of each month. */
export async function loadKenyaFuel(today: string): Promise<Observation[]> {
  const prices = readPumpPrices((await fetchCached(PUMP_PRICES)).toString('utf8'), today);
  if (prices.length < 100) throw new Error(`EPRA listed only ${prices.length} prices for today`);
  return prices;
}
