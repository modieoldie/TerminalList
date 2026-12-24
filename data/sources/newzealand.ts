import { browserFetch } from '../lib/browser.ts';
import { parseCsv } from '../lib/csv.ts';
import type { GoodId, Observation } from '../lib/types.ts';

/**
 * Weekly fuel price monitoring by New Zealand's Ministry of Business, Innovation and Employment (CC BY 4.0). Its website
 * turns away programs, so the file is fetched through a browser (lib/browser.ts) at the site owner's request.
 */
export const MBIE_PAGE = 'https://www.mbie.govt.nz/building-and-energy/energy-and-natural-resources/energy-statistics-and-modelling/energy-statistics/weekly-fuel-price-monitoring';
const FILE = 'https://www.mbie.govt.nz/assets/Data-Files/Energy/Weekly-fuel-price-monitoring/weekly-table.csv';

/**
 * The board price, what stations display, as pump prices elsewhere are. Regular petrol is 91 octane, New Zealand's
 * ordinary grade; premium 95 is left out, as in other countries. Diesel carries almost no fuel tax: diesel vehicles pay
 * road user charges instead.
 */
const FUELS: Record<string, [GoodId, string]> = {
  'Regular Petrol': ['petrol', 'Regular petrol (91), board price'],
  Diesel: ['diesel', 'Diesel, board price'],
};

/**
 * Reads the weekly table: one row per week, fuel and measure, prices in New Zealand cents a litre. Keeps the newest
 * week, and the last week of each earlier month for the history: a national price averages everything in its newest
 * month, which would mix several weeks.
 */
export function readMbieWeekly(csv: string, since: string): Observation[] {
  const observations: Observation[] = [];
  for (const row of parseCsv(csv)) {
    const known = FUELS[row.Fuel];
    if (!known || row.Variable !== 'Board price' || row.Date < since) continue;
    if (row.Unit !== 'NZD c/L') throw new Error(`MBIE's board price is now in ${row.Unit}`);
    const cents = Number(row.Value);
    if (!(cents > 0) || !/^\d{4}-\d\d-\d\d$/.test(row.Date)) continue;
    observations.push({
      good: known[0], iso3: 'NZL', date: row.Date, price: cents / 100, quoted: cents, unit: 'litre', quotedIn: 'NZ cents', currency: 'NZD',
      source: 'mbie-nz', origin: 'Ministry of Business, Innovation and Employment', variety: `${known[1]}${row.Status === 'Provisional' ? ' (provisional)' : ''}`,
      market: 'National average', url: MBIE_PAGE,
    });
  }
  for (const [good] of Object.values(FUELS)) if (!observations.some((o) => o.good === good)) throw new Error(`MBIE's table has no recent ${good} board price`);
  const months = Map.groupBy(observations, (o) => `${o.good}|${o.date.slice(0, 7)}`);
  return [...months.values()].map((weeks) => weeks.reduce((a, b) => (b.date > a.date ? b : a)));
}

export async function loadNewZealandFuel(since: string): Promise<Observation[]> {
  return readMbieWeekly((await browserFetch(FILE, MBIE_PAGE)).toString('utf8'), since);
}
