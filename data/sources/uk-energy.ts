import { fetchCached } from '../lib/http.ts';
import type { GoodId, Observation } from '../lib/types.ts';

const PAGE = 'https://www.ofgem.gov.uk/your-energy-supply/your-energy-bill/energy-price-cap-unit-rates-and-standing-charges';

/**
 * Ofgem's Typical Domestic Consumption Values (2026, medium), from its letter of 26 August 2026. Spreading the daily
 * standing charge over these gives a price per kWh including all charges, as Eurostat and BLS report. Checked: at these
 * values the October to December 2026 rates give £858 + £866 = £1,723, Ofgem's published typical bill.
 */
const TYPICAL_KWH: Record<'electricity' | 'natural-gas', number> = { electricity: 2500, 'natural-gas': 9500 };

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/** Reads the cap periods ("1 October to 31 December 2026") and each fuel's pence per kWh and pence per day. */
export function readPriceCap(html: string) {
  const start = html.indexOf('Average electricity and gas unit prices and standing charges by Direct Debit');
  const table = start < 0 ? null : html.slice(start).match(/<table>(.*?)<\/table>/s)?.[1];
  if (!table) throw new Error('Ofgem no longer shows the Direct Debit price cap table');
  const periods = [...table.matchAll(/<th>(.*?)<\/th>/gs)].map((m) => text(m[1]))
    .map((t) => t.match(/(\d{1,2}) (\w+)(?: (\d{4}))? to (\d{1,2}) (\w+) (\d{4})/i)).filter((m) => m !== null)
    .map(([, d1, m1, y1, , , y2]) => {
      const month = MONTHS.indexOf(m1.toLowerCase()) + 1;
      if (!month) throw new Error(`Ofgem period not understood: ${m1}`);
      // "1 October to 31 December 2026" gives the year once; a period crossing new year would give it twice.
      return `${y1 ?? y2}-${String(month).padStart(2, '0')}-${d1.padStart(2, '0')}`;
    });
  const rows = new Map<string, { perKwh: number; perDay: number }[]>();
  for (const [, row] of table.matchAll(/<tr>(.*?)<\/tr>/gs)) {
    const name = text(row.match(/<th>(.*?)<\/th>/s)?.[1] ?? '');
    const cells = [...row.matchAll(/<td>(.*?)<\/td>/gs)].map((m) => text(m[1]));
    if (!cells.length) continue;
    rows.set(name.toLowerCase(), cells.map((cell) => {
      const perKwh = Number(cell.match(/([\d.]+) pence per kWh/i)?.[1]);
      const perDay = Number(cell.match(/([\d.]+) pence daily standing charge/i)?.[1]);
      if (!(perKwh > 0) || !(perDay > 0)) throw new Error(`Ofgem cell not understood: ${cell}`);
      return { perKwh, perDay };
    }));
  }
  const electricity = rows.get('electricity'), gas = rows.get('gas');
  if (!periods.length || !electricity || !gas || electricity.length !== periods.length || gas.length !== periods.length) {
    throw new Error('Ofgem price cap table changed its layout');
  }
  return periods.map((from, i) => ({ from, electricity: electricity[i], gas: gas[i] }));
}

/** The price per kWh, in pounds, for a typical household on the price cap. */
export const perKwh = (good: 'electricity' | 'natural-gas', rate: { perKwh: number; perDay: number }) =>
  (rate.perKwh * TYPICAL_KWH[good] + rate.perDay * 365) / TYPICAL_KWH[good] / 100;

/**
 * The energy price cap in Great Britain, set by Ofgem each quarter (Open Government Licence). It is the most a supplier
 * may charge on a default tariff, which is what most households pay. Uses the period in force today.
 */
export async function loadUkEnergy(today: string): Promise<Observation[]> {
  const periods = readPriceCap((await fetchCached(PAGE)).toString('utf8'));
  const current = periods.filter((p) => p.from <= today).at(-1);
  if (!current) return [];
  return (['electricity', 'natural-gas'] as const).map((good): Observation => {
    const rate = good === 'electricity' ? current.electricity : current.gas;
    return {
      good: good satisfies GoodId, iso3: 'GBR', date: current.from, price: perKwh(good, rate), quoted: rate.perKwh, currency: 'GBP',
      source: 'ofgem', origin: 'Ofgem (energy regulator)', market: 'Great Britain', url: PAGE,
      variety: `Price cap, Direct Debit, ${TYPICAL_KWH[good].toLocaleString('en')} kWh a year, standing charge and VAT included`,
    };
  });
}
