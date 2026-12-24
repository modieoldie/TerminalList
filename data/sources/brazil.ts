import { fetchCached } from '../lib/http.ts';
import type { GoodId, Observation } from '../lib/types.ts';
import { readSheet, type Row } from '../lib/xlsx.ts';

/**
 * The weekly national summary of the fuel price survey run by ANP, Brazil's petroleum regulator: the average, lowest and
 * highest price found at several thousand stations each week since 2013.
 */
export const ANP_FILE = 'https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/precos-revenda-e-de-distribuicao-combustiveis/shlp/semanal/semanal-brasil-desde-2013.xlsx';

/**
 * Ordinary petrol, which by law contains ethanol in Brazil, and S10 diesel, the low-sulphur diesel most stations sell.
 * Ethanol, premium petrol, S500 diesel, LPG and natural gas for vehicles are left out.
 */
const PRODUCTS: Record<string, [GoodId, string]> = {
  'GASOLINA COMUM': ['petrol', 'Regular petrol (gasolina comum)'],
  'OLEO DIESEL S10': ['diesel', 'S10 diesel'],
};

const fromExcel = (serial: string) => new Date(Date.UTC(1899, 11, 30) + Number(serial) * 86_400_000).toISOString().slice(0, 10);

export function readAnpWeekly(rows: Row[]): Observation[] {
  const header = rows.find((r) => r.A === 'DATA INICIAL');
  const column = (name: string) => {
    const found = header && Object.keys(header).find((c) => header[c] === name);
    if (!found) throw new Error(`ANP's weekly file has no ${name} column`);
    return found;
  };
  const [to, product, stations, unit, average] = ['DATA FINAL', 'PRODUTO', 'NÚMERO DE POSTOS PESQUISADOS', 'UNIDADE DE MEDIDA', 'PREÇO MÉDIO REVENDA'].map(column);
  const observations: Observation[] = [];
  for (const [name, [good, variety]] of Object.entries(PRODUCTS)) {
    // Only the newest week: a national price averages everything in its newest month, which would mix several weeks.
    const weeks = rows.filter((r) => r[product] === name).sort((a, b) => Number(b[to]) - Number(a[to])).slice(0, 1);
    if (!weeks.length) throw new Error(`ANP's weekly file no longer lists ${name}`);
    for (const week of weeks) {
      if (week[unit] !== 'R$/l') throw new Error(`ANP's ${name} is no longer priced in reais per litre`);
      const price = Number(week[average]);
      if (!(price > 0)) continue;
      observations.push({
        good, iso3: 'BRA', date: fromExcel(week[to]), price, quoted: price, currency: 'BRL', source: 'anp-br',
        origin: 'ANP (Brazilian petroleum regulator)', variety: `${variety}, average of ${Number(week[stations]).toLocaleString('en')} stations`,
        market: 'National average', url: ANP_FILE,
      });
    }
  }
  return observations;
}

/** Brazil's weekly fuel price survey. The gov.br site licenses its content under CC BY-ND 3.0: shown unchanged, with credit. */
export async function loadBrazilFuel(): Promise<Observation[]> {
  const file = await fetchCached(ANP_FILE, { timeoutMs: 120_000 });
  return readAnpWeekly(readSheet(file, 'BRASIL - DESDE 30.12.2012'));
}
