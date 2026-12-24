import { fetchJson } from './http.ts';

type Rate = { date: string; quote: string; rate: number };

const tables = new Map<string, Promise<Map<string, number>>>();

/**
 * Codes the price sources still use for currencies that have since been replaced: the current code, and how many
 * old units make one new unit. FAO misses this for Sierra Leone and reports rice at $700 per kg.
 * Belarus is the reverse: FAO still writes the old code, but its figures are in new roubles (flour at 1.79 a kg, which
 * would be 17,900 in old roubles), so they are taken as they are.
 */
const REPLACED: Record<string, [current: string, oldUnitsPerNew: number]> = {
  SLL: ['SLE', 1000],
  BYR: ['BYN', 1],
  ZiG: ['ZWG', 1],
};

/** Units of `currency` per US dollar on `date`, or null if Frankfurter has no rate. */
export async function perUsd(currency: string, date: string): Promise<number | null> {
  if (currency === 'USD') return 1;
  if (currency in REPLACED) {
    const [current, oldUnits] = REPLACED[currency];
    const rate = await perUsd(current, date);
    return rate && rate * oldUnits;
  }
  let table = tables.get(date);
  if (!table) {
    // Rates for a past date never change, so keep them for a year.
    table = fetchJson<Rate[]>(`https://api.frankfurter.dev/v2/rates?base=USD&date=${date}`, { maxAgeHours: 8760 })
      .then((rates) => new Map(rates.map((r) => [r.quote, r.rate])));
    tables.set(date, table);
  }
  return (await table).get(currency) ?? null;
}
