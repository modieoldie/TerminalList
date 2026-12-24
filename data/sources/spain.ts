import { fetchCached } from '../lib/http.ts';
import { pdfLines } from '../lib/pdf.ts';
import type { GoodId, Observation } from '../lib/types.ts';

/** The page listing each month's report from the ministry's household food panel. */
const LIST = 'https://www.mapa.gob.es/es/alimentacion/temas/consumo-tendencias/panel-de-consumo-alimentario/ultimos-datos/mes-a-mes-alimentacion';
const SITE = 'https://www.mapa.gob.es';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Report file names abbreviate or misspell months ("octube-2026"), so they are matched on the first three letters. */
const monthNumber = (name: string) => MONTHS.findIndex((m) => m.slice(0, 3) === name.toLowerCase().slice(0, 3)) + 1;

/**
 * Rows of the report's monthly tables, with an English name. The panel records what about 12,500 households paid, so a
 * price is the month's spending divided by the amount bought. Left out because they are wider than the good: "harinas y
 * sémolas" (flour and semolina), "legumbres" (all pulses), and eggs, which are counted by weight. Beef is every fresh
 * cut households bought, so it costs more than the minced beef some countries report.
 */
export const SPAIN: Record<string, [GoodId, string]> = {
  'CARNE VACUNO': ['beef', 'Fresh beef, all cuts bought'],
  'CARNE POLLO': ['chicken', 'Fresh chicken, all cuts bought'],
  'TOTAL LECHE LIQUIDA': ['milk', 'Liquid milk'],
  'AZUCAR': ['sugar', 'Sugar'],
  'ACEITE DE GIRASOL': ['cooking-oil', 'Sunflower oil'],
  'PATATAS FRESCAS': ['potatoes', 'Fresh potatoes'],
  'TOMATES': ['tomatoes', 'Tomatoes'],
  'CEBOLLAS': ['onions', 'Onions'],
};

/** The newest monthly report on the list page. */
export function newestReport(html: string): { url: string; month: string } {
  const reports = [...html.matchAll(/href="([^"]*mes-a-mes-alimentacion-([a-z]+)-(\d{4})[^"]*\.pdf)"/gi)]
    .filter(([, , name]) => monthNumber(name) > 0)
    .map(([, href, name, year]) => ({ url: new URL(href, SITE).href, month: `${year}-${String(monthNumber(name)).padStart(2, '0')}` }))
    .sort((a, b) => b.month.localeCompare(a.month));
  if (!reports.length) throw new Error('The ministry no longer lists its monthly food panel reports');
  return reports[0];
}

const number = (text: string) => Number(text.replace(/\./g, '').replace(',', '.'));
const HEADER = new RegExp(String.raw`^((?:(?:${MONTHS.join('|')}) \d\d ?){13})$`, 'i');
const ROW = /^(.+?) ((?:-?[\d.]+,\d+ ){12}-?[\d.]+,\d+)$/;

/**
 * Reads the report's two monthly tables, thousands of kilograms or litres bought and thousands of euros spent, for the
 * same 13 months. Every wanted row must be in both, once, or the report has changed and nothing is used.
 */
export function readPanel(pages: string[][], url: string): Observation[] {
  const tables = { amount: new Map<string, number[]>(), spent: new Map<string, number[]>() };
  let months: string[] | undefined;
  for (const lines of pages) {
    const kind = lines.includes('Miles de kg o litros') ? 'amount' : lines.includes('Miles de €') ? 'spent' : null;
    const header = lines.find((l) => HEADER.test(l));
    if (!kind || !header) continue;
    const these = [...header.matchAll(/([a-z]+) (\d\d)/gi)].map(([, m, y]) => `20${y}-${String(monthNumber(m)).padStart(2, '0')}`);
    if (months && months.join() !== these.join()) throw new Error('The food panel tables cover different months');
    months = these;
    for (const line of lines) {
      const match = line.match(ROW);
      if (!match || !(match[1] in SPAIN)) continue;
      if (tables[kind].has(match[1])) throw new Error(`The food panel lists ${match[1]} twice`);
      tables[kind].set(match[1], match[2].split(' ').map(number));
    }
  }
  if (!months) throw new Error('The food panel report has no monthly tables');
  const observations: Observation[] = [];
  for (const [row, [good, variety]] of Object.entries(SPAIN)) {
    const amount = tables.amount.get(row), spent = tables.spent.get(row);
    if (!amount || !spent) throw new Error(`The food panel report no longer has ${row} in both tables`);
    months.forEach((month, i) => {
      const price = spent[i] / amount[i];
      if (!(price > 0.1 && price < 100)) throw new Error(`The food panel gives ${row} at €${price} in ${month}, so it was misread`);
      observations.push({
        good, iso3: 'ESP', date: `${month}-01`, price, quoted: price, currency: 'EUR', source: 'mapa-es',
        origin: 'Spanish Ministry of Agriculture, Fisheries and Food (household panel)', variety, market: 'National average', url,
      });
    });
  }
  return observations;
}

/** Spain's household food panel. Reuse is allowed without asking, citing the source (Ley 37/2007). */
export async function loadSpain(): Promise<Observation[]> {
  const report = newestReport((await fetchCached(LIST)).toString('utf8'));
  const observations = readPanel(await pdfLines(await fetchCached(report.url, { maxAgeHours: 8760 })), report.url);
  const newest = observations.reduce((d, o) => (o.date > d ? o.date : d), '');
  if (newest.slice(0, 7) !== report.month) throw new Error(`The ${report.month} food panel report ends in ${newest.slice(0, 7)}`);
  return observations;
}
